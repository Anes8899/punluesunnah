import { readFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage, type Canvas } from "@napi-rs/canvas";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { getDocumentProxy, renderPageAsImage } from "unpdf";
import { transcribeArabicLines, visionEnabled } from "./arabicVision.service";
import { isArabic, layoutPage, type Box, type OcrLine, type PageImage, type PageLayout } from "./pageLayout.service";

// Tesseract downloads each language's data (ara.traineddata, khm.traineddata) on first use and keeps it here.
const tesseractCache = path.resolve(process.env.TESSERACT_CACHE_DIR ?? ".cache/tesseract");

// Books are in Arabic, Khmer or both, so every page is first read with both languages to find its lines. Read
// that way Tesseract mixes the scripts up inside a line, so each line is then read again on its own with the one
// language it is written in.
const ocrLanguages = ["ara", "khm"];

// Pages are drawn at about 300 dpi (PDF points are 1/72 inch), Tesseract's recommended resolution: at 216 dpi it
// read more Arabic letters wrong.
const renderScale = 300 / 72;

// Invisible direction marks Tesseract puts around numbers in right-to-left text.
const directionMarks = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

// A line with no letters is a page number ("١٢", "- 12 -") or OCR noise from a rule or a speck, not text.
const hasLetters = /\p{L}/u;

type Reading = { text: string; confidence: number };
const reading = (data: { text: string; confidence: number }): Reading => {
  const text = data.text.replace(directionMarks, "").replace(/\s+/g, " ").trim();
  return { text, confidence: hasLetters.test(text) ? data.confidence : 0 };
};

// The line's box with room above and below for vowel marks and subscripts.
const padded = (box: Box, share: number) => {
  const pad = Math.round((box.y1 - box.y0) * share);
  return { left: Math.max(0, box.x0 - pad), top: Math.max(0, box.y0 - pad), width: box.x1 - box.x0 + 2 * pad, height: box.y1 - box.y0 + 2 * pad };
};

// The line cut out of the page, enlarged 1.5x and made pure black on white (Otsu's threshold, which picks the grey
// level that best splits ink from paper). On a test page of vowelled Arabic this read about 2 in 10 fewer letters
// wrong than the plain page, mostly by losing the paper's background pattern. Khmer reads well either way.
const cleanLineImage = (page: Canvas, box: Box) => {
  const r = padded(box, 0.25);
  const canvas = createCanvas(Math.round(r.width * 1.5), Math.round(r.height * 1.5));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(page, r.left, r.top, r.width, r.height, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  const luminance = new Uint8Array(px.length / 4);
  const histogram = new Array<number>(256).fill(0);
  for (let i = 0; i < luminance.length; i++) {
    luminance[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
    histogram[luminance[i]]++;
  }
  const total = luminance.length;
  const sum = histogram.reduce((acc, count, v) => acc + count * v, 0);
  let [inkCount, inkSum, bestSpread, threshold] = [0, 0, 0, 128];
  for (let v = 0; v < 256; v++) {
    inkCount += histogram[v];
    inkSum += v * histogram[v];
    const paperCount = total - inkCount;
    if (!inkCount || !paperCount) continue;
    const spread = inkCount * paperCount * (inkSum / inkCount - (sum - inkSum) / paperCount) ** 2;
    if (spread > bestSpread) [bestSpread, threshold] = [spread, v];
  }
  for (let i = 0; i < total; i++) {
    const v = luminance[i] <= threshold ? 0 : 255;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toBuffer("image/png");
};

// The line cut out of the page as printed, in colour, with room for vowel marks: what Claude is shown.
const lineImage = (page: Canvas, box: Box) => {
  const r = padded(box, 0.3);
  const canvas = createCanvas(r.width, r.height);
  canvas.getContext("2d").drawImage(page, r.left, r.top, r.width, r.height, 0, 0, r.width, r.height);
  return canvas.toBuffer("image/png");
};

// Replaces the text of the page's Arabic lines with Claude's transcription, when ANTHROPIC_API_KEY is set. Lines
// Claude gives no answer for, and every line when the request fails, keep Tesseract's reading.
const transcribeArabic = async (lines: OcrLine[], page: Canvas, pageNumber: number): Promise<OcrLine[]> => {
  const arabic = lines.flatMap((line, i) => (isArabic(line.text) ? [i] : []));
  if (!visionEnabled() || !arabic.length) return lines;
  try {
    // In batches, to keep each request well inside the API's limit on images.
    const texts: (string | null)[] = [];
    for (let start = 0; start < arabic.length; start += 40) {
      const batch = arabic.slice(start, start + 40);
      texts.push(...(await transcribeArabicLines(batch.map((i) => lineImage(page, lines[i].bbox)))));
    }
    const out = [...lines];
    arabic.forEach((lineIndex, k) => {
      const text = texts[k];
      if (text) out[lineIndex] = { ...out[lineIndex], text };
    });
    return out;
  } catch (err) {
    console.error(`Claude couldn't read the Arabic of page ${pageNumber}; keeping Tesseract's reading:`, err);
    return lines;
  }
};

// Each language's way of reading one line: Arabic from a cleaned, enlarged cut-out; Khmer from the page itself.
type LineReaders = { arabic: (line: OcrLine) => Promise<Reading>; khmer: (line: OcrLine) => Promise<Reading> };
const lineReaders = (workers: { arabic: Worker; khmer: Worker }, png: Buffer, page: Canvas): LineReaders => ({
  arabic: async (line) => reading((await workers.arabic.recognize(cleanLineImage(page, line.bbox))).data),
  khmer: async (line) => reading((await workers.khmer.recognize(png, { rectangle: padded(line.bbox, 0.15) })).data),
});

const arabicLetters = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/g;

// Reads the line again in its own language. When the first reading is clearly one script (70% of at least 8
// letters), that language is used. Otherwise the line is read in both, and the reading Tesseract is surer of wins,
// with a lead for the script most of the first reading was in.
const rereadLine = async (readers: LineReaders, line: OcrLine) => {
  const letters = line.text.match(/\p{L}/gu)?.length ?? 0;
  const arabicShare = letters ? (line.text.match(arabicLetters)?.length ?? 0) / letters : 0;
  const clear = letters >= 8 && (arabicShare >= 0.7 || arabicShare <= 0.3);
  const candidates = clear
    ? [{ read: arabicShare >= 0.7 ? readers.arabic : readers.khmer, lead: 0 }]
    : [
        { read: readers.arabic, lead: arabicShare > 0.5 ? 10 : 0 },
        { read: readers.khmer, lead: arabicShare > 0.5 ? 0 : 10 },
      ];
  let best = { text: line.text, confidence: 0, score: -1 };
  for (const { read, lead } of candidates) {
    const r = await read(line);
    const score = r.confidence + lead;
    if (r.confidence > 0 && score > best.score) best = { ...r, score };
  }
  return { line: { ...line, text: best.text }, confidence: best.confidence };
};

// Whether a line is page decoration rather than text: Tesseract finds "letters" in borders, logos and banners, but
// is unsure of them. Unsure lines are dropped only in the page's top and bottom bands, where these books have their
// header, logo and footer artwork: elsewhere a real line can score low too, e.g. a coloured title on a pattern.
const isDecoration = (line: OcrLine, confidence: number, pageHeight: number) => {
  const middle = (line.bbox.y0 + line.bbox.y1) / 2;
  const inBand = middle < pageHeight * 0.11 || middle > pageHeight * 0.89;
  return inBand && confidence < 45;
};

// The rendered page on a canvas, to cut lines out of, and its pixels, to read the colour of its text.
const decode = async (png: Uint8Array): Promise<{ canvas: Canvas; pixels: PageImage }> => {
  const image = await loadImage(Buffer.from(png));
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const pixels = { width: image.width, height: image.height, data: ctx.getImageData(0, 0, image.width, image.height).data };
  return { canvas, pixels };
};

// Reads every page of the PDF at `filePath` with OCR. Each page comes back laid out as in the PDF (see layoutPage):
// its paragraphs top to bottom, each keeping its lines as printed (joined with "\n") with its alignment, size,
// indent and colour, plus the page's text size. Header, logo and footer artwork is left out (see isDecoration).
// With ANTHROPIC_API_KEY set, the text of Arabic lines comes from Claude instead of Tesseract (see transcribeArabic).
// `onPage` is called after each page with the number of pages done and the page count.
export const ocrPdfPages = async (
  filePath: string,
  onPage?: (done: number, total: number) => void | Promise<void>,
): Promise<PageLayout[]> => {
  const pdf = await getDocumentProxy(new Uint8Array(await readFile(filePath)));
  const options = { cachePath: tesseractCache };
  // Every worker that starts is ended in `finally`, even when another fails to start.
  const started: Worker[] = [];
  const start = async (languages: string | string[]) => {
    const w = await createWorker(languages, undefined, options);
    started.push(w);
    return w;
  };
  try {
    const worker = await start(ocrLanguages);
    const arabicWorker = await start("ara");
    const khmerWorker = await start("khm");
    await Promise.all(
      [arabicWorker, khmerWorker].map((w) => w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE })),
    );
    const pages: PageLayout[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const image = await renderPageAsImage(pdf, i, {
        canvasImport: () => import("@napi-rs/canvas"),
        scale: renderScale,
      });
      const png = Buffer.from(image);
      const { data } = await worker.recognize(png, {}, { blocks: true });
      // Every line on the page, top to bottom; layoutPage groups them into paragraphs again.
      const lines: OcrLine[] = (data.blocks ?? [])
        .flatMap((block) => block.paragraphs.flatMap((p) => p.lines))
        .map((line) => ({ text: line.text.replace(directionMarks, "").trim(), bbox: line.bbox }))
        .filter((line) => hasLetters.test(line.text))
        .sort((a, b) => a.bbox.y0 - b.bbox.y0);
      const { canvas, pixels } = await decode(image);
      const readers = lineReaders({ arabic: arabicWorker, khmer: khmerWorker }, png, canvas);
      const reread: OcrLine[] = [];
      for (const line of lines) {
        const { line: read, confidence } = await rereadLine(readers, line);
        if (!isDecoration(read, confidence, pixels.height)) reread.push(read);
      }
      pages.push(layoutPage(await transcribeArabic(reread, canvas, i), pixels));
      await onPage?.(i, pdf.numPages);
    }
    return pages;
  } finally {
    await Promise.all(started.map((w) => w.terminate()));
    await pdf.cleanup();
  }
};

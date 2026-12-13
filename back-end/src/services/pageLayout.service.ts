// Rebuilds a page's paragraphs from where OCR found each line, so the text can be shown laid out as in the PDF:
// each paragraph's alignment, its size next to the page's body text, its first-line indent and its colour.
// Tesseract's own paragraphs can't be used: a page with a decorative border comes back as one block of every line.
// Only measures and groups; the text of the lines is not changed.

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type OcrLine = { text: string; bbox: Box };

export type Align = "left" | "right" | "center" | "justify";

// One paragraph as stored: its lines joined with "\n", plus how it looks on the page.
export type PageParagraph = {
  text: string;
  align: Align;
  // Text size next to the page's body text of the same script: 1 is body text, 1.5 a heading half as big again.
  size: number;
  // Indent of the first line, as a share of the text column's width (0 when none).
  indent: number;
  // The text's colour as "#rrggbb" when it is not black or grey, e.g. a red title; null otherwise.
  color: string | null;
};

// A page laid out: its paragraphs, and the height of its body text as a share of the text column's width, so the
// page can be drawn at any width with its lines breaking about where the PDF's do. null when it has no text.
export type PageLayout = { paragraphs: PageParagraph[]; textSize: number | null };

// RGBA pixels of the rendered page.
export type PageImage = { width: number; height: number; data: Uint8ClampedArray };

const arabicScript = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g;
export const isArabic = (text: string) => {
  const arabic = text.match(arabicScript)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return arabic > 0 && arabic / letters > 0.5;
};

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const height = (l: OcrLine) => l.bbox.y1 - l.bbox.y0;

const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");

// The average colour of the ink in `box`: its pixels darker than the paper. Coloured ink gives that colour;
// black or grey ink gives null, so it is shown in the page's normal text colour.
const inkColor = (image: PageImage, box: Box): string | null => {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  const x0 = Math.max(0, Math.floor(box.x0));
  const x1 = Math.min(image.width, Math.ceil(box.x1));
  const y0 = Math.max(0, Math.floor(box.y0));
  const y1 = Math.min(image.height, Math.ceil(box.y1));
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * image.width + x) * 4;
      const [pr, pg, pb] = [image.data[i], image.data[i + 1], image.data[i + 2]];
      if (0.299 * pr + 0.587 * pg + 0.114 * pb > 150) continue;
      r += pr;
      g += pg;
      b += pb;
      count++;
    }
  }
  if (count < 20) return null;
  [r, g, b] = [r / count, g / count, b / count];
  return Math.max(r, g, b) - Math.min(r, g, b) < 60 ? null : `#${hex(r)}${hex(g)}${hex(b)}`;
};

// `lines` are every line OCR found on the page, top to bottom.
export const layoutPage = (lines: OcrLine[], image: PageImage): PageLayout => {
  if (!lines.length) return { paragraphs: [], textSize: null };

  // The text column: the edges of the wide lines (body text), so short centred lines don't narrow it. Lines that
  // reach the page's edge are a decorative border read as text, not part of the column.
  const margin = image.width * 0.03;
  const wide = lines.filter(
    (l) => l.bbox.x1 - l.bbox.x0 > image.width * 0.5 && l.bbox.x0 > margin && l.bbox.x1 < image.width - margin,
  );
  const edges = wide.length ? wide : lines;
  const left = Math.min(...edges.map((l) => l.bbox.x0));
  const right = Math.max(...edges.map((l) => l.bbox.x1));
  const width = Math.max(1, right - left);
  const flush = width * 0.03;

  // Arabic is written right to left; Khmer and Latin left to right. Lines are measured from the side they start on.
  const info = lines.map((l) => {
    const arabic = isArabic(l.text);
    const leftGap = l.bbox.x0 - left;
    const rightGap = right - l.bbox.x1;
    return {
      line: l,
      arabic,
      leftGap,
      rightGap,
      startGap: arabic ? rightGap : leftGap,
      endGap: arabic ? leftGap : rightGap,
    };
  });
  type Info = (typeof info)[number];

  // Body text height for each script: Arabic with its vowel marks stands taller than Khmer at the same size.
  const bodyHeight = (arabic: boolean) =>
    median(info.filter((i) => i.arabic === arabic).map((i) => height(i.line))) || median(lines.map(height));

  // A line continues the paragraph above it when the line above ran to the end of the column (so the text
  // wrapped), it is close below, the same script and about the same size.
  const groups: Info[][] = [];
  for (const cur of info) {
    const group = groups.at(-1);
    const prev = group?.at(-1);
    const continues =
      prev &&
      prev.arabic === cur.arabic &&
      prev.endGap < flush &&
      cur.line.bbox.y0 - prev.line.bbox.y1 < Math.max(height(prev.line), height(cur.line)) * 0.75 &&
      height(cur.line) / height(prev.line) < 1.35 &&
      height(prev.line) / height(cur.line) < 1.35;
    if (continues) group!.push(cur);
    else groups.push([cur]);
  }

  const paragraphs = groups.map((group): PageParagraph => {
    const arabic = group[0].arabic;
    const text = group.map((i) => i.line.text).join("\n");

    let align: Align;
    if (group.length > 1) {
      // Wrapped text runs to the end of the column on every line but the last: justified, as in the PDF.
      align = "justify";
    } else {
      const [g] = group;
      // Centred: clearly away from both edges, by about the same amount.
      const centred = Math.min(g.leftGap, g.rightGap) > width * 0.08 && Math.abs(g.leftGap - g.rightGap) < width * 0.03;
      if (centred) align = "center";
      else align = g.leftGap <= g.rightGap ? "left" : "right";
    }

    // Only left-to-right (Khmer) paragraphs are indented in these books. Arabic ones aren't, and OCR often misses
    // the edge of a line's first glyph, which would look like an indent.
    let indent = 0;
    if (group.length > 1 && !arabic) {
      const extra = group[0].startGap - median(group.slice(1).map((i) => i.startGap));
      if (extra > flush) indent = Math.round((extra / width) * 100) / 100;
    }

    const ratio = median(group.map((i) => height(i.line))) / bodyHeight(arabic);
    // Small differences are OCR noise, not a different size.
    const size = Math.abs(ratio - 1) > 0.15 ? Math.min(2.5, Math.max(0.7, Math.round(ratio * 20) / 20)) : 1;

    const box = {
      x0: Math.min(...group.map((i) => i.line.bbox.x0)),
      y0: Math.min(...group.map((i) => i.line.bbox.y0)),
      x1: Math.max(...group.map((i) => i.line.bbox.x1)),
      y1: Math.max(...group.map((i) => i.line.bbox.y1)),
    };
    return { text, align, size, indent, color: inkColor(image, box) };
  });
  const textSize = Math.round((median(lines.map(height)) / width) * 10000) / 10000;
  return { paragraphs, textSize };
};

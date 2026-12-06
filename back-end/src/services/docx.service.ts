import mammoth from "mammoth";
import { parseSections, type ChapterData, type HeadingLine } from "./chapters.service";

export type DocxHtmlResult = {
  html: string;
  // Mammoth's warnings, e.g. styles it could not map to HTML.
  messages: string[];
};

// Converts a .docx file to HTML. Accepts the file's bytes (e.g. multer's `file.buffer`) or a path on disk.
export const convertDocxToHtml = async (input: Buffer | string): Promise<DocxHtmlResult> => {
  const source = typeof input === "string" ? { path: input } : { buffer: input };
  const result = await mammoth.convertToHtml(source);
  return {
    html: result.value,
    messages: result.messages.map((m) => `${m.type}: ${m.message}`),
  };
};

// One block of text from the HTML, with the tag that held it ("h1", "p", "li", "td", ...).
type Block = { tag: string; text: string };

const blockTags = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "td", "th", "tr", "ul", "ol", "table", "blockquote"]);

const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

// Splits mammoth's HTML into text blocks. Inline tags (strong, em, a, ...) are dropped and their text kept;
// images are skipped. Nested lists come out as one block per list item.
const htmlToBlocks = (html: string): Block[] => {
  const blocks: Block[] = [];
  const stack: string[] = [];
  let text = "";
  const flush = () => {
    const clean = decodeEntities(text).replace(/\s+/g, " ").trim();
    if (clean) blocks.push({ tag: stack.at(-1) ?? "p", text: clean });
    text = "";
  };
  for (const [token, closing, name] of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>|[^<]+/gi)) {
    if (name === undefined) {
      text += token;
      continue;
    }
    const tag = name.toLowerCase();
    if (tag === "br") text += " ";
    if (!blockTags.has(tag)) continue;
    flush();
    if (closing) stack.pop();
    else stack.push(tag);
  }
  flush();
  return blocks;
};

// Turns mammoth's HTML into chapters: each Heading 1 starts a chapter, Heading 2–6 start sections,
// and every other block is a line for parseSections (which still finds "الفصل", "1-", "term: text" lines).
// Content before the first Heading 1 goes into a chapter named `fallbackTitle`.
export const htmlToChapters = (html: string, fallbackTitle = ""): ChapterData[] => {
  const chapters: { title: string; lines: (string | HeadingLine)[] }[] = [];
  for (const { tag, text } of htmlToBlocks(html)) {
    if (tag === "h1") {
      chapters.push({ title: text, lines: [] });
      continue;
    }
    if (!chapters.length) chapters.push({ title: fallbackTitle, lines: [] });
    chapters.at(-1)!.lines.push(/^h[2-6]$/.test(tag) ? { heading: text } : text);
  }
  return chapters
    .filter((c) => c.title || c.lines.length)
    .map((c, i) => ({ title: c.title, sections: parseSections(i + 1, c.lines) }));
};

export type DocxChaptersResult = DocxHtmlResult & { chapters: ChapterData[] };

// .docx -> HTML -> chapters JSON, in one call.
export const convertDocxToChapters = async (input: Buffer | string, fallbackTitle = ""): Promise<DocxChaptersResult> => {
  const { html, messages } = await convertDocxToHtml(input);
  return { html, messages, chapters: htmlToChapters(html, fallbackTitle) };
};

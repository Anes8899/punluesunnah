import mammoth from "mammoth";
import { docxAdapter, toTextBlocks, type MammothNode, type NormalizedDocument, type TextBlock } from "../adapters";
import { parseSections, splitTitle, type ChapterData, type HeadingLine } from "./chapters.service";

export type DocxHtmlResult = {
  html: string;
  // Mammoth's warnings, e.g. styles it could not map to HTML.
  messages: string[];
};

export type DocxConversion = DocxHtmlResult & {
  // The .docx normalized by the adapter, before any HTML was written.
  document: NormalizedDocument;
};

// Converts a .docx file to HTML. Accepts the file's bytes (e.g. multer's `file.buffer`) or a path on disk.
// The parsed document tree is captured on the way (transformDocument runs before mammoth writes HTML) and passed
// through the docx adapter, so later steps do not depend on mammoth's output.
export const convertDocx = async (input: Buffer | string): Promise<DocxConversion> => {
  const source = typeof input === "string" ? { path: input } : { buffer: input };
  let tree: MammothNode | null = null;
  const result = await mammoth.convertToHtml(source, {
    transformDocument: (doc: MammothNode) => {
      tree = doc;
      return doc;
    },
  });
  const messages = result.messages.map((m) => `${m.type}: ${m.message}`);
  const document: NormalizedDocument = tree ? docxAdapter.adapt(tree) : { blocks: [], footnotes: [], warnings: [] };
  return { html: result.value, messages, document };
};

export const convertDocxToHtml = async (input: Buffer | string): Promise<DocxHtmlResult> => {
  const { html, messages } = await convertDocx(input);
  return { html, messages };
};

const blockTags = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "td", "th", "tr", "ul", "ol", "table", "blockquote"]);
const boldTags = new Set(["strong", "b"]);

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
const htmlToBlocks = (html: string): TextBlock[] => {
  const blocks: TextBlock[] = [];
  const stack: string[] = [];
  let text = "";
  let row = -1;
  let col = -1;
  let rowInTable = -1;
  let boldDepth = 0;
  let plain = false; // the block has text outside <strong>/<b>
  const flush = () => {
    const clean = decodeEntities(text).replace(/\s+/g, " ").trim();
    const cellTag = stack.findLast((t) => t === "td" || t === "th");
    if (clean) {
      blocks.push({
        tag: stack.at(-1) ?? "p",
        text: clean,
        bold: !plain,
        cell: cellTag ? { row, col, header: cellTag === "th", first: rowInTable === 0 } : null,
      });
    }
    text = "";
    plain = false;
  };
  for (const [token, closing, name] of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*>|[^<]+/gi)) {
    if (name === undefined) {
      text += token;
      if (boldDepth === 0 && decodeEntities(token).trim()) plain = true;
      continue;
    }
    const tag = name.toLowerCase();
    if (tag === "br") text += " ";
    if (boldTags.has(tag)) boldDepth = Math.max(0, boldDepth + (closing ? -1 : 1));
    if (!blockTags.has(tag)) continue;
    flush();
    if (closing) {
      stack.pop();
      continue;
    }
    stack.push(tag);
    if (tag === "table") rowInTable = -1;
    else if (tag === "tr") {
      row++;
      rowInTable++;
      col = -1;
    } else if (tag === "td" || tag === "th") col++;
  }
  flush();
  return blocks;
};

// A cell holding only a row number ("១", "1", "٣.", "2)"), which is not part of the title.
const numberCell = /^[0-9០-៩٠-٩]+\s*[.)\-–]?$/;

const stripTashkeel = (s: string) => s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, "");

// A leading label such as "សប្តាហ៍ទី១:" or "Week 1:" in front of a heading.
const leadingLabel = /^[^:：]{1,30}[:：]\s*/;

// What two headings are compared on: no "( … )" groups, tashkeel, zero-width characters or case.
const headingKey = (s: string) =>
  stripTashkeel(s)
    .replace(/[（(][^）)]*[）)]/g, " ")
    .replace(/[​-‍﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

// A section being built: its heading (null for text before the first one) and its content lines.
type Unit = { heading: string | null; key: string; lines: string[]; matched: boolean };

// Turns mammoth's HTML into chapters: each Heading 1 starts a chapter and each table row starts a section,
// its title cell becoming the section's "title" (split into title and note by parseSections).
// A table works as the chapter's list of sections: a body paragraph that repeats a row's title, alone or after
// a label ("សប្តាហ៍ទី១: ការ… (៤៥ នាទី)"), is not kept as text; the text after it goes into that row's section,
// and the paragraph becomes the section's heading. A table's first row is skipped when it is <th> or all bold
// (column names such as "សប្តាហ៍ | មាតិកា | រយៈពេល"), and so is an all-bold line right before such a table
// (its caption). Other text goes into the current section as paragraphs / "term: text" definitions.
// Content before the first Heading 1 goes into a chapter named `fallbackTitle`.
export const blocksToJson = (blocks: TextBlock[], fallbackTitle = ""): ChapterData[] => {
  const chapters: { title: string; units: Unit[]; current: Unit | null }[] = [];
  const chapter = () => {
    if (!chapters.length) chapters.push({ title: fallbackTitle, units: [], current: null });
    return chapters.at(-1)!;
  };
  const currentUnit = () => {
    const c = chapter();
    if (!c.current) {
      c.current = { heading: null, key: "", lines: [], matched: true };
      c.units.push(c.current);
    }
    return c.current;
  };

  // An all-bold line that may turn out to be the caption of the table after it.
  let caption: { unit: Unit; text: string } | null = null;

  // The table row being collected: cell texts (and whether each is all bold) by column.
  type Row = { index: number; header: boolean; first: boolean; cells: Map<number, { texts: string[]; bold: boolean }> };
  let row = null as Row | null;
  const endRow = () => {
    if (!row) return;
    const cells = [...row.cells.entries()].sort(([a], [b]) => a - b).map(([, c]) => c);
    const isHeader = row.header || (row.first && cells.every((c) => c.bold));
    row = null;
    if (isHeader) {
      if (caption && caption.unit.lines.at(-1) === caption.text) caption.unit.lines.pop();
      caption = null;
      return;
    }
    caption = null;
    const texts = cells.map((c) => c.texts.join(" ").trim()).filter((t) => t && !numberCell.test(t));
    if (!texts.length) return;
    const [heading, ...rest] = texts;
    const unit: Unit = { heading, key: headingKey(heading), lines: rest, matched: false };
    const c = chapter();
    c.units.push(unit);
    c.current = unit;
  };

  // The section whose row title this paragraph repeats, if one has not been matched yet.
  const findUnit = (text: string): { unit: Unit; heading: string } | null => {
    const label = text.match(leadingLabel);
    const candidates = label && text.length > label[0].length ? [text, text.slice(label[0].length)] : [text];
    for (const heading of candidates) {
      const key = headingKey(heading);
      const unit = key ? chapter().units.find((u) => !u.matched && u.key === key) : undefined;
      if (unit) return { unit, heading };
    }
    return null;
  };

  for (const { tag, text, bold, cell } of blocks) {
    if (cell) {
      if (row?.index !== cell.row) endRow();
      const open: Row = (row ??= { index: cell.row, header: cell.header, first: cell.first, cells: new Map() });
      const c = open.cells.get(cell.col) ?? { texts: [], bold: true };
      c.texts.push(text);
      c.bold &&= bold;
      open.cells.set(cell.col, c);
      continue;
    }
    endRow();
    caption = null;
    if (tag === "h1") {
      chapters.push({ title: text, units: [], current: null });
      continue;
    }
    const match = findUnit(text);
    if (match) {
      const { unit, heading } = match;
      unit.matched = true;
      unit.heading = heading;
      // The row's other cells, e.g. "៤៥ នាទី", are dropped when the heading already carries them as its note.
      const note = splitTitle(heading).note;
      if (note) unit.lines = unit.lines.filter((l) => l !== note);
      chapter().current = unit;
      continue;
    }
    const unit = currentUnit();
    unit.lines.push(text);
    if (bold) caption = { unit, text };
  }
  endRow();

  return chapters
    .map((c) => ({
      title: c.title,
      lines: c.units.flatMap((u): (string | HeadingLine)[] => (u.heading === null ? u.lines : [{ heading: u.heading }, ...u.lines])),
    }))
    .filter((c) => c.title || c.lines.length)
    .map((c, i) => ({ title: c.title, sections: parseSections(i + 1, c.lines, { detectHeadings: false }) }));
};

// Same as blocksToJson, for HTML that did not come through the adapter (reads mammoth's HTML directly).
export const htmlToJson = (html: string, fallbackTitle = ""): ChapterData[] => blocksToJson(htmlToBlocks(html), fallbackTitle);

export type DocxJsonResult = DocxHtmlResult & { chapters: ChapterData[] };

// .docx -> adapter -> chapters JSON (the HTML is still returned, but chapters are built from the adapter output).
export const convertDocxToJson = async (input: Buffer | string, fallbackTitle = ""): Promise<DocxJsonResult> => {
  const { html, messages, document } = await convertDocx(input);
  return { html, messages, chapters: blocksToJson(toTextBlocks(document), fallbackTitle) };
};

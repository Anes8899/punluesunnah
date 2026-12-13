import type { ContentBlock, InlineRun, NormalizedDocument } from "./types";

// Where a block sits in a table: its row (counted across the whole document) and column, whether it is a header
// cell, and whether its row is the table's first.
export type Cell = { row: number; col: number; header: boolean; first: boolean };

// One block of plain text: the kind of block it came from ("h1", "p", "li"), whether all of its text was bold,
// and its table cell, if any. This is what the chapter splitter reads.
export type TextBlock = { tag: string; text: string; bold: boolean; cell: Cell | null };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

const flatten = (runs: InlineRun[]) => {
  const text = clean(runs.map((r) => r.text).join(""));
  // "All bold" ignores whitespace-only runs.
  const bold = runs.every((r) => r.bold || !r.text.trim());
  return { text, bold };
};

// Flattens a normalized document into text blocks: tables become one block per cell paragraph, footnotes follow
// the body. Empty blocks are dropped.
export const toTextBlocks = (doc: NormalizedDocument): TextBlock[] => {
  const out: TextBlock[] = [];
  const counters = { row: -1 };

  const walk = (blocks: ContentBlock[], cell: Cell | null, tagOverride?: string, suffix = "") => {
    blocks.forEach((b, i) => {
      if (b.type === "table") {
        let rowInTable = -1;
        for (const row of b.rows) {
          counters.row++;
          rowInTable++;
          row.cells.forEach((c, col) =>
            walk(c.blocks, { row: counters.row, col, header: c.header, first: rowInTable === 0 }),
          );
        }
        return;
      }
      const { text, bold } = flatten(b.runs);
      if (!text && !(suffix && i === blocks.length - 1)) return;
      const tag = tagOverride ?? (b.type === "heading" ? `h${b.level}` : b.type === "listItem" ? "li" : "p");
      const last = suffix && i === blocks.length - 1;
      out.push({ tag, text: last ? clean(`${text} ${suffix}`) : text, bold: last ? false : bold, cell });
    });
  };

  walk(doc.blocks, null);
  // Footnote bodies end with a back-link arrow, as in the HTML.
  for (const note of doc.footnotes) walk(note.blocks, null, "p", "↑");
  return out;
};

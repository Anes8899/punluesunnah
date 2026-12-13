// Source-independent shape of a document. Any importer (.docx today, others later) is turned into this
// by an adapter, and everything after that (text blocks, chapters, HTML) only reads this shape.

// Direction of a piece of text, so Arabic can be rendered right-to-left later.
export type TextDirection = "ltr" | "rtl";

// A piece of text with one formatting.
export type InlineRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  superscript?: boolean;
  subscript?: boolean;
  href?: string;
  // Set when the text is mostly Arabic-script.
  direction?: TextDirection;
  // True for a footnote marker such as "[1]"; `footnoteId` points at the matching Footnote.
  footnoteId?: string;
};

export type HeadingBlock = { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; runs: InlineRun[] };
export type ParagraphBlock = { type: "paragraph"; runs: InlineRun[] };
// A quotation (e.g. Quran verse or hadith text set in a "Quote" style).
export type QuoteBlock = { type: "quote"; runs: InlineRun[] };
// One list item; `level` starts at 0 for the outermost list.
export type ListItemBlock = { type: "listItem"; ordered: boolean; level: number; runs: InlineRun[] };
export type TableCell = { header: boolean; blocks: ContentBlock[] };
export type TableRow = { header: boolean; cells: TableCell[] };
export type TableBlock = { type: "table"; rows: TableRow[] };

export type ContentBlock = HeadingBlock | ParagraphBlock | QuoteBlock | ListItemBlock | TableBlock;

export type Footnote = { id: string; label: string; blocks: ContentBlock[] };

export type NormalizedDocument = {
  blocks: ContentBlock[];
  footnotes: Footnote[];
  // The importer's own warnings (e.g. unsupported styles).
  warnings: string[];
};

// Implement this to add a new source: take whatever the parser produced and return a NormalizedDocument.
export interface SourceAdapter<Raw> {
  readonly name: string;
  adapt(raw: Raw): NormalizedDocument;
}

import type {
  ContentBlock,
  Footnote,
  InlineRun,
  ListItemBlock,
  NormalizedDocument,
  SourceAdapter,
  TableRow,
  TextDirection,
} from "./types";

// Minimal view of the document tree mammoth builds from the .docx (before it writes any HTML).
// mammoth ships no types for it, so only the fields read here are described.
export type MammothNode = {
  type: string;
  children?: MammothNode[];
  value?: string;
  styleId?: string | null;
  styleName?: string | null;
  numbering?: { isOrdered?: boolean; level?: string | number } | null;
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
  isStrikethrough?: boolean;
  verticalAlignment?: string;
  isHeader?: boolean;
  href?: string;
  anchor?: string;
  breakType?: string;
  noteType?: string;
  noteId?: string;
  body?: MammothNode[];
  notes?: { resolve(ref: MammothNode): MammothNode | null };
};

const arabicScript = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g;

// "rtl" when most letters are Arabic-script.
const directionOf = (text: string): TextDirection | undefined => {
  const arabic = text.match(arabicScript)?.length ?? 0;
  if (!arabic) return undefined;
  const letters = text.match(/\p{L}/gu)?.length ?? arabic;
  return arabic / letters > 0.5 ? "rtl" : undefined;
};

// Same rules as mammoth's default style map: "Heading1" / "Heading 1" / "heading 1" -> level 1, Apple "Heading" -> 1.
const headingLevel = (p: MammothNode): 1 | 2 | 3 | 4 | 5 | 6 | null => {
  const m = p.styleId?.match(/^Heading([1-6])$/) ?? p.styleName?.match(/^heading ([1-6])$/i);
  if (m) return Number(m[1]) as 1 | 2 | 3 | 4 | 5 | 6;
  return p.styleId === "Heading" || p.styleName === "Heading" ? 1 : null;
};

const quoteStyle = /^(quote|intense quote|block text)$/i;

class DocxAdapterRun {
  footnotes: Footnote[] = [];
  warnings: string[] = [];

  constructor(private readonly root: MammothNode) {}

  run(): NormalizedDocument {
    const blocks = this.blocks(this.root.children ?? []);
    return { blocks, footnotes: this.footnotes, warnings: this.warnings };
  }

  private blocks(nodes: MammothNode[]): ContentBlock[] {
    const out: ContentBlock[] = [];
    for (const node of nodes) {
      if (node.type === "paragraph") out.push(this.paragraph(node));
      else if (node.type === "table") out.push({ type: "table", rows: this.rows(node) });
    }
    return out;
  }

  private rows(table: MammothNode): TableRow[] {
    return (table.children ?? [])
      .filter((r) => r.type === "tableRow")
      .map((r) => ({
        header: !!r.isHeader,
        cells: (r.children ?? [])
          .filter((c) => c.type === "tableCell")
          .map((c) => ({ header: !!r.isHeader, blocks: this.blocks(c.children ?? []) })),
      }));
  }

  private paragraph(p: MammothNode): ContentBlock {
    const runs = this.runs(p.children ?? [], {});
    const level = headingLevel(p);
    if (level) return { type: "heading", level, runs };
    if (p.numbering) {
      const item: ListItemBlock = {
        type: "listItem",
        ordered: !!p.numbering.isOrdered,
        level: Number(p.numbering.level ?? 0) || 0,
        runs,
      };
      return item;
    }
    if (p.styleName && quoteStyle.test(p.styleName)) return { type: "quote", runs };
    return { type: "paragraph", runs };
  }

  // Flattens runs / hyperlinks into a list of formatted pieces of text.
  private runs(nodes: MammothNode[], inherited: Partial<InlineRun>): InlineRun[] {
    const out: InlineRun[] = [];
    const push = (text: string, fmt: Partial<InlineRun>) => {
      if (!text) return;
      const direction = directionOf(text);
      out.push({ text, ...fmt, ...(direction ? { direction } : {}) });
    };
    for (const node of nodes) {
      if (node.type === "hyperlink") {
        out.push(...this.runs(node.children ?? [], { ...inherited, ...(node.href ? { href: node.href } : {}) }));
      } else if (node.type === "run") {
        const fmt: Partial<InlineRun> = { ...inherited };
        if (node.isBold || node.styleName === "Strong") fmt.bold = true;
        if (node.isItalic) fmt.italic = true;
        if (node.isUnderline) fmt.underline = true;
        if (node.isStrikethrough) fmt.strike = true;
        if (node.verticalAlignment === "superscript") fmt.superscript = true;
        if (node.verticalAlignment === "subscript") fmt.subscript = true;
        for (const child of node.children ?? []) {
          if (child.type === "text") push(child.value ?? "", fmt);
          else if (child.type === "tab") push("\t", fmt);
          else if (child.type === "break" && (!child.breakType || child.breakType === "line")) push("\n", fmt);
          else if (child.type === "noteReference") out.push(this.footnote(child, fmt));
        }
      }
    }
    return out;
  }

  // Registers the note and returns its "[n]" marker, numbered in order of appearance like mammoth does.
  private footnote(ref: MammothNode, fmt: Partial<InlineRun>): InlineRun {
    const id = `${ref.noteType}-${ref.noteId}`;
    let note = this.footnotes.find((f) => f.id === id);
    if (!note) {
      const resolved = this.root.notes?.resolve(ref);
      note = { id, label: String(this.footnotes.length + 1), blocks: this.blocks(resolved?.body ?? []) };
      this.footnotes.push(note);
    }
    return { text: `[${note.label}]`, ...fmt, superscript: true, footnoteId: id };
  }
}

// Adapter for the document tree mammoth parses out of a .docx.
export const docxAdapter: SourceAdapter<MammothNode> = {
  name: "docx",
  adapt: (raw) => new DocxAdapterRun(raw).run(),
};

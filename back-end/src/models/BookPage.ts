import { Schema, model, type InferSchemaType } from "mongoose";
import type { Align, PageParagraph } from "../services/pageLayout.service";

export const aligns: Align[] = ["left", "right", "center", "justify"];

// One paragraph as OCR read it: its lines joined with "\n", and how it sits on the page (see layoutParagraphs).
const paragraphSchema = new Schema(
  {
    text: { type: String, required: true },
    align: { type: String, enum: aligns, default: "right" },
    size: { type: Number, default: 1 },
    indent: { type: Number, default: 0 },
    color: { type: String, default: null },
  },
  { _id: false },
);

// One page of a book's uploaded PDF, as OCR read it: the page's paragraphs in reading order. Nothing is reshaped
// into chapters or sections; an editor fixes OCR mistakes here.
const bookPageSchema = new Schema({
  book: { type: Schema.Types.ObjectId, ref: "Book", required: true },
  pageNumber: { type: Number, required: true },
  paragraphs: { type: [paragraphSchema], default: [] },
  // Body text height as a share of the text column's width (see PageLayout); null on pages saved before it was kept.
  textSize: { type: Number, default: null },
});
bookPageSchema.index({ book: 1, pageNumber: 1 }, { unique: true });

export type BookPageDoc = InferSchemaType<typeof bookPageSchema>;
export const BookPage = model("BookPage", bookPageSchema);

// A paragraph saved before layouts were kept is a plain string: shown as right-aligned body text.
const toParagraph = (p: unknown): PageParagraph => {
  if (typeof p === "string") return { text: p, align: "right", size: 1, indent: 0, color: null };
  const q = p as Partial<PageParagraph>;
  return {
    text: q.text ?? "",
    align: q.align && aligns.includes(q.align) ? q.align : "right",
    size: q.size ?? 1,
    indent: q.indent ?? 0,
    color: q.color ?? null,
  };
};

// The API shape of a page.
export const toPageJson = (p: { pageNumber: number; paragraphs: unknown[]; textSize?: number | null }) => ({
  number: p.pageNumber,
  textSize: p.textSize ?? null,
  paragraphs: p.paragraphs.map(toParagraph),
});

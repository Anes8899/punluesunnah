import { Schema, model, type InferSchemaType } from "mongoose";

const bookSchema = new Schema(
  {
    category: { type: String, required: true, index: true }, // 'aqidah'
    title: { type: String, required: true },
    author: String,
    coverUrl: String,
    sourceFileUrl: String,
    // Only on books whose PDF was read before pages were kept as read (see BookPage): the OCR text as a .docx.
    // No longer written; removed with the PDF or when the PDF is read again.
    docxUrl: String,
    // Set while an uploaded PDF is being read into pages (see BookPage) in the background, or when that failed.
    // Unset once the pages are saved.
    importStatus: { type: String, enum: ["reading", "failed"] },
    importError: String,
    // Pages read so far out of the PDF's page count, while importStatus is "reading".
    importPagesDone: Number,
    importPagesTotal: Number,
  },
  { timestamps: true },
);

export type BookDoc = InferSchemaType<typeof bookSchema>;
export const Book = model("Book", bookSchema);

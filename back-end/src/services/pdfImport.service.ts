import { unlink } from "node:fs/promises";
import path from "node:path";
import type { Types } from "mongoose";
import { uploadsDir } from "../middleware/uploadBook";
import { Book } from "../models/Book";
import { BookPage } from "../models/BookPage";
import { Chapter } from "../models/Chapter";
import { ocrPdfPages } from "./pdf.service";

// OCR is slow and memory-hungry, so PDFs are read one at a time.
let queue: Promise<void> = Promise.resolve();

const removeUpload = (url: string | null | undefined) =>
  url ? unlink(path.join(uploadsDir, path.basename(url))).catch(() => {}) : Promise.resolve();

// Reads the book's uploaded PDF in the background with OCR and saves its text page by page, as the PDF has it
// (see BookPage): no chapters, sections or template layout. The book's chapters and any earlier pages are replaced.
// The caller has already set the book's importStatus to "reading". The result is only kept while the book still
// has this PDF and is still "reading": a delete, a new file or typed-in chapters in the meantime win.
export const startPdfImport = (bookId: Types.ObjectId, sourceFileUrl: string, filePath: string) => {
  const stillReading = { _id: bookId, sourceFileUrl, importStatus: "reading" as const };
  queue = queue.then(async () => {
    try {
      const pages = await ocrPdfPages(filePath, async (done, total) => {
        await Book.updateOne(stillReading, { importPagesDone: done, importPagesTotal: total });
      });
      // Claims the book before changing anything, in one step: from here an edit that gave it new chapters or a
      // new file can't be overwritten, as that edit already ended the reading (and this finds nothing).
      // Returns the book as it was, to remove a .docx left by an earlier version of this import.
      const before = await Book.findOneAndUpdate(stillReading, {
        $unset: { importStatus: 1, importError: 1, importPagesDone: 1, importPagesTotal: 1, docxUrl: 1 },
      });
      if (!before) return;
      try {
        await Promise.all([Chapter.deleteMany({ book: bookId }), BookPage.deleteMany({ book: bookId })]);
        await BookPage.insertMany(pages.map((page, i) => ({ book: bookId, pageNumber: i + 1, ...page })));
      } catch (err) {
        // The book is no longer "reading", so the failure is recorded here rather than below.
        await Book.updateOne({ _id: bookId, sourceFileUrl }, { importStatus: "failed", importError: String(err) });
        throw err;
      }
      await removeUpload(before.docxUrl);
    } catch (err) {
      console.error(`Reading the PDF of book ${bookId} failed:`, err);
      await Book.updateOne(stillReading, {
        importStatus: "failed",
        importError: err instanceof Error ? err.message : String(err),
      }).catch(() => {});
    }
  });
};

// A restart stops any reading in progress; mark those books as failed so they don't show "reading" forever.
export const failInterruptedImports = () =>
  Book.updateMany(
    { importStatus: "reading" },
    { importStatus: "failed", importError: "The server restarted while reading the PDF. Upload it again." },
  );

// Fields that end any import, for an update that gives the book new chapters or a new file.
export const clearImport = { importStatus: undefined, importError: undefined, importPagesDone: undefined, importPagesTotal: undefined };

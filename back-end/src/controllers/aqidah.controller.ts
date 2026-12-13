import { unlink } from "node:fs/promises";
import path from "node:path";
import type { Request, Response } from "express";
import { isValidObjectId, type Types } from "mongoose";
import { isDocx, uploadsDir } from "../middleware/uploadBook";
import { Book } from "../models/Book";
import { aligns, BookPage, toPageJson } from "../models/BookPage";
import type { PageParagraph } from "../services/pageLayout.service";
import { Chapter } from "../models/Chapter";
import { convertDocxToJson } from "../services/docx.service";
import { clearImport, startPdfImport } from "../services/pdfImport.service";
import { parseChapters, saveChapters, toChapterJson } from "../services/bookChapters.service";
import { convertMarkedPages, parseMarks } from "../services/selection.service";

type UploadedFiles = Partial<Record<"cover" | "file", Express.Multer.File[]>>;

// A book's chapters and its PDF's pages, in the API shape.
const chaptersAndPages = async (bookId: Types.ObjectId) => {
  const [chapters, pages] = await Promise.all([
    Chapter.find({ book: bookId }).sort({ chapterNumber: 1 }).lean(),
    BookPage.find({ book: bookId }).sort({ pageNumber: 1 }).lean(),
  ]);
  return { chapterCount: chapters.length, chapters: chapters.map(toChapterJson), pages: pages.map(toPageJson) };
};

// Every aqidah book, newest first, with chapter counts.
export const listAqidah = async (_req: Request, res: Response): Promise<void> => {
  try {
    const books = await Book.find({ category: "aqidah" }).sort({ createdAt: -1 }).lean();

    // One aggregate for all chapter counts instead of a query per book.
    const counts = await Chapter.aggregate<{ _id: unknown; count: number }>([
      { $match: { book: { $in: books.map((b) => b._id) } } },
      { $group: { _id: "$book", count: { $sum: 1 } } },
    ]);
    const countByBook = new Map(counts.map((c) => [String(c._id), c.count]));

    res.json(books.map((b) => ({ ...b, chapterCount: countByBook.get(String(b._id)) ?? 0 })));
  } catch (err) {
    console.error("listAqidah failed:", err);
    res.status(500).json({ error: "Failed to list books" });
  }
};

// One aqidah book plus its chapters, each with its sections, and the pages read from its PDF (empty for a .docx).
export const getAqidah = async (req: Request<{ aqidahId: string }>, res: Response): Promise<void> => {
  const { aqidahId } = req.params;
  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }).lean() : null;
    if (!book) {
      res.status(404).json({ error: "Book not found" });
      return;
    }
    res.json({ ...book, ...(await chaptersAndPages(book._id)) });
  } catch (err) {
    console.error("getAqidah failed:", err);
    res.status(500).json({ error: "Failed to get book" });
  }
};

// One chapter of an aqidah book with its sections, plus prev/next chapter orders (null at the ends).
export const getAqidahChapter = async (
  req: Request<{ aqidahId: string; order: string }>,
  res: Response,
): Promise<void> => {
  const { aqidahId, order } = req.params;
  const chapterNumber = Number(order);
  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }).lean() : null;
    const chapter =
      book && Number.isInteger(chapterNumber)
        ? await Chapter.findOne({ book: book._id, chapterNumber }).lean()
        : null;
    if (!book || !chapter) {
      res.status(404).json({ error: "Chapter not found" });
      return;
    }
    const total = await Chapter.countDocuments({ book: book._id });
    res.json({
      ...toChapterJson(chapter),
      bookId: book._id,
      prev: chapterNumber > 1 ? chapterNumber - 1 : null,
      next: chapterNumber < total ? chapterNumber + 1 : null,
    });
  } catch (err) {
    console.error("getAqidahChapter failed:", err);
    res.status(500).json({ error: "Failed to get chapter" });
  }
};

// Expects `uploadBook` to have run first.
export const createAqidah = async (req: Request, res: Response): Promise<void> => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) {
    res.status(400).json({ error: "Title is required" });
    return;
  }
  let chapters = parseChapters(req.body.chapters);
  if (!chapters) {
    res.status(400).json({ error: "chapters must be a JSON array of { title, content }" });
    return;
  }
  const author = typeof req.body.author === "string" ? req.body.author.trim() : "";
  const files = (req.files ?? {}) as UploadedFiles;
  const cover = files.cover?.[0];
  const source = files.file?.[0];

  // No chapters typed in: build them from the uploaded file. A .docx is read now; a PDF is read with OCR in the
  // background after the response, and the book has importStatus "reading" until its chapters are saved.
  const readPdf = !chapters.length && source && !isDocx(source) ? source : undefined;

  let book;
  try {
    if (!chapters.length && source && isDocx(source)) chapters = (await convertDocxToJson(source.path, title)).chapters;
    book = await Book.create({
      category: "aqidah",
      title,
      author: author || undefined,
      coverUrl: cover && `/uploads/${cover.filename}`,
      sourceFileUrl: source && `/uploads/${source.filename}`,
      importStatus: readPdf ? "reading" : undefined,
    });
    const savedChapters = await saveChapters(book._id, chapters);
    res.status(201).json({ ...book.toObject(), chapterCount: savedChapters.length, chapters: savedChapters, pages: [] });
    if (readPdf) startPdfImport(book._id, `/uploads/${readPdf.filename}`, readPdf.path);
  } catch (err) {
    console.error("createAqidah failed:", err);
    // Don't leave a half-created book behind.
    if (book) {
      await Promise.allSettled([Book.deleteOne({ _id: book._id }), Chapter.deleteMany({ book: book._id })]);
    }
    res.status(500).json({ error: "Failed to create book" });
  }
};

// Removes files under /uploads that are no longer referenced. Best effort: a missing file is fine.
const removeUploads = (urls: (string | null | undefined)[]) =>
  Promise.allSettled(urls.filter(Boolean).map((url) => unlink(path.join(uploadsDir, path.basename(url!)))));

// Expects `uploadBook` to have run first. Every field is optional; only the ones sent change.
// `chapters` replaces all chapters. A new .docx `file` with no `chapters` replaces them with the file's; a new PDF
// `file` with no `chapters` does the same in the background (see createAqidah).
export const updateAqidah = async (req: Request<{ aqidahId: string }>, res: Response): Promise<void> => {
  const files = (req.files ?? {}) as UploadedFiles;
  const cover = files.cover?.[0];
  const source = files.file?.[0];
  const coverUrl = cover && `/uploads/${cover.filename}`;
  const sourceFileUrl = source && `/uploads/${source.filename}`;
  // Any early return must not leave the new uploads orphaned on disk.
  const reject = async (status: number, error: string) => {
    await removeUploads([coverUrl, sourceFileUrl]);
    res.status(status).json({ error });
  };

  const { aqidahId } = req.params;
  const body = req.body ?? {};
  const title = body.title === undefined ? undefined : typeof body.title === "string" ? body.title.trim() : "";
  if (title !== undefined && !title) return reject(400, "Title cannot be empty");
  let chapters = body.chapters === undefined ? undefined : parseChapters(body.chapters);
  if (chapters === null) return reject(400, "chapters must be a JSON array of { title, content }");

  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }) : null;
    if (!book) return reject(404, "Book not found");
    // A new .docx with no chapters typed in replaces the chapters with the file's.
    if (source && isDocx(source) && !chapters?.length) {
      chapters = (await convertDocxToJson(source.path, title ?? book.title)).chapters;
    }
    // New chapters or a new file end any PDF reading still running for the old file.
    if (source || chapters) book.set(clearImport);
    const readPdf = source && !isDocx(source) && !chapters?.length ? source : undefined;
    if (readPdf) book.importStatus = "reading";

    // A new file also replaces the .docx written from the old PDF.
    const replacedFiles = [coverUrl && book.coverUrl, sourceFileUrl && book.sourceFileUrl, sourceFileUrl && book.docxUrl];
    if (sourceFileUrl) book.docxUrl = undefined;
    if (title !== undefined) book.title = title;
    // An empty author clears it.
    if (body.author !== undefined) book.author = String(body.author).trim() || undefined;
    if (coverUrl) book.coverUrl = coverUrl;
    if (sourceFileUrl) book.sourceFileUrl = sourceFileUrl;
    await book.save();
    if (chapters) {
      await Chapter.deleteMany({ book: book._id });
      await saveChapters(book._id, chapters);
    }
    // The pages were read from the old file.
    if (sourceFileUrl) await BookPage.deleteMany({ book: book._id });
    await removeUploads(replacedFiles);

    res.json({ ...book.toObject(), ...(await chaptersAndPages(book._id)) });
    if (readPdf) startPdfImport(book._id, sourceFileUrl!, readPdf.path);
  } catch (err) {
    console.error("updateAqidah failed:", err);
    await reject(500, "Failed to update book");
  }
};

// Replaces one section's text and its Khmer translation. JSON body:
// { title, titleKm?, definitions: [{ term, text, termKm?, textKm? }], paragraphs: [string], paragraphsKm?: [string] }
// paragraphsKm[i] translates paragraphs[i]; a paragraph with empty Arabic text is dropped along with its translation.
export const updateAqidahSection = async (
  req: Request<{ aqidahId: string; order: string; sectionId: string }>,
  res: Response,
): Promise<void> => {
  const { aqidahId, order, sectionId } = req.params;
  const chapterNumber = Number(order);
  const body = req.body ?? {};

  const isString = (v: unknown): v is string => typeof v === "string";
  const optional = (v: unknown) => v === undefined || isString(v);
  const trim = (v: unknown) => (isString(v) ? v.trim() : "");

  // A titled section must stay titled: untitled ones are chapter intros and have no page of their own.
  const title = trim(body.title);
  const validParagraphs =
    Array.isArray(body.paragraphs) &&
    body.paragraphs.every(isString) &&
    (body.paragraphsKm === undefined || (Array.isArray(body.paragraphsKm) && body.paragraphsKm.every(isString)));
  const validDefinitions =
    Array.isArray(body.definitions) &&
    body.definitions.every(
      (d: any) => isString(d?.term) && isString(d?.text) && optional(d?.termKm) && optional(d?.textKm),
    );
  if (!title || !optional(body.titleKm) || !validParagraphs || !validDefinitions) {
    res.status(400).json({
      error:
        "Body must be { title, titleKm?, definitions: [{ term, text, termKm?, textKm? }], paragraphs: [string], paragraphsKm?: [string] }",
    });
    return;
  }

  const titleKm = trim(body.titleKm);
  const kept = (body.paragraphs as string[])
    .map((p, i) => ({ text: p.trim(), km: trim(body.paragraphsKm?.[i]) }))
    .filter((p) => p.text);
  const paragraphs = kept.map((p) => p.text);
  const paragraphsKm = kept.map((p) => p.km);
  const definitions = (body.definitions as any[])
    .map((d) => ({ term: trim(d.term), text: trim(d.text), termKm: trim(d.termKm), textKm: trim(d.textKm) }))
    .filter((d) => d.term && d.text);

  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }).lean() : null;
    const result =
      book && Number.isInteger(chapterNumber)
        ? await Chapter.findOneAndUpdate(
            { book: book._id, chapterNumber, "sections.id": sectionId },
            {
              $set: {
                "sections.$.title": title,
                "sections.$.titleKm": titleKm,
                "sections.$.definitions": definitions,
                "sections.$.paragraphs": paragraphs,
                "sections.$.paragraphsKm": paragraphsKm,
              },
            },
            { new: true },
          ).lean()
        : null;
    const section = result && toChapterJson(result).sections.find((s) => s.id === sectionId);
    if (!section) {
      res.status(404).json({ error: "Section not found" });
      return;
    }
    res.json(section);
  } catch (err) {
    console.error("updateAqidahSection failed:", err);
    res.status(500).json({ error: "Failed to update section" });
  }
};

// Replaces one page read from the book's PDF. JSON body: { paragraphs: [{ text, align?, size?, indent?, color? }] }.
// Each text is kept as written, line breaks included; empty paragraphs are dropped. The whole page is replaced, so a
// layout field left out gets the body-text default (right-aligned, size 1, no indent, normal colour) rather than
// keeping the OCR's: send each paragraph as GET returned it, with only its text changed. 409 while the PDF is read.
export const updateAqidahPage = async (
  req: Request<{ aqidahId: string; pageNumber: string }>,
  res: Response,
): Promise<void> => {
  const { aqidahId } = req.params;
  const pageNumber = Number(req.params.pageNumber);
  const raw = req.body?.paragraphs;
  const isNumber = (v: unknown, min: number, max: number) => typeof v === "number" && v >= min && v <= max;
  const valid =
    Array.isArray(raw) &&
    raw.every(
      (p) =>
        typeof p?.text === "string" &&
        (p.align === undefined || aligns.includes(p.align)) &&
        (p.size === undefined || isNumber(p.size, 0.5, 3)) &&
        (p.indent === undefined || isNumber(p.indent, 0, 0.5)) &&
        (p.color === undefined || p.color === null || /^#[0-9a-f]{6}$/i.test(p.color)),
    );
  if (!valid) {
    res.status(400).json({
      error: "Body must be { paragraphs: [{ text, align?: left|right|center|justify, size?: 0.5-3, indent?: 0-0.5, color?: #rrggbb }] }",
    });
    return;
  }
  // Only line ends are normalised and the paragraph's outer whitespace trimmed; its lines stay as they are.
  const paragraphs = (raw as PageParagraph[])
    .map((p) => ({
      text: p.text.replace(/\r\n?/g, "\n").trim(),
      align: p.align ?? "right",
      size: p.size ?? 1,
      indent: p.indent ?? 0,
      color: p.color ?? null,
    }))
    .filter((p) => p.text);
  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }).lean() : null;
    // The reading replaces every page when it ends, which would lose this edit.
    if (book?.importStatus === "reading") {
      res.status(409).json({ error: "The PDF is still being read. Edit the page when it is done." });
      return;
    }
    const page =
      book && Number.isInteger(pageNumber)
        ? await BookPage.findOneAndUpdate({ book: book._id, pageNumber }, { paragraphs }, { new: true }).lean()
        : null;
    if (!page) {
      res.status(404).json({ error: "Page not found" });
      return;
    }
    res.json(toPageJson(page));
  } catch (err) {
    console.error("updateAqidahPage failed:", err);
    res.status(500).json({ error: "Failed to update page" });
  }
};

// Replaces the book's chapters with its PDF pages, split where the editor marked headings. JSON body:
// { marks: [{ page, paragraph, role: "chapter" | "section" }] }; `paragraph` is the 0-based index on the page, as
// GET returns the pages. 409 while the PDF is read.
export const convertAqidahPages = async (req: Request<{ aqidahId: string }>, res: Response): Promise<void> => {
  const { aqidahId } = req.params;
  const marks = parseMarks(req.body?.marks);
  if (!marks) {
    res.status(400).json({ error: 'Body must be { marks: [{ page, paragraph, role: "chapter" | "section" }] }' });
    return;
  }
  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }).lean() : null;
    if (!book) {
      res.status(404).json({ error: "Book not found" });
      return;
    }
    if (book.importStatus === "reading") {
      res.status(409).json({ error: "The PDF is still being read. Convert the pages when it is done." });
      return;
    }
    const result = await convertMarkedPages(book._id, marks);
    if (result.error !== undefined) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ chapterCount: result.chapters.length, chapters: result.chapters });
  } catch (err) {
    console.error("convertAqidahPages failed:", err);
    res.status(500).json({ error: "Failed to convert pages" });
  }
};

// Removes the book, its chapters, its pages and its uploaded files.
export const deleteAqidah = async (req: Request<{ aqidahId: string }>, res: Response): Promise<void> => {
  const { aqidahId } = req.params;
  try {
    const book = isValidObjectId(aqidahId)
      ? await Book.findOneAndDelete({ _id: aqidahId, category: "aqidah" }).lean()
      : null;
    if (!book) {
      res.status(404).json({ error: "Book not found" });
      return;
    }
    await Promise.all([Chapter.deleteMany({ book: book._id }), BookPage.deleteMany({ book: book._id })]);
    await removeUploads([book.coverUrl, book.sourceFileUrl, book.docxUrl]);
    res.status(204).end();
  } catch (err) {
    console.error("deleteAqidah failed:", err);
    res.status(500).json({ error: "Failed to delete book" });
  }
};

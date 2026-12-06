import { unlink } from "node:fs/promises";
import path from "node:path";
import type { Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { uploadsDir } from "../middleware/uploadBook";
import { Book } from "../models/Book";
import { Chapter } from "../models/Chapter";
import { convertDocxToChapters } from "../services/docx.service";
import { parseChapters, saveChapters, toChapterJson } from "./bookChapters";

type UploadedFiles = Partial<Record<"cover" | "file", Express.Multer.File[]>>;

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

// One aqidah book plus its chapters, each with its sections.
export const getAqidah = async (req: Request<{ aqidahId: string }>, res: Response): Promise<void> => {
  const { aqidahId } = req.params;
  try {
    const book = isValidObjectId(aqidahId) ? await Book.findOne({ _id: aqidahId, category: "aqidah" }).lean() : null;
    if (!book) {
      res.status(404).json({ error: "Book not found" });
      return;
    }
    const chapters = await Chapter.find({ book: book._id }).sort({ chapterNumber: 1 }).lean();
    res.json({ ...book, chapterCount: chapters.length, chapters: chapters.map(toChapterJson) });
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

  let book;
  try {
    // No chapters typed in: build them from the uploaded .docx.
    if (!chapters.length && source) chapters = (await convertDocxToChapters(source.path, title)).chapters;
    book = await Book.create({
      category: "aqidah",
      title,
      author: author || undefined,
      coverUrl: cover && `/uploads/${cover.filename}`,
      sourceFileUrl: source && `/uploads/${source.filename}`,
    });
    const savedChapters = await saveChapters(book._id, chapters);
    res.status(201).json({ ...book.toObject(), chapterCount: savedChapters.length, chapters: savedChapters });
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
// `chapters` replaces all chapters. The PDF `file` is only stored, never read.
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
    if (source && !chapters?.length) {
      chapters = (await convertDocxToChapters(source.path, title ?? book.title)).chapters;
    }

    const replacedFiles = [coverUrl && book.coverUrl, sourceFileUrl && book.sourceFileUrl];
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
    await removeUploads(replacedFiles);

    const saved = await Chapter.find({ book: book._id }).sort({ chapterNumber: 1 }).lean();
    res.json({ ...book.toObject(), chapterCount: saved.length, chapters: saved.map(toChapterJson) });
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

// Removes the book, its chapters and its uploaded files.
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
    await Chapter.deleteMany({ book: book._id });
    await removeUploads([book.coverUrl, book.sourceFileUrl]);
    res.status(204).end();
  } catch (err) {
    console.error("deleteAqidah failed:", err);
    res.status(500).json({ error: "Failed to delete book" });
  }
};

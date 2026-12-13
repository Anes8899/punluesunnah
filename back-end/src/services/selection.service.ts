import type { Types } from "mongoose";
import { BookPage } from "../models/BookPage";
import { Chapter } from "../models/Chapter";
import { parseSections, type ChapterData, type HeadingLine } from "./chapters.service";
import { saveChapters } from "./bookChapters.service";

// Turns a book's OCR'd pages into chapters, using the paragraphs an editor marked as headings.
// A mark points at one paragraph: `page` is its pageNumber, `paragraph` its 0-based index on that page.
// Every paragraph that is not marked is body text of the section above it.
// `title` is the part of the paragraph the editor selected as the heading; without it the whole paragraph is.
export type MarkRole = "chapter" | "section";
export type Mark = { page: number; paragraph: number; role: MarkRole; title?: string };

const roles: MarkRole[] = ["chapter", "section"];

// An OCR paragraph keeps its line breaks; in a chapter it is one line of text, its runs of spaces made one so a
// title selected in the admin (which collapses them too) is found in it.
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

// Returns null when `raw` is not an array of { page, paragraph, role, title? }.
export const parseMarks = (raw: unknown): Mark[] | null => {
  if (!Array.isArray(raw)) return null;
  const marks: Mark[] = [];
  for (const m of raw) {
    if (!Number.isInteger(m?.page) || !Number.isInteger(m?.paragraph) || m.paragraph < 0 || !roles.includes(m?.role)) {
      return null;
    }
    if (m.title !== undefined && typeof m.title !== "string") return null;
    const title = typeof m.title === "string" ? oneLine(m.title) : "";
    marks.push({ page: m.page, paragraph: m.paragraph, role: m.role, ...(title && { title }) });
  }
  return marks;
};

type Page = { pageNumber: number; paragraphs: unknown[] };

const paragraphText = (p: unknown) => oneLine(typeof p === "string" ? p : ((p as { text?: string })?.text ?? ""));

// Builds chapters -> sections -> definitions / paragraphs, the shape models/Chapter.ts stores.
// A marked paragraph with a selected title is split around it: text before the title stays with the section above,
// text after it opens the new chapter or section.
// Paragraphs before the first chapter mark (cover, contents…) are left out. Body text between a chapter heading and
// its first section heading goes into an untitled section, as parseSections does for other imports.
// Returns an error message instead when a mark doesn't fit the pages.
export const pagesToChapters = (pages: Page[], marks: Mark[]): ChapterData[] | string => {
  const markAt = new Map<string, Mark>();
  for (const m of marks) markAt.set(`${m.page}:${m.paragraph}`, m);

  const found = new Set<string>();
  let early: number | undefined;
  let lostTitle: Mark | undefined;
  const chapters: { title: string; lines: (string | HeadingLine)[] }[] = [];
  const sorted = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);
  for (const page of sorted) {
    page.paragraphs.forEach((p, i) => {
      const key = `${page.pageNumber}:${i}`;
      const mark = markAt.get(key);
      const role = mark?.role;
      const text = paragraphText(p);
      if (mark) found.add(key);

      // The heading, and the paragraph's text before and after it.
      let heading = text;
      let before = "";
      let after = "";
      if (mark?.title) {
        const at = text.indexOf(mark.title);
        if (at < 0) {
          lostTitle ??= mark;
          return;
        }
        heading = mark.title;
        before = text.slice(0, at).trim();
        after = text.slice(at + mark.title.length).trim();
      }

      const current = chapters.at(-1);
      if (before) current?.lines.push(before);
      if (role === "chapter") {
        chapters.push({ title: heading, lines: after ? [after] : [] });
        return;
      }
      if (!current) {
        if (role === "section") early ??= page.pageNumber;
        return;
      }
      if (role === "section") {
        current.lines.push({ heading });
        if (after) current.lines.push(after);
      } else if (text) current.lines.push(text);
    });
  }

  const missing = marks.find((m) => !found.has(`${m.page}:${m.paragraph}`));
  if (missing) return `Page ${missing.page} has no paragraph ${missing.paragraph}`;
  if (lostTitle) {
    return `The title "${lostTitle.title}" is no longer in its paragraph on page ${lostTitle.page}. Select it again.`;
  }
  if (!chapters.length) return "Mark at least one paragraph as a chapter";
  if (early !== undefined) return `The section on page ${early} comes before the first chapter`;
  const untitled = chapters.findIndex((c) => !c.title);
  if (untitled >= 0) return `Chapter ${untitled + 1} has an empty title`;

  // Only the marked paragraphs start sections: body text that looks like a heading stays body text.
  return chapters.map((c, i) => ({
    title: c.title,
    sections: parseSections(i + 1, c.lines, { detectHeadings: false }),
  }));
};

// Converts the book's pages with `marks` and replaces its chapters with the result, in the API shape.
// Returns an error message when the marks don't fit the pages; nothing is changed then.
export const convertMarkedPages = async (bookId: Types.ObjectId, marks: Mark[]) => {
  const pages = await BookPage.find({ book: bookId }).lean();
  const chapters = pagesToChapters(pages, marks);
  if (typeof chapters === "string") return { error: chapters };
  await Chapter.deleteMany({ book: bookId });
  return { chapters: await saveChapters(bookId, chapters) };
};

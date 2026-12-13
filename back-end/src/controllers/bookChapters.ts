import type { Types } from "mongoose";
import { Chapter } from "../models/Chapter";
import { parseSections, type ChapterData, type Section } from "../services/chapters.service";

// `chapters` is a JSON string in form-data or an array in a JSON body: [{ title, content? }, ...].
// Chapter order is the array order; each content is split into sections like a PDF's text.
// Returns null when the value is malformed.
export const parseChapters = (raw: unknown): ChapterData[] | null => {
  if (raw === undefined || raw === "") return [];
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(value)) return null;

  const chapters: ChapterData[] = [];
  for (const c of value) {
    const title = typeof c?.title === "string" ? c.title.trim() : "";
    if (!title) return null;
    const content = typeof c.content === "string" ? c.content : "";
    chapters.push({ title, sections: parseSections(chapters.length + 1, content.split("\n")) });
  }
  return chapters;
};

type StoredChapter = { chapterNumber: number; title: string; sections: Section[] };

// The API shape of a chapter: { id, title, sections: [{ id, title, titleKm, definitions, paragraphs, paragraphsKm }] }.
// Khmer fields are filled in here because .lean() skips schema defaults on documents saved before they existed.
export const toChapterJson =(c: StoredChapter) => ({
  id: c.chapterNumber,
  title: c.title,
  sections: c.sections.map((s) => ({
    id: s.id,
    title: s.title,
    note: s.note ?? null,
    titleKm: s.titleKm ?? "",
    definitions: s.definitions.map((d) => ({ term: d.term, text: d.text, termKm: d.termKm ?? "", textKm: d.textKm ?? "" })),
    paragraphs: s.paragraphs,
    paragraphsKm: s.paragraphs.map((_, i) => s.paragraphsKm?.[i] ?? ""),
  })),
});

export const saveChapters = async (bookId: Types.ObjectId, chapters: ChapterData[]) => {
  const created = await Chapter.insertMany(
    chapters.map((c, i) => ({ book: bookId, chapterNumber: i + 1, title: c.title, sections: c.sections })),
  );
  return created.map(toChapterJson);
};

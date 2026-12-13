import type { BookWithChapters, Section } from "@/lib/api"

export type TranslationStatus = "done" | "partial" | "missing"

const has = (s?: string | null) => !!s && s.trim() !== ""

// A section is done when its title, every definition and every paragraph has Khmer.
export function sectionStatus(section: Section): TranslationStatus {
  const parts = [
    has(section.titleKm),
    ...section.definitions.map((d) => has(d.textKm)),
    ...section.paragraphs.map((_, i) => has(section.paragraphsKm[i])),
  ]
  const done = parts.filter(Boolean).length
  if (done === parts.length) return "done"
  return done === 0 ? "missing" : "partial"
}

// Only titled sections are shown in the admin, so only they count.
export function bookProgress(book: BookWithChapters) {
  const sections = book.chapters.flatMap((c) => c.sections.filter((s) => s.title))
  const done = sections.filter((s) => sectionStatus(s) === "done").length
  return { done, total: sections.length }
}

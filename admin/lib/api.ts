export const API_URL = process.env.API_URL ?? "http://localhost:4000"

export type BookCategory = "aqidah" | "akhlaq"

export type Book = {
  _id: string
  category: string
  title: string
  author?: string
  coverUrl?: string
  sourceFileUrl?: string
  // Only on books read before pages were kept as read: their OCR text as a .docx.
  docxUrl?: string
  // "reading" while an uploaded PDF is being read into pages in the background; "failed" if that failed.
  importStatus?: "reading" | "failed"
  importError?: string
  importPagesDone?: number
  importPagesTotal?: number
  chapterCount: number
  createdAt: string
  updatedAt: string
}

// Uploaded files are stored as API-relative paths like /uploads/abc.pdf.
const absolute = (url?: string) => (url?.startsWith("/") ? `${API_URL}${url}` : url)

// `*Km` fields are the Khmer translation ("" when not translated); paragraphsKm[i] translates paragraphs[i].
export type Section = {
  id: string
  title: string
  // From a trailing "( … )" in the heading; null when there was none.
  note: string | null
  titleKm: string
  definitions: { term: string; text: string; termKm: string; textKm: string }[]
  paragraphs: string[]
  paragraphsKm: string[]
}

export type Chapter = { id: number; title: string; sections: Section[] }

export type Align = "left" | "right" | "center" | "justify"

// One paragraph as OCR read it, laid out as on the PDF page: its lines joined with "\n"; its alignment; its size
// next to body text (1); its first-line indent as a share of the column width; its colour when not black.
export type PageParagraph = { text: string; align: Align; size: number; indent: number; color: string | null }

// One page of an uploaded PDF as OCR read it. textSize is the body text's height as a share of the column width,
// to draw the page at any width with lines breaking about where the PDF's do; null on pages read before it was kept.
export type Page = { number: number; textSize: number | null; paragraphs: PageParagraph[] }

export type BookWithChapters = Book & { chapters: Chapter[]; pages: Page[] }

const withAbsoluteUrls = <T extends Book>(b: T): T => ({
  ...b,
  coverUrl: absolute(b.coverUrl),
  sourceFileUrl: absolute(b.sourceFileUrl),
  docxUrl: absolute(b.docxUrl),
})

// Null when the book doesn't exist.
export async function getBook(category: BookCategory, id: string): Promise<BookWithChapters | null> {
  const res = await fetch(`${API_URL}/${category}/${encodeURIComponent(id)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GET /${category}/${id} failed with ${res.status}`)
  return withAbsoluteUrls(await res.json())
}

export async function getBooks(category: BookCategory): Promise<Book[]> {
  const res = await fetch(`${API_URL}/${category}`)
  if (!res.ok) throw new Error(`GET /${category} failed with ${res.status}`)
  const books: Book[] = await res.json()
  return books.map(withAbsoluteUrls)
}

// A paragraph of a PDF page an editor marked as a chapter or section title. `paragraph` is its index on the page.
export type MarkRole = "chapter" | "section"
// `title` is the part of the paragraph selected as the heading; without it the whole paragraph is.
export type Mark = { page: number; paragraph: number; role: MarkRole; title?: string }

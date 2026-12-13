export const API_URL = process.env.API_URL ?? "http://localhost:4000"

export type BookCategory = "aqidah" | "akhlaq"

export type Book = {
  _id: string
  category: string
  title: string
  author?: string
  coverUrl?: string
  sourceFileUrl?: string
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

export type BookWithChapters = Book & { chapters: Chapter[] }

const withAbsoluteUrls = <T extends Book>(b: T): T => ({
  ...b,
  coverUrl: absolute(b.coverUrl),
  sourceFileUrl: absolute(b.sourceFileUrl),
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

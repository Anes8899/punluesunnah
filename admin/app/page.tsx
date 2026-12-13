import Link from "next/link"

import { BookThumb } from "@/components/book-card"
import { Notice } from "@/components/book-library"
import { PageHeader, Progress } from "@/components/page-header"
import { getBook, getBooks, type BookWithChapters } from "@/lib/api"
import { bookProgress, sectionStatus } from "@/lib/translation"

const TODO_LIMIT = 12

export default async function OverviewPage() {
  let books: BookWithChapters[] = []
  let akhlaqCount: number | null = null
  let error: string | null = null
  try {
    const list = await getBooks("aqidah")
    books = (await Promise.all(list.map((b) => getBook("aqidah", b._id)))).filter((b) => b !== null)
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load books"
  }
  try {
    akhlaqCount = (await getBooks("akhlaq")).length
  } catch {
    // Shown as unknown below; the Aqidah error already covers a down back-end.
  }

  // Untranslated sections in reading order, book by book.
  const todo = books.flatMap((book) =>
    book.chapters.flatMap((chapter) =>
      chapter.sections
        .filter((s) => s.title && sectionStatus(s) !== "done")
        .map((section) => ({ book, chapter, section, status: sectionStatus(section) })),
    ),
  )
  const totals = books.map(bookProgress).reduce((a, p) => ({ done: a.done + p.done, total: a.total + p.total }), { done: 0, total: 0 })

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-5 py-8 md:px-8">
      <PageHeader
        title="Overview"
        description={
          error
            ? undefined
            : `${totals.done} of ${totals.total} Aqidah sections have a Khmer translation.${
                akhlaqCount !== null ? ` Akhlaq has ${akhlaqCount} ${akhlaqCount === 1 ? "book" : "books"}.` : ""
              }`
        }
      />

      {error ? (
        <Notice tone="error">
          Couldn&apos;t load books: {error}. Check that the back-end is running on port 4000, then reload.
        </Notice>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="flex items-baseline justify-between gap-4">
              <span className="font-semibold">Needs translation</span>
              {todo.length > 0 && <span className="text-sm text-muted-foreground tabular-nums">{todo.length} sections</span>}
            </h2>
            {todo.length === 0 ? (
              <Notice>Every Aqidah section has a Khmer translation.</Notice>
            ) : (
              <ul className="divide-y rounded-md border bg-card">
                {todo.slice(0, TODO_LIMIT).map(({ book, chapter, section, status }) => (
                  <li key={`${book._id}/${chapter.id}/${section.id}`}>
                    <Link
                      href={`/aqidah/${book._id}/${chapter.id}/${encodeURIComponent(section.id)}`}
                      className="flex items-center gap-4 px-4 py-3 hover:bg-muted/30"
                    >
                      <span
                        className={`w-20 shrink-0 text-xs ${status === "missing" ? "text-warn" : "text-muted-foreground"}`}
                      >
                        {status === "missing" ? "Not started" : "Partly done"}
                      </span>
                      <span dir="auto" className="min-w-0 flex-1 truncate font-arabic text-lg">
                        {section.title}
                      </span>
                      <span dir="auto" className="hidden w-48 shrink-0 truncate text-sm text-muted-foreground md:block">
                        {book.title}
                      </span>
                    </Link>
                  </li>
                ))}
                {todo.length > TODO_LIMIT && (
                  <li className="px-4 py-3 text-sm text-muted-foreground">
                    And {todo.length - TODO_LIMIT} more. Open a book below to see all of its sections.
                  </li>
                )}
              </ul>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">Aqidah books</h2>
            {books.length === 0 ? (
              <Notice>
                No Aqidah books yet.{" "}
                <Link href="/aqidah" className="font-medium text-primary hover:underline">
                  Upload one
                </Link>
                .
              </Notice>
            ) : (
              <ul className="divide-y rounded-md border bg-card">
                {books.map((book) => (
                  <li key={book._id}>
                    <Link href={`/aqidah/${book._id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30">
                      <BookThumb book={book} className="w-8" />
                      <span dir="auto" className="min-w-0 flex-1 truncate font-medium">
                        {book.title}
                      </span>
                      <span className="text-sm">
                        <Progress {...bookProgress(book)} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  )
}

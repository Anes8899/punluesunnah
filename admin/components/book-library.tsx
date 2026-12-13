import Link from "next/link"
import { FileText } from "lucide-react"

import { BookThumb } from "@/components/book-card"
import { DeleteBookButton } from "@/components/delete-book-button"
import { ImportStatus } from "@/components/import-status"
import { PageHeader, Progress } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { UploadBookSheet } from "@/components/upload-book-sheet"
import { getBook, getBooks, type Book, type BookCategory } from "@/lib/api"
import { bookProgress } from "@/lib/translation"

export const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })

export async function BookLibrary({
  title,
  category,
  linkBooks = false,
}: {
  title: string
  category: BookCategory
  // Link each book to /<category>/<id> and show translation progress; only for categories with book pages.
  linkBooks?: boolean
}) {
  let books: Book[] = []
  let error: string | null = null
  try {
    books = await getBooks(category)
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load books"
  }

  // Progress needs each book's sections, which the list endpoint doesn't return.
  const progress = linkBooks
    ? await Promise.all(books.map((b) => getBook(category, b._id).then((full) => (full ? bookProgress(full) : null)).catch(() => null)))
    : []

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-8 md:px-8">
      <PageHeader
        title={title}
        description={error ? undefined : `${books.length} ${books.length === 1 ? "book" : "books"}`}
        action={<UploadBookSheet category={category} title={title} />}
      />

      {error ? (
        <Notice tone="error">
          Couldn&apos;t load books: {error}. Check that the back-end is running on port 4000, then reload.
        </Notice>
      ) : books.length === 0 ? (
        <Notice>No {title} books yet. Use Upload book to add one from a Word or PDF file.</Notice>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Book</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Chapters</th>
                {linkBooks && <th className="px-4 py-2.5 font-medium">Translated</th>}
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">Updated</th>
                <th className="w-0 px-2 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {books.map((book, i) => (
                <tr key={book._id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <BookThumb book={book} />
                      <div className="flex min-w-0 flex-col">
                        {linkBooks ? (
                          <Link href={`/${category}/${book._id}`} dir="auto" className="truncate font-medium hover:underline">
                            {book.title}
                          </Link>
                        ) : (
                          <span dir="auto" className="truncate font-medium">
                            {book.title}
                          </span>
                        )}
                        <span dir="auto" className="truncate text-muted-foreground">
                          {book.author || "No author"}
                        </span>
                        <ImportStatus book={book} className="truncate text-xs" />
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 tabular-nums sm:table-cell">{book.chapterCount}</td>
                  {linkBooks && (
                    <td className="px-4 py-3">
                      {progress[i] ? <Progress {...progress[i]} /> : <span className="text-muted-foreground">–</span>}
                    </td>
                  )}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground md:table-cell">
                    {dateFormat.format(new Date(book.updatedAt))}
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {book.sourceFileUrl && (
                        <a
                          href={book.sourceFileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open the uploaded file"
                          aria-label={`Open the uploaded file for ${book.title}`}
                          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <FileText className="size-4" />
                        </a>
                      )}
                      <DeleteBookButton compact category={category} bookId={book._id} title={book.title} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}

export function BookLibrarySkeleton() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-8 md:px-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex flex-col divide-y rounded-md border bg-card">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="aspect-[3/4] w-9" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "error" }) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={`rounded-md border px-4 py-3 text-sm ${
        tone === "error" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-dashed text-muted-foreground"
      }`}
    >
      {children}
    </p>
  )
}

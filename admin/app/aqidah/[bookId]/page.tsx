import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, FileText } from "lucide-react"

import { BookThumb } from "@/components/book-card"
import { ChapterAccordion } from "@/components/chapter-accordion"
import { DeleteBookButton } from "@/components/delete-book-button"
import { Notice } from "@/components/book-library"
import { Progress } from "@/components/page-header"
import { getBook } from "@/lib/api"
import { bookProgress } from "@/lib/translation"

export default async function AqidahBookPage(props: PageProps<"/aqidah/[bookId]">) {
  const { bookId } = await props.params
  const book = await getBook("aqidah", bookId)
  if (!book) notFound()

  const progress = bookProgress(book)

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-5 py-8 md:px-8">
      <Link href="/aqidah" className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Aqidah
      </Link>

      <header className="flex items-start gap-4">
        <BookThumb book={book} className="w-16" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 dir="auto" className="font-arabic text-2xl leading-snug font-semibold">
            {book.title}
          </h1>
          <p dir="auto" className="text-sm text-muted-foreground">
            {book.author || "No author"}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="text-muted-foreground tabular-nums">
              {book.chapterCount} {book.chapterCount === 1 ? "chapter" : "chapters"}
            </span>
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              Translated <Progress {...progress} />
            </span>
            {book.sourceFileUrl && (
              <a
                href={book.sourceFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                <FileText className="size-4" />
                Word file
              </a>
            )}
          </div>
        </div>
        <DeleteBookButton category="aqidah" bookId={bookId} title={book.title} />
      </header>

      {book.chapters.length === 0 ? (
        <Notice>No chapters were found in this book&apos;s Word file.</Notice>
      ) : (
        <ChapterAccordion chapters={book.chapters} basePath={`/aqidah/${encodeURIComponent(bookId)}`} />
      )}
    </main>
  )
}

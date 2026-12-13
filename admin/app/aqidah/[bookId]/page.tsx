import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, FileText } from "lucide-react"

import { BookThumb } from "@/components/book-card"
import { ChapterAccordion } from "@/components/chapter-accordion"
import { DeleteBookButton } from "@/components/delete-book-button"
import { ImportStatus } from "@/components/import-status"
import { Notice } from "@/components/book-library"
import { PageList } from "@/components/page-editor"
import { Progress } from "@/components/page-header"
import { getBook } from "@/lib/api"
import { bookProgress } from "@/lib/translation"

export default async function AqidahBookPage(props: PageProps<"/aqidah/[bookId]">) {
  const { bookId } = await props.params
  const book = await getBook("aqidah", bookId)
  if (!book) notFound()

  const progress = bookProgress(book)
  const pages = book.pages ?? []
  const pdfUrl = book.sourceFileUrl?.toLowerCase().endsWith(".pdf") ? book.sourceFileUrl : undefined

  return (
    <main className={`mx-auto flex w-full ${pdfUrl && pages.length ? "max-w-7xl" : "max-w-4xl"} flex-col gap-6 px-5 py-8 md:px-8`}>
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
            <ImportStatus book={book} />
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
                {book.sourceFileUrl.toLowerCase().endsWith(".pdf") ? "PDF file" : "Word file"}
              </a>
            )}
            {book.docxUrl && (
              <a
                href={book.docxUrl}
                download
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                <FileText className="size-4" />
                Word file (from PDF)
              </a>
            )}
          </div>
        </div>
        <DeleteBookButton category="aqidah" bookId={bookId} title={book.title} />
      </header>

      {pages.length > 0 && book.chapters.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-muted-foreground">Chapters</h2>
          <ChapterAccordion chapters={book.chapters} basePath={`/aqidah/${encodeURIComponent(bookId)}`} />
        </section>
      )}

      {pages.length > 0 ? (
        <PageList category="aqidah" bookId={bookId} pages={pages} pdfUrl={pdfUrl} chapterCount={book.chapterCount} />
      ) : book.chapters.length === 0 ? (
        <Notice>
          {book.importStatus === "reading"
            ? "The pages will show here when the PDF has been read. This page updates by itself."
            : "No text was found in this book's file."}
        </Notice>
      ) : (
        <ChapterAccordion chapters={book.chapters} basePath={`/aqidah/${encodeURIComponent(bookId)}`} />
      )}
    </main>
  )
}

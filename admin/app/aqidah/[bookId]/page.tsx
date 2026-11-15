import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, BookOpen, FileText } from "lucide-react"

import { ChapterAccordion } from "@/components/chapter-accordion"
import { getBook } from "@/lib/api"

export default async function AqidahBookPage(props: PageProps<"/aqidah/[bookId]">) {
  const { bookId } = await props.params
  const book = await getBook("aqidah", bookId)
  if (!book) notFound()

  return (
    <main className="flex flex-col gap-6 p-6">
      <Link
        href="/aqidah"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Aqidah
      </Link>

      <div className="flex items-start gap-4">
        <div className="aspect-[3/4] w-24 shrink-0 overflow-hidden rounded-lg border bg-muted">
          {book.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={book.coverUrl} alt={book.title} className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center">
              <BookOpen className="size-8 text-muted-foreground/50" />
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{book.title}</h1>
          <p className="text-sm text-muted-foreground">{book.author || "Unknown author"}</p>
          <p className="text-sm text-muted-foreground">
            {book.chapterCount} {book.chapterCount === 1 ? "chapter" : "chapters"}
          </p>
          {book.sourceFileUrl && (
            <a
              href={book.sourceFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <FileText className="size-4" />
              Source PDF
            </a>
          )}
        </div>
      </div>

      {book.chapters.length === 0 ? (
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          This book has no chapters yet.
        </div>
      ) : (
        <ChapterAccordion chapters={book.chapters} basePath={`/aqidah/${encodeURIComponent(bookId)}`} />
      )}
    </main>
  )
}

"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

import type { Book } from "@/lib/api"

// How often the page reloads its data while a PDF is being read.
const refreshMs = 5000

// Shows whether the book's uploaded PDF is still being read into chapters, and reloads the page's data until it
// is done. Renders nothing when there is no reading in progress or failed.
export function ImportStatus({ book, className }: { book: Book; className?: string }) {
  const router = useRouter()
  const reading = book.importStatus === "reading"

  useEffect(() => {
    if (!reading) return
    const id = setInterval(() => router.refresh(), refreshMs)
    return () => clearInterval(id)
  }, [reading, router])

  if (reading) {
    const pages = book.importPagesTotal ? ` (page ${book.importPagesDone ?? 0} of ${book.importPagesTotal})` : ""
    return <span className={`text-muted-foreground ${className ?? ""}`}>Reading PDF{pages}…</span>
  }
  if (book.importStatus === "failed") {
    return (
      <span className={`text-destructive ${className ?? ""}`} title={book.importError}>
        Couldn&apos;t read the PDF{book.importError ? `: ${book.importError}` : ""}
      </span>
    )
  }
  return null
}

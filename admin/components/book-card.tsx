import { BookOpen } from "lucide-react"

import type { Book } from "@/lib/api"

// The book's cover at a fixed 3:4, or a plain grey block when it has none.
export function BookThumb({ book, className = "w-9" }: { book: Pick<Book, "coverUrl">; className?: string }) {
  return (
    <div className={`aspect-[3/4] shrink-0 overflow-hidden rounded-[3px] border bg-muted ${className}`}>
      {book.coverUrl ? (
        // Covers come from arbitrary hosts, so skip next/image's remote allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={book.coverUrl} alt="" className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground/60">
          <BookOpen className="size-[40%]" />
        </div>
      )}
    </div>
  )
}

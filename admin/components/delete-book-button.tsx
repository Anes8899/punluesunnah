"use client"

import { useState, useTransition } from "react"
import { Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { deleteBook } from "@/lib/actions"
import type { BookCategory } from "@/lib/api"

type Props = {
  category: BookCategory
  bookId: string
  title: string
  // Compact: a hover-revealed icon button meant to sit over a BookCard's cover.
  compact?: boolean
}

// Opens a confirmation dialog; deleting from it removes the book and returns to the library.
export function DeleteBookButton({ category, bookId, title, compact = false }: Props) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  const confirm = () =>
    startTransition(async () => {
      setError(undefined)
      // On success the action redirects, so we only get a result back on failure.
      const result = await deleteBook(category, bookId)
      if (!result.ok) setError(result.error)
    })

  const trigger = compact ? (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={`Delete ${title}`}
      title="Delete book"
      className="absolute top-2 right-2 z-10 text-destructive opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive"
    />
  ) : (
    <Button variant="destructive" size="sm" />
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Keep it open while the delete is in flight.
        if (pending) return
        setOpen(next)
        if (!next) setError(undefined)
      }}
    >
      <DialogTrigger render={trigger}>
        <Trash2 />
        {!compact && "Delete book"}
      </DialogTrigger>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>Delete this book?</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{title}</span> and all its chapters will be permanently
            deleted. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancel</DialogClose>
          <Button variant="destructive" disabled={pending} onClick={confirm}>
            <Trash2 />
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

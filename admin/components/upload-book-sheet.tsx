"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import { Plus, Upload, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { uploadBook, type UploadState } from "@/lib/actions"
import type { BookCategory } from "@/lib/api"

type ChapterDraft = { title: string; content: string }

export function UploadBookSheet({ category, title }: { category: BookCategory; title: string }) {
  const [open, setOpen] = useState(false)
  const [chapters, setChapters] = useState<ChapterDraft[]>([])
  const [bookFile, setBookFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [state, action, pending] = useActionState<UploadState, FormData>(async (_prev, formData) => {
    const result = await uploadBook(category, formData)
    if (result.ok) {
      setOpen(false)
      setChapters([])
      setBookFile(null)
      setCoverFile(null)
    }
    return result
  }, { ok: false })

  const updateChapter = (index: number, patch: Partial<ChapterDraft>) =>
    setChapters((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)))

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button />}>
        <Upload />
        Upload book
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Upload {title} book</SheetTitle>
          <SheetDescription>Add a book to the {title} library.</SheetDescription>
        </SheetHeader>

        <form action={action} className="flex flex-1 flex-col gap-4 overflow-y-auto px-4">
          <Field label="Title" htmlFor="title">
            <Input id="title" name="title" required />
          </Field>
          <Field label="Author" htmlFor="author">
            <Input id="author" name="author" />
          </Field>
          <Field label="Cover image" htmlFor="cover" hint="JPG, PNG or WebP">
            <FileDrop
              id="cover"
              accept="image/jpeg,image/png,image/webp"
              file={coverFile}
              onFile={setCoverFile}
              preview
            />
          </Field>
          <Field label="Book file" htmlFor="file" hint="Word (.docx) or PDF, up to 50 MB. A PDF is read with text recognition after upload, which takes a few seconds per page.">
            <FileDrop
              id="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,application/pdf"
              file={bookFile}
              onFile={setBookFile}
            />
          </Field>

          {/* The API reads chapters as a JSON string; array order is chapter order. */}
          <input type="hidden" name="chapters" value={JSON.stringify(chapters)} />
          <div className="flex flex-col gap-3">
            <span className="text-sm font-medium">Chapters</span>
            {chapters.map((chapter, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{i + 1}.</span>
                  <Input
                    aria-label={`Chapter ${i + 1} title`}
                    placeholder="Chapter title"
                    value={chapter.title}
                    onChange={(e) => updateChapter(i, { title: e.target.value })}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove chapter ${i + 1}`}
                    onClick={() => setChapters((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <X />
                  </Button>
                </div>
                <textarea
                  aria-label={`Chapter ${i + 1} content`}
                  placeholder="Chapter content (one paragraph per line)"
                  value={chapter.content}
                  onChange={(e) => updateChapter(i, { content: e.target.value })}
                  rows={5}
                  className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => setChapters((prev) => [...prev, { title: "", content: "" }])}
            >
              <Plus />
              Add chapter
            </Button>
          </div>

          {state.error && <p className="text-sm text-destructive">{state.error}</p>}

          <SheetFooter className="mt-auto px-0">
            <Button type="submit" disabled={pending}>
              {pending ? "Uploading…" : "Upload book"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function FileDrop({
  id,
  accept,
  file,
  onFile,
  preview = false,
}: {
  id: string
  accept: string
  file: File | null
  onFile: (file: File | null) => void
  /** Show the chosen image inside the box instead of the + icon. */
  preview?: boolean
}) {
  // The preview is made when a file is picked and remembers which file it is for,
  // so it disappears on its own when the parent clears or replaces the file.
  const [shown, setShown] = useState<{ file: File; url: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const previewUrl = shown && shown.file === file ? shown.url : null

  // Free the old blob URL when a new one replaces it or the box unmounts.
  useEffect(() => () => {
    if (shown) URL.revokeObjectURL(shown.url)
  }, [shown])

  const handleChange = (picked: File | null) => {
    onFile(picked)
    if (preview) setShown(picked ? { file: picked, url: URL.createObjectURL(picked) } : null)
  }

  return (
    // The real input covers the box invisibly, so clicking and dropping a file both work.
    <div className="relative flex h-32 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-input text-muted-foreground transition-colors hover:bg-muted/50 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL; next/image can't optimise it
        <img src={previewUrl} alt={file?.name ?? ""} className="h-full w-full object-contain p-2" />
      ) : (
        <>
          <Plus className="size-6" />
          <span className="max-w-full truncate px-3 text-sm">{file?.name ?? "Choose or drop a file"}</span>
        </>
      )}
      <input
        ref={inputRef}
        id={id}
        name={id}
        type="file"
        accept={accept}
        onChange={(e) => handleChange(e.target.files?.[0] ?? null)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {file && (
        // Sits above the invisible input so clicking it removes the file instead of opening the picker.
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          aria-label={`Remove ${file.name}`}
          onClick={() => {
            if (inputRef.current) inputRef.current.value = ""
            handleChange(null)
          }}
          className="absolute top-2 right-2 z-10"
        >
          <X />
        </Button>
      )}
    </div>
  )
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string
  htmlFor: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

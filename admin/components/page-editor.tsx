"use client"

import { useMemo, useState, useSyncExternalStore, useTransition } from "react"
import { ExternalLink, FileText, Pencil, Plus, Trash2 } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { convertPages, updatePage } from "@/lib/actions"
import { isArabic, PageText, paragraphStyle, type ParagraphMark } from "@/components/page-text"
import type { Align, BookCategory, Mark, MarkRole, Page, PageParagraph } from "@/lib/api"

const alignOptions: { value: Align; label: string }[] = [
  { value: "right", label: "Right" },
  { value: "center", label: "Center" },
  { value: "left", label: "Left" },
  { value: "justify", label: "Justify" },
]

// Lines don't wrap, so each line of the box is one line of the PDF.
const textareaClass =
  "field-sizing-content min-h-16 w-full overflow-x-auto rounded-lg border border-input bg-transparent px-3 py-2 text-lg leading-loose whitespace-pre outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"

// Marks are keyed "<page>:<paragraph>". `title` is the text selected as the heading, when only part of the
// paragraph is.
type StoredMark = { role: MarkRole; title?: string }
type Marks = Record<string, StoredMark>
const markKey = (page: number, paragraph: number) => `${page}:${paragraph}`

// Writes in this tab; other tabs hear the browser's own "storage" event.
const markListeners = new Set<() => void>()
const subscribeMarks = (onChange: () => void) => {
  markListeners.add(onChange)
  window.addEventListener("storage", onChange)
  return () => {
    markListeners.delete(onChange)
    window.removeEventListener("storage", onChange)
  }
}

// Marks saved before titles could be selected are a bare role.
const parseMarks = (raw: string): Marks => {
  try {
    const value = JSON.parse(raw)
    if (!value || typeof value !== "object") return {}
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, typeof v === "string" ? { role: v as MarkRole } : (v as StoredMark)]),
    )
  } catch {
    return {}
  }
}

// The marks stay in this browser between visits, so a long book can be marked over several sittings.
// The server has no localStorage, so it renders no marks and they appear once the page loads.
const useStoredMarks = (bookId: string) => {
  const storageKey = `page-marks:${bookId}`
  const raw = useSyncExternalStore(
    subscribeMarks,
    () => localStorage.getItem(storageKey) ?? "{}",
    () => "{}",
  )
  const marks = useMemo(() => parseMarks(raw), [raw])
  const update = (change: (m: Marks) => Marks) => {
    const current = parseMarks(localStorage.getItem(storageKey) ?? "{}")
    localStorage.setItem(storageKey, JSON.stringify(change(current)))
    markListeners.forEach((l) => l())
  }
  return [marks, update] as const
}

// The pages read from a book's PDF, each shown as OCR read it, with an Edit button to fix its text. With pdfUrl the
// original PDF stays beside them on large screens, to compare with; a page's PDF button turns it to that page.
// Paragraphs can be marked as chapter and section titles, then converted into the book's chapters.
export function PageList({
  category,
  bookId,
  pages,
  pdfUrl,
  chapterCount,
}: {
  category: BookCategory
  bookId: string
  pages: Page[]
  pdfUrl?: string
  chapterCount: number
}) {
  const [pdfPage, setPdfPage] = useState(pages[0]?.number ?? 1)
  const [marks, setMarks] = useStoredMarks(bookId)

  // Marks in reading order, without any left pointing past a page's last paragraph.
  const ordered = useMemo(() => {
    const list: Mark[] = []
    for (const page of pages) {
      page.paragraphs.forEach((_, i) => {
        const mark = marks[markKey(page.number, i)]
        if (mark) list.push({ page: page.number, paragraph: i, ...mark })
      })
    }
    return list
  }, [pages, marks])

  // "Chapter 2", "Section 2.3", numbered as the converted chapters will be.
  const labels = useMemo(() => {
    const out = new Map<string, string>()
    let chapter = 0
    let section = 0
    for (const m of ordered) {
      if (m.role === "chapter") {
        chapter += 1
        section = 0
        out.set(markKey(m.page, m.paragraph), `Chapter ${chapter}`)
      } else {
        section += 1
        out.set(markKey(m.page, m.paragraph), chapter ? `Section ${chapter}.${section}` : "Section (no chapter)")
      }
    }
    return out
  }, [ordered])

  const setMark = (page: number, paragraph: number, role: MarkRole | undefined, title?: string) =>
    setMarks((m) => {
      const rest = Object.fromEntries(Object.entries(m).filter(([k]) => k !== markKey(page, paragraph)))
      return role ? { ...rest, [markKey(page, paragraph)]: title ? { role, title } : { role } } : rest
    })

  // A page saved with paragraphs added or removed has moved its paragraphs, so its marks no longer fit.
  const clearPageMarks = (page: number) =>
    setMarks((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !k.startsWith(`${page}:`))))

  const list = (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {pages.length} {pages.length === 1 ? "page" : "pages"} read from the PDF
      </h2>
      <ConvertBar
        category={category}
        bookId={bookId}
        marks={ordered}
        chapterCount={chapterCount}
        onClear={() => setMarks(() => ({}))}
      />
      {pages.map((page) => (
        <PageEditor
          key={page.number}
          category={category}
          bookId={bookId}
          page={page}
          pdfUrl={pdfUrl}
          shownInPdf={!!pdfUrl && page.number === pdfPage}
          onShowInPdf={() => setPdfPage(page.number)}
          markOf={(i) => {
            const mark = marks[markKey(page.number, i)]
            return mark && { ...mark, label: labels.get(markKey(page.number, i)) ?? "" }
          }}
          onMark={(i, role, title) => setMark(page.number, i, role, title)}
          onParagraphCountChanged={() => clearPageMarks(page.number)}
        />
      ))}
    </section>
  )

  if (!pdfUrl) return list

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <aside className="hidden lg:block">
        <div className="sticky top-4 flex h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-md border bg-card">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
            <span className="text-sm font-medium tabular-nums">Original PDF · page {pdfPage}</span>
            <a
              href={`${pdfUrl}#page=${pdfPage}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <ExternalLink />
              Open
            </a>
          </div>
          {/* Remounted on each page change: the browser's PDF viewer ignores a changed #page on the same frame. */}
          <iframe key={pdfPage} src={`${pdfUrl}#page=${pdfPage}`} title={`PDF page ${pdfPage}`} className="min-h-0 w-full flex-1" />
        </div>
      </aside>
      {list}
    </div>
  )
}

// Sticky above the pages: how many titles are marked, and the button that turns the pages into chapters.
function ConvertBar({
  category,
  bookId,
  marks,
  chapterCount,
  onClear,
}: {
  category: BookCategory
  bookId: string
  marks: Mark[]
  chapterCount: number
  onClear: () => void
}) {
  const [result, setResult] = useState<{ ok: boolean; text: string }>()
  const [pending, startTransition] = useTransition()
  const chapters = marks.filter((m) => m.role === "chapter").length
  const sections = marks.length - chapters

  const convert = () =>
    startTransition(async () => {
      const r = await convertPages(category, bookId, marks)
      setResult(
        r.ok
          ? { ok: true, text: `Made ${r.chapterCount} ${r.chapterCount === 1 ? "chapter" : "chapters"}.` }
          : { ok: false, text: r.error ?? "Convert failed" },
      )
    })

  return (
    <div className="sticky top-0 z-10 flex flex-col gap-2 rounded-md border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm tabular-nums">
          {chapters} {chapters === 1 ? "chapter" : "chapters"}, {sections} {sections === 1 ? "section" : "sections"} marked
        </span>
        <div className="ms-auto flex items-center gap-2">
          {marks.length > 0 && (
            <Button variant="ghost" size="sm" disabled={pending} onClick={onClear}>
              Clear marks
            </Button>
          )}
          <Button size="sm" disabled={pending || chapters === 0} onClick={convert}>
            {pending ? "Converting…" : "Convert to chapters"}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {chapters === 0
          ? "Mark each chapter title and section title with the buttons beside a paragraph. To use only part of a paragraph as the title, select that text first. Text before the first chapter is left out."
          : chapterCount > 0
            ? `Converting replaces the book's ${chapterCount} existing ${chapterCount === 1 ? "chapter" : "chapters"} and their translations.`
            : "Every paragraph that isn't marked becomes text of the section above it."}
      </p>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={`text-sm ${result.ok ? "text-muted-foreground" : "text-destructive"}`}>
          {result.text}
        </p>
      )}
    </div>
  )
}

function PageEditor({
  category,
  bookId,
  page,
  pdfUrl,
  shownInPdf,
  onShowInPdf,
  markOf,
  onMark,
  onParagraphCountChanged,
}: {
  category: BookCategory
  bookId: string
  page: Page
  pdfUrl?: string
  shownInPdf: boolean
  onShowInPdf: () => void
  markOf: (paragraph: number) => ParagraphMark | undefined
  onMark: (paragraph: number, role: MarkRole | undefined, title?: string) => void
  onParagraphCountChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [paragraphs, setParagraphs] = useState(page.paragraphs)
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  const setParagraph = (i: number, patch: Partial<PageParagraph>) =>
    setParagraphs((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)))

  const edit = () => {
    setParagraphs(page.paragraphs)
    setError(undefined)
    setEditing(true)
  }

  const save = () =>
    startTransition(async () => {
      const result = await updatePage(category, bookId, page.number, paragraphs)
      if (!result.ok) {
        setError(result.error)
        return
      }
      // Empty paragraphs are dropped on save, so count what the server keeps.
      if (paragraphs.filter((p) => p.text.trim()).length !== page.paragraphs.length) onParagraphCountChanged()
      setEditing(false)
    })

  return (
    <article id={`page-${page.number}`} className={`rounded-md border bg-card ${shownInPdf ? "ring-2 ring-primary/40" : ""}`}>
      <header className="flex items-center justify-between gap-3 border-b px-4 py-2">
        <span className="text-sm font-medium tabular-nums">Page {page.number}</span>
        <div className="flex items-center gap-2">
          {pdfUrl && (
            <>
              {/* Large screens turn the PDF beside the pages; small ones open it on its own. */}
              <Button variant="outline" size="sm" className="hidden lg:inline-flex" onClick={onShowInPdf}>
                <FileText />
                PDF
              </Button>
              <a
                href={`${pdfUrl}#page=${page.number}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm", className: "lg:hidden" })}
              >
                <ExternalLink />
                PDF
              </a>
            </>
          )}
          {!editing && (
            <Button variant="outline" size="sm" onClick={edit}>
              <Pencil />
              Edit
            </Button>
          )}
        </div>
      </header>

      {!editing ? (
        page.paragraphs.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted-foreground">No text was read on this page.</p>
        ) : (
          <div className="px-4 py-4">
            <PageText page={page} markOf={markOf} onMark={onMark} />
          </div>
        )
      ) : (
        <form
          className="flex flex-col gap-3 px-4 py-4"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <p className="text-sm text-muted-foreground">
            Each box is one paragraph, one line of the PDF per line. Its alignment, size and colour come from the PDF.
          </p>
          {paragraphs.map((p, i) => (
            <div key={i} className="flex items-start gap-2">
              <textarea
                dir={isArabic(p.text) ? "rtl" : "ltr"}
                value={p.text}
                aria-label={`Paragraph ${i + 1}`}
                onChange={(e) => setParagraph(i, { text: e.target.value })}
                className={`${textareaClass} ${isArabic(p.text) ? "font-arabic" : ""}`}
                style={paragraphStyle(p)}
              />
              <select
                value={p.align}
                aria-label={`Paragraph ${i + 1} alignment`}
                onChange={(e) => setParagraph(i, { align: e.target.value as Align })}
                className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
              >
                {alignOptions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove paragraph"
                onClick={() => setParagraphs((ps) => ps.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => setParagraphs((ps) => [...ps, { text: "", align: "right", size: 1, indent: 0, color: null }])}
          >
            <Plus />
            Add paragraph
          </Button>
          <div className="flex flex-wrap items-center gap-3 border-t pt-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save page"}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setEditing(false)}>
              Cancel
            </Button>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        </form>
      )}
    </article>
  )
}

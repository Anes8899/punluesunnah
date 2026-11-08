"use client"

import { useState, useTransition, type ReactNode } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { updateSection, type SectionInput } from "@/lib/actions"
import type { BookCategory, Section } from "@/lib/api"

const textareaClass =
  "field-sizing-content min-h-20 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-lg leading-loose outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"

// Props for a Khmer field: left-to-right, tagged so the browser picks a Khmer font.
const khmer = { dir: "ltr", lang: "km" } as const

// Shows the section (children) with an Edit button; editing swaps it for a form.
export function SectionEditor({
  category,
  bookId,
  chapterId,
  section,
  children,
}: {
  category: BookCategory
  bookId: string
  chapterId: number
  section: Section
  children: ReactNode
}) {
  const [editing, setEditing] = useState(false)

  if (!editing) {
    return (
      <div className="relative">
        <Button variant="outline" size="sm" className="absolute top-3 left-3 z-10" onClick={() => setEditing(true)}>
          <Pencil />
          Edit
        </Button>
        {children}
      </div>
    )
  }

  return (
    <SectionForm
      key={section.id}
      initial={section}
      onCancel={() => setEditing(false)}
      onSave={async (input) => {
        const result = await updateSection(category, bookId, chapterId, section.id, input)
        if (result.ok) setEditing(false)
        return result.error
      }}
    />
  )
}

type Definition = Section["definitions"][number]
type Paragraph = { text: string; km: string }

function SectionForm({
  initial,
  onCancel,
  onSave,
}: {
  initial: Section
  onCancel: () => void
  onSave: (input: SectionInput) => Promise<string | undefined>
}) {
  const [title, setTitle] = useState(initial.title)
  const [titleKm, setTitleKm] = useState(initial.titleKm)
  const [definitions, setDefinitions] = useState(initial.definitions)
  // Each paragraph is edited next to its translation so the two stay paired.
  const [paragraphs, setParagraphs] = useState<Paragraph[]>(
    initial.paragraphs.map((text, i) => ({ text, km: initial.paragraphsKm[i] ?? "" })),
  )
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  const setDefinition = (i: number, patch: Partial<Definition>) =>
    setDefinitions((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const setParagraph = (i: number, patch: Partial<Paragraph>) =>
    setParagraphs((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)))

  const save = () =>
    startTransition(async () => {
      const kept = paragraphs.filter((p) => p.text.trim())
      setError(
        await onSave({
          title: title.trim(),
          titleKm: titleKm.trim(),
          definitions: definitions.filter((d) => d.term.trim() && d.text.trim()),
          paragraphs: kept.map((p) => p.text),
          paragraphsKm: kept.map((p) => p.km),
        }),
      )
    })

  return (
    <form
      className="flex flex-col gap-6 rounded-xl border bg-card p-5 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      {/* Arabic on the right, Khmer on the left (the page is right-to-left). */}
      <div className="grid grid-cols-2 gap-3 text-sm font-medium text-muted-foreground">
        <span>العربية / Arabic</span>
        <span {...khmer}>ខ្មែរ / Khmer</span>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">العنوان / Title</legend>
        <div className="grid grid-cols-2 gap-3">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 text-xl md:text-xl" />
          <Input
            {...khmer}
            value={titleKm}
            placeholder="ចំណងជើង / Title"
            onChange={(e) => setTitleKm(e.target.value)}
            className="h-11 text-lg md:text-lg"
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm text-muted-foreground">التعريفات / Definitions</legend>
        {definitions.map((d, i) => (
          <div key={i} className="flex items-start gap-2 rounded-lg border p-3">
            <div className="grid flex-1 grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Input
                  value={d.term}
                  placeholder="المصطلح / Term"
                  onChange={(e) => setDefinition(i, { term: e.target.value })}
                  className="h-11 text-lg font-bold md:text-lg"
                />
                <textarea
                  value={d.text}
                  placeholder="التعريف / Definition"
                  onChange={(e) => setDefinition(i, { text: e.target.value })}
                  className={textareaClass}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Input
                  {...khmer}
                  value={d.termKm}
                  placeholder="ពាក្យ / Term"
                  onChange={(e) => setDefinition(i, { termKm: e.target.value })}
                  className="h-11 text-lg font-bold md:text-lg"
                />
                <textarea
                  {...khmer}
                  value={d.textKm}
                  placeholder="និយមន័យ / Definition"
                  onChange={(e) => setDefinition(i, { textKm: e.target.value })}
                  className={textareaClass}
                />
              </div>
            </div>
            <RemoveButton
              label="Remove definition"
              onClick={() => setDefinitions((ds) => ds.filter((_, j) => j !== i))}
            />
          </div>
        ))}
        <AddButton
          label="Add definition"
          onClick={() => setDefinitions((ds) => [...ds, { term: "", text: "", termKm: "", textKm: "" }])}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm text-muted-foreground">النص / Text</legend>
        {paragraphs.map((p, i) => (
          <div key={i} className="flex items-start gap-2">
            <div className="grid flex-1 grid-cols-2 gap-3">
              <textarea
                value={p.text}
                placeholder="الفقرة / Paragraph"
                onChange={(e) => setParagraph(i, { text: e.target.value })}
                className={textareaClass}
              />
              <textarea
                {...khmer}
                value={p.km}
                placeholder="ការបកប្រែ / Translation"
                onChange={(e) => setParagraph(i, { km: e.target.value })}
                className={textareaClass}
              />
            </div>
            <RemoveButton
              label="Remove paragraph"
              onClick={() => setParagraphs((ps) => ps.filter((_, j) => j !== i))}
            />
          </div>
        ))}
        <AddButton label="Add paragraph" onClick={() => setParagraphs((ps) => [...ps, { text: "", km: "" }])} />
      </fieldset>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending || !title.trim()}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onClick}>
      <Plus />
      {label}
    </Button>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick}>
      <Trash2 />
    </Button>
  )
}

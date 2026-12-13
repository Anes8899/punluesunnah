import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { SectionEditor } from "@/components/section-editor"
import { getBook, type Chapter, type Section } from "@/lib/api"

type Located = { chapter: Chapter; section: Section }

export default async function AqidahSectionPage(props: PageProps<"/aqidah/[bookId]/[chapterId]/[sectionId]">) {
  const { bookId, chapterId, sectionId } = await props.params
  const book = await getBook("aqidah", bookId)
  if (!book) notFound()

  // Titled sections in reading order, for previous/next navigation.
  const all: Located[] = book.chapters.flatMap((chapter) =>
    chapter.sections.filter((s) => s.title).map((section) => ({ chapter, section })),
  )
  const index = all.findIndex(
    (l) => String(l.chapter.id) === chapterId && l.section.id === decodeURIComponent(sectionId),
  )
  if (index === -1) notFound()
  const { chapter, section } = all[index]

  const bookPath = `/aqidah/${encodeURIComponent(bookId)}`
  const hrefOf = (l: Located) => `${bookPath}/${l.chapter.id}/${encodeURIComponent(l.section.id)}`
  const prev = all[index - 1]
  const next = all[index + 1]

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-5 py-6 md:px-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Link href={bookPath} className="inline-flex min-w-0 items-center gap-1 text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4 shrink-0" />
          <span dir="auto" className="truncate font-arabic">
            {book.title}
          </span>
        </Link>
        <span dir="auto" className="min-w-0 truncate font-arabic text-muted-foreground">
          {chapter.title}
        </span>
        {/* Previous/next follow reading order; arrows point the way the book's pages turn. */}
        <nav aria-label="Sections" className="ms-auto flex items-center gap-1">
          <PagerButton href={prev && hrefOf(prev)} label="Previous section" icon={<ChevronLeft className="size-4" />} />
          <span className="px-1 text-muted-foreground tabular-nums">
            {index + 1} / {all.length}
          </span>
          <PagerButton href={next && hrefOf(next)} label="Next section" icon={<ChevronRight className="size-4" />} />
        </nav>
      </div>

      <SectionEditor category="aqidah" bookId={bookId} chapterId={chapter.id} section={section}>
        <SectionContent section={section} />
      </SectionEditor>
    </main>
  )
}

// The section as it reads: centred title, then the Arabic text with each Khmer translation beneath it.
function SectionContent({ section }: { section: Section }) {
  return (
    <article dir="rtl" className="flex flex-col gap-4 rounded-xl border bg-card p-5 font-arabic shadow-sm">
      {/* Side padding keeps a long title clear of the Edit button. */}
      <h1 className="px-20 text-center text-3xl leading-relaxed font-bold text-amber-700 dark:text-amber-500">
        {section.title}
      </h1>
      {section.titleKm && (
        <p dir="ltr" lang="km" className="-mt-3 text-center font-khmer text-lg text-muted-foreground">
          {section.titleKm}
        </p>
      )}

      <div className="flex flex-col gap-3 text-justify text-xl leading-loose">
        {section.definitions.map((d, i) => (
          <div key={`d${i}`} className="flex flex-col gap-1">
            <p>
              <strong className="font-bold">{d.term}: </strong>
              {d.text}
            </p>
            {(d.termKm || d.textKm) && (
              <p dir="ltr" lang="km" className="font-khmer text-lg leading-loose text-muted-foreground">
                {d.termKm && <strong className="font-bold">{d.termKm}: </strong>}
                {d.textKm}
              </p>
            )}
          </div>
        ))}
        {section.paragraphs.map((p, i) => (
          <div key={`p${i}`} className="flex flex-col gap-1">
            <p>{p}</p>
            {section.paragraphsKm[i] && (
              <p dir="ltr" lang="km" className="font-khmer text-lg leading-loose text-muted-foreground">
                {section.paragraphsKm[i]}
              </p>
            )}
          </div>
        ))}
      </div>
    </article>
  )
}

function PagerButton({ href, label, icon }: { href?: string; label: string; icon: React.ReactNode }) {
  const base = "inline-flex size-8 items-center justify-center rounded-md border bg-card"
  if (!href)
    return (
      <span aria-disabled className={`${base} text-muted-foreground/40`} title={label}>
        {icon}
      </span>
    )
  return (
    <Link href={href} aria-label={label} title={label} className={`${base} hover:bg-muted`}>
      {icon}
    </Link>
  )
}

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
    <main dir="rtl" className="flex flex-col gap-4 p-5 font-arabic">
      <nav className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link href="/aqidah" className="hover:text-foreground">
          Aqidah
        </Link>
        <span>/</span>
        <Link href={bookPath} className="hover:text-foreground">
          {book.title}
        </Link>
        <span>/</span>
        <span>{chapter.title}</span>
        <span>/</span>
        <span className="text-foreground/60">{section.title}</span>
      </nav>

      <SectionEditor category="aqidah" bookId={bookId} chapterId={chapter.id} section={section}>
        <article className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm">
          {/* Side padding keeps a long title clear of the Edit button. */}
          <h1 className="px-20 text-center text-3xl leading-relaxed font-bold text-amber-700 dark:text-amber-500">
            {section.title}
          </h1>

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
              <p key={i}>{p}</p>
            ))}
          </div>
        </article>
      </SectionEditor>

      <div className="flex items-stretch justify-between gap-4">
        {prev ? <PagerLink href={hrefOf(prev)} label="السابق" item={prev} dir="prev" /> : <span />}
        {next ? <PagerLink href={hrefOf(next)} label="التالي" item={next} dir="next" /> : <span />}
      </div>
    </main>
  )
}

function PagerLink({ href, label, item, dir }: { href: string; label: string; item: Located; dir: "prev" | "next" }) {
  const Icon = dir === "prev" ? ChevronRight : ChevronLeft
  return (
    <Link
      href={href}
      className={`flex max-w-[48%] items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:bg-muted/50 ${
        dir === "next" ? "flex-row-reverse text-left" : ""
      }`}
    >
      <Icon className="size-5 shrink-0 text-muted-foreground" />
      <span className="flex flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="line-clamp-1 font-semibold text-amber-700 dark:text-amber-500">{item.section.title}</span>
      </span>
    </Link>
  )
}

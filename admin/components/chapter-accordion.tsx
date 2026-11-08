import Link from "next/link"
import { ChevronLeft } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import type { Chapter, Section } from "@/lib/api"

// A book's chapters; several can be open at once. basePath is the book's URL, e.g. /aqidah/<bookId>.
export function ChapterAccordion({ chapters, basePath }: { chapters: Chapter[]; basePath: string }) {
  return (
    <Accordion multiple className="rounded-xl border bg-card">
      {chapters.map((chapter) => (
        <ChapterItem key={chapter.id} chapter={chapter} basePath={basePath} />
      ))}
    </Accordion>
  )
}

function ChapterItem({ chapter, basePath }: { chapter: Chapter; basePath: string }) {
  const intro = chapter.sections.filter((s) => !s.title)
  const titled = chapter.sections.filter((s) => s.title)
  return (
    <AccordionItem value={chapter.id}>
      <AccordionTrigger className="items-center gap-3 px-4 py-4 text-right font-arabic text-xl">
        <span className="flex-1">
          <span className="mr-2 text-sm text-muted-foreground tabular-nums">{chapter.id}</span>
          {chapter.title}
        </span>
      </AccordionTrigger>

      {/* Spacing lives on an inner div: the panel's own div animates its height. */}
      <AccordionContent className="pb-0 [&_p:not(:last-child)]:mb-0">
        <div className="flex flex-col gap-6 border-t p-4 text-right font-arabic">
          {chapter.sections.length === 0 && (
            <p className="text-sm text-muted-foreground">No content in this chapter.</p>
          )}
          {/* Untitled sections (text before the first heading) have nothing to collapse under, so stay open. */}
          {intro.map((section) => (
            <SectionBody key={section.id} section={section} />
          ))}
          {titled.length > 0 && (
            <nav className="flex flex-col divide-y rounded-lg border">
              {titled.map((section) => (
                <SectionLink
                  key={section.id}
                  section={section}
                  href={`${basePath}/${chapter.id}/${encodeURIComponent(section.id)}`}
                />
              ))}
            </nav>
          )}
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}

// Each titled section opens on its own page.
function SectionLink({ href, section }: { href: string; section: Section }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-4 py-3 text-right text-xl font-semibold no-underline! hover:bg-muted/50"
    >
      <ChevronLeft className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex-1">
        <span className="mr-2 text-sm font-normal text-muted-foreground tabular-nums">{section.id}</span>
        {section.title}
      </span>
    </Link>
  )
}

function SectionBody({ section }: { section: Section }) {
  return (
    <section className="flex flex-col gap-2">
      {section.definitions.length > 0 && <DefinitionList definitions={section.definitions} />}
      {section.paragraphs.map((p, i) => (
        <p key={i} dir="auto" className="text-lg leading-loose">
          {p}
        </p>
      ))}
    </section>
  )
}

function DefinitionList({ definitions }: { definitions: Section["definitions"] }) {
  return (
    <dl className="flex flex-col gap-2 rounded-lg bg-muted/50 p-4 text-lg leading-loose">
      {definitions.map((d, i) => (
        <div key={i} dir="auto">
          <dt className="inline font-medium">{d.term}: </dt>
          <dd className="inline">{d.text}</dd>
        </div>
      ))}
    </dl>
  )
}

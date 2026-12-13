import Link from "next/link"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Progress } from "@/components/page-header"
import type { Chapter, Section } from "@/lib/api"
import { sectionStatus } from "@/lib/translation"

// A book's chapters; several can be open at once. basePath is the book's URL, e.g. /aqidah/<bookId>.
export function ChapterAccordion({ chapters, basePath }: { chapters: Chapter[]; basePath: string }) {
  return (
    <Accordion multiple className="rounded-md border bg-card">
      {chapters.map((chapter, i) => (
        <ChapterItem key={chapter.id} number={i + 1} chapter={chapter} basePath={basePath} />
      ))}
    </Accordion>
  )
}

function ChapterItem({ number, chapter, basePath }: { number: number; chapter: Chapter; basePath: string }) {
  // Untitled sections are hidden; only titled sections are listed.
  const titled = chapter.sections.filter((s) => s.title)
  const done = titled.filter((s) => sectionStatus(s) === "done").length
  return (
    <AccordionItem value={chapter.id}>
      <AccordionTrigger className="items-center gap-4 rounded-none px-4 py-3 hover:bg-muted/30 hover:no-underline">
        <span className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">{number}</span>
        <span className="hidden shrink-0 text-xs font-normal sm:inline">
          <Progress done={done} total={titled.length} />
        </span>
        <span dir="auto" className="min-w-0 flex-1 text-start font-arabic text-lg leading-relaxed font-semibold">
          {chapter.title}
        </span>
      </AccordionTrigger>

      {/* Spacing lives on an inner div: the panel's own div animates its height. */}
      <AccordionContent className="pb-0 [&_a]:no-underline [&_p:not(:last-child)]:mb-0">
        {titled.length === 0 ? (
          <p className="border-t px-4 py-3 text-sm text-muted-foreground">This chapter has no titled sections.</p>
        ) : (
          <ul className="divide-y border-t bg-muted/20">
            {titled.map((section) => (
              <li key={section.id}>
                <SectionLink section={section} href={`${basePath}/${chapter.id}/${encodeURIComponent(section.id)}`} />
              </li>
            ))}
          </ul>
        )}
      </AccordionContent>
    </AccordionItem>
  )
}

const statusLabel = { done: "Translated", partial: "Partly done", missing: "Not started" } as const

// Each titled section opens on its own page.
function SectionLink({ href, section }: { href: string; section: Section }) {
  const status = sectionStatus(section)
  return (
    <Link href={href} className="flex items-center gap-4 py-2.5 pr-4 pl-13 hover:bg-muted/40">
      <span
        className={`w-20 shrink-0 text-xs ${
          status === "done" ? "text-primary" : status === "missing" ? "text-warn" : "text-muted-foreground"
        }`}
      >
        {statusLabel[status]}
      </span>
      <span lang="km" className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground md:block">
        {section.titleKm}
      </span>
      <span dir="auto" className="min-w-0 flex-1 truncate font-arabic text-base">
        {section.title}
      </span>
    </Link>
  )
}

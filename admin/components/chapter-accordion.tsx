import Link from "next/link"
import { ChevronLeft, FileText, Folder, FolderOpenDot } from "lucide-react"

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
  // Untitled sections are hidden; only titled sections are listed.
  const titled = chapter.sections.filter((s) => s.title)
  return (
    <AccordionItem value={chapter.id}>
      <AccordionTrigger className="items-center gap-3 px-4 py-4 text-right font-arabic text-xl">
        <span className="flex-1">{chapter.title}</span>
        {/* Sits between the title and the accordion's arrow. Closed: folder; open: folder-open-dot. */}
        <Folder className="size-5 shrink-0 text-muted-foreground group-aria-expanded/accordion-trigger:hidden" />
        <FolderOpenDot className="hidden size-5 shrink-0 text-primary group-aria-expanded/accordion-trigger:inline" />
      </AccordionTrigger>

      {/* Spacing lives on an inner div: the panel's own div animates its height. */}
      <AccordionContent className="pb-0 [&_p:not(:last-child)]:mb-0">
        <div className="flex flex-col gap-6 border-t p-4 text-right font-arabic">
          {titled.length === 0 && (
            <p className="text-sm text-muted-foreground">No content in this chapter.</p>
          )}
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
      <span className="flex flex-1 flex-col gap-1">
        <span>{section.title}</span>
        {section.titleKm && (
          <span dir="ltr" lang="km" className="text-right font-khmer text-base font-normal text-muted-foreground">
            {section.titleKm}
          </span>
        )}
      </span>
      {/* Right of the title, mirroring the chapter row's folder + arrow. */}
      <FileText className="size-5 shrink-0 text-muted-foreground" />
      {/* <ChevronLeft className="size-4 shrink-0 text-muted-foreground" /> */}
    </Link>
  )
}

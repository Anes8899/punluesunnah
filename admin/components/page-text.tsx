"use client"

import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react"

import type { MarkRole, Page, PageParagraph } from "@/lib/api"

const arabicLetters = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g

// True when most letters are Arabic: the paragraph is right to left, in the Arabic font.
export const isArabic = (text: string) => {
  const arabic = text.match(arabicLetters)?.length ?? 0
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  return arabic > 0 && arabic / letters > 0.5
}

// Font size from the height OCR measured for a line: a line's ink, with Arabic vowel marks or Khmer subscripts,
// stands about 1.6 times as tall as the font size.
const fontPerLineHeight = 0.62

// The page's text sized to the width it is shown at (in cqi, a share of the container's width), so its lines break
// about where the PDF's do. Pages read before textSize was kept use a fixed size.
export const pageTextStyle = (page: Page): CSSProperties | undefined =>
  page.textSize ? { fontSize: `${(page.textSize * fontPerLineHeight * 100).toFixed(3)}cqi` } : undefined

// How a paragraph sits on the page, as OCR measured it.
export const paragraphStyle = (p: PageParagraph): CSSProperties => ({
  textAlign: p.align,
  fontSize: p.size === 1 ? undefined : `${p.size}em`,
  color: p.color ?? undefined,
})

// Our fonts are narrower or wider than the PDF's, so a printed line rarely fills the column exactly, and justify
// would push the difference into the few spaces of the line. This scales a justified paragraph's text so its
// longest line just fills the column; the other lines then need only a little extra space, as in the PDF.
// Measured again when the fonts load or the width changes.
const useFitLines = (ref: RefObject<HTMLParagraphElement | null>, enabled: boolean, indent: number) => {
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const p = ref.current
    if (!enabled || !p) return
    const fit = () => {
      const lines = [...p.querySelectorAll<HTMLElement>("[data-line]")].slice(0, -1)
      if (!lines.length || !p.clientWidth) return
      // A line's own width: shrink-wrapped and unbroken while measured. A % indent means nothing on a shrink-wrapped
      // line, so it is measured without and the first line's indent (a share of the column) is added.
      const widths = lines.map((line, i) => {
        const { display, whiteSpace, textIndent } = line.style
        Object.assign(line.style, { display: "inline-block", whiteSpace: "nowrap", textIndent: "0" })
        const width = line.getBoundingClientRect().width
        Object.assign(line.style, { display, whiteSpace, textIndent })
        return width + (i === 0 ? indent * p.clientWidth : 0)
      })
      const ratio = p.clientWidth / Math.max(...widths)
      if (Math.abs(ratio - 1) > 0.01) setScale((s) => Math.min(1.5, Math.max(0.6, s * ratio)))
    }
    fit()
    document.fonts?.ready.then(fit)
    const observer = new ResizeObserver(fit)
    observer.observe(p)
    return () => observer.disconnect()
  }, [ref, enabled, indent])
  return enabled ? scale : 1
}

// The parts of each line that fall in `title`, as [start, end) offsets, with the lines read as joined by spaces;
// null for a line without any. Nothing is found when the title isn't in the text.
const titleRanges = (lines: string[], title?: string): ([number, number] | null)[] => {
  const at = title ? lines.join(" ").indexOf(title) : -1
  let offset = 0
  return lines.map((line) => {
    const start = offset
    offset += line.length + 1
    if (at < 0) return null
    const from = Math.max(at, start) - start
    const to = Math.min(at + title!.length, start + line.length) - start
    return from < to ? [from, to] : null
  })
}

// One paragraph, line by line as printed. In a justified paragraph every line but the last runs edge to edge, as
// in the PDF. `title`, when found in the text, is highlighted.
export function ParagraphText({ paragraph, title }: { paragraph: PageParagraph; title?: string }) {
  const lines = paragraph.text.split("\n")
  const ranges = titleRanges(lines, title)
  const arabic = isArabic(paragraph.text)
  const ref = useRef<HTMLParagraphElement>(null)
  const scale = useFitLines(ref, paragraph.align === "justify" && lines.length > 1, paragraph.indent)
  return (
    <p
      ref={ref}
      dir={arabic ? "rtl" : "ltr"}
      lang={arabic ? "ar" : "km"}
      className={arabic ? "font-arabic" : undefined}
      style={{ ...paragraphStyle(paragraph), fontSize: `${paragraph.size * scale}em`, lineHeight: 1.9 }}
    >
      {lines.map((line, i) => (
        <span
          key={i}
          data-line
          className="block"
          style={{
            textIndent: i === 0 && paragraph.indent ? `${paragraph.indent * 100}%` : undefined,
            textAlignLast: paragraph.align === "justify" && i < lines.length - 1 ? "justify" : undefined,
          }}
        >
          {ranges[i] ? (
            <>
              {line.slice(0, ranges[i][0])}
              <mark className="rounded-sm bg-primary/20 text-inherit">{line.slice(ranges[i][0], ranges[i][1])}</mark>
              {line.slice(ranges[i][1])}
            </>
          ) : (
            line
          )}
        </span>
      ))}
    </p>
  )
}

// How a paragraph is marked for converting pages into chapters, with the label shown beside it ("Chapter 2").
// `title` is the part of the paragraph selected as the heading; without it the whole paragraph is the heading.
export type ParagraphMark = { role: MarkRole; label: string; title?: string }

// A page laid out as in the PDF. With onMark each paragraph gets Chapter and Section buttons, shown on hover and
// always on a marked paragraph; the text column keeps one width, so lines still break as in the PDF.
export function PageText({
  page,
  markOf,
  onMark,
}: {
  page: Page
  markOf?: (paragraph: number) => ParagraphMark | undefined
  onMark?: (paragraph: number, role: MarkRole | undefined, title?: string) => void
}) {
  if (!onMark) {
    return (
      <div className="@container">
        <div className="flex flex-col gap-[0.6em] text-lg" style={pageTextStyle(page)}>
          {page.paragraphs.map((p, i) => (
            <ParagraphText key={i} paragraph={p} />
          ))}
        </div>
      </div>
    )
  }

  const last = page.paragraphs.length - 1
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-lg">
      {page.paragraphs.map((p, i) => (
        <MarkableParagraph
          key={i}
          page={page}
          paragraph={p}
          spaced={i < last}
          mark={markOf?.(i)}
          onMark={(role, title) => onMark(i, role, title)}
        />
      ))}
    </div>
  )
}

// The text selected inside `el`, on one line; "" when nothing there is selected.
const selectedText = (el: HTMLElement | null) => {
  const selection = window.getSelection()
  if (!el || !selection || selection.isCollapsed) return ""
  const { anchorNode, focusNode } = selection
  if (!anchorNode || !focusNode || !el.contains(anchorNode) || !el.contains(focusNode)) return ""
  return selection.toString().replace(/\s+/g, " ").trim()
}

// One paragraph with its Chapter and Section buttons. Select part of the paragraph first to make only that part the
// title; the rest of the paragraph stays as text. With nothing selected the whole paragraph is the title.
function MarkableParagraph({
  page,
  paragraph,
  spaced,
  mark,
  onMark,
}: {
  page: Page
  paragraph: PageParagraph
  spaced: boolean
  mark?: ParagraphMark
  onMark: (role: MarkRole | undefined, title?: string) => void
}) {
  const textRef = useRef<HTMLDivElement>(null)

  const press = (role: MarkRole) => {
    const title = selectedText(textRef.current)
    // Pressing the marked role again unmarks the paragraph, unless a new title was selected to replace the old one.
    if (mark?.role === role && !title) onMark(undefined)
    else onMark(role, title || undefined)
    window.getSelection()?.removeAllRanges()
  }

  return (
    <div className="group col-span-2 grid grid-cols-subgrid items-start">
      <div ref={textRef} className={`@container rounded-sm ${mark ? "bg-primary/5 outline outline-primary/40" : ""}`}>
        <div className={spaced ? "pb-[0.6em]" : undefined} style={pageTextStyle(page)}>
          <ParagraphText paragraph={paragraph} title={mark?.title} />
        </div>
      </div>
      <div
        className={`flex w-28 flex-col items-stretch gap-1 pt-1 text-xs ${
          mark ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100"
        }`}
      >
        {(["chapter", "section"] as const).map((role) => {
          const on = mark?.role === role
          return (
            <button
              key={role}
              type="button"
              aria-pressed={on}
              // Keeps the text selection, which a click would otherwise clear before press reads it.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => press(role)}
              className={`rounded-md border px-2 py-0.5 text-start ${
                on ? "border-primary bg-primary text-primary-foreground" : "border-input text-muted-foreground hover:text-foreground"
              }`}
            >
              {on ? mark.label : roleLabels[role]}
            </button>
          )
        })}
        {mark && (
          <span className="text-[11px] leading-tight text-muted-foreground">
            {mark.title ? "Selected text is the title" : "Whole paragraph is the title. Select text to choose."}
          </span>
        )}
      </div>
    </div>
  )
}

const roleLabels: Record<MarkRole, string> = { chapter: "Chapter", section: "Section" }

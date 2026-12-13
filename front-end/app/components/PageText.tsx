"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import type { UploadedBookPage, UploadedBookParagraph } from "@/types";

const arabicLetters =
  /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g;

/** True when most letters are Arabic: right to left, in the Arabic font. */
const isArabic = (text: string) => {
  const arabic = text.match(arabicLetters)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return arabic > 0 && arabic / letters > 0.5;
};

/**
 * Font size from the height OCR measured for a line: a line's ink, with
 * Arabic vowel marks or Khmer subscripts, stands about 1.6 times as tall as
 * the font size.
 */
const fontPerLineHeight = 0.62;

/**
 * The page's text sized to the width it is shown at (cqi: a share of the
 * container's width), so its lines break about where the PDF's do.
 */
const pageTextStyle = (page: UploadedBookPage): CSSProperties | undefined =>
  page.textSize
    ? { fontSize: `${(page.textSize * fontPerLineHeight * 100).toFixed(3)}cqi` }
    : undefined;

/**
 * Our fonts are narrower or wider than the PDF's, so a printed line rarely
 * fills the column exactly, and justify would push the difference into the
 * few spaces of the line. This scales a justified paragraph's text so its
 * longest line just fills the column; the other lines then need only a little
 * extra space, as in the PDF. Measured again when the fonts load or the width
 * changes.
 */
const useFitLines = (
  ref: RefObject<HTMLParagraphElement | null>,
  enabled: boolean,
  indent: number,
) => {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const p = ref.current;
    if (!enabled || !p) return;
    const fit = () => {
      const lines = [
        ...p.querySelectorAll<HTMLElement>("[data-line]"),
      ].slice(0, -1);
      if (!lines.length || !p.clientWidth) return;
      // A line's own width: shrink-wrapped and unbroken while measured. A %
      // indent means nothing on a shrink-wrapped line, so it is measured
      // without and the first line's indent (a share of the column) is added.
      const widths = lines.map((line, i) => {
        const { display, whiteSpace, textIndent } = line.style;
        Object.assign(line.style, {
          display: "inline-block",
          whiteSpace: "nowrap",
          textIndent: "0",
        });
        const width = line.getBoundingClientRect().width;
        Object.assign(line.style, { display, whiteSpace, textIndent });
        return width + (i === 0 ? indent * p.clientWidth : 0);
      });
      const ratio = p.clientWidth / Math.max(...widths);
      if (Math.abs(ratio - 1) > 0.01)
        setScale((s) => Math.min(1.5, Math.max(0.6, s * ratio)));
    };
    fit();
    document.fonts?.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(p);
    return () => observer.disconnect();
  }, [ref, enabled, indent]);
  return enabled ? scale : 1;
};

/**
 * One paragraph, line by line as printed. In a justified paragraph every line
 * but the last runs edge to edge, as in the PDF.
 */
function ParagraphText({ paragraph }: { paragraph: UploadedBookParagraph }) {
  const lines = paragraph.text.split("\n");
  const arabic = isArabic(paragraph.text);
  const ref = useRef<HTMLParagraphElement>(null);
  const scale = useFitLines(
    ref,
    paragraph.align === "justify" && lines.length > 1,
    paragraph.indent,
  );
  return (
    <p
      ref={ref}
      dir={arabic ? "rtl" : "ltr"}
      lang={arabic ? "ar" : "km"}
      className={arabic ? "font-arabic" : undefined}
      style={{
        textAlign: paragraph.align,
        fontSize: `${paragraph.size * scale}em`,
        color: paragraph.color ?? undefined,
        lineHeight: 1.9,
      }}
    >
      {lines.map((line, i) => (
        <span
          key={i}
          data-line
          className="block"
          style={{
            textIndent:
              i === 0 && paragraph.indent
                ? `${paragraph.indent * 100}%`
                : undefined,
            textAlignLast:
              paragraph.align === "justify" && i < lines.length - 1
                ? "justify"
                : undefined,
          }}
        >
          {line}
        </span>
      ))}
    </p>
  );
}

/** A page read from a PDF, laid out as in the PDF. */
export default function PageText({ page }: { page: UploadedBookPage }) {
  return (
    <div className="@container">
      <div
        className="flex flex-col gap-[0.6em] text-lg text-ink"
        style={pageTextStyle(page)}
      >
        {page.paragraphs.map((p, i) => (
          <ParagraphText key={i} paragraph={p} />
        ))}
      </div>
    </div>
  );
}

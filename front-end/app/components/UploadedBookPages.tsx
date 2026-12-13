"use client";

import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import type { UploadedBookPage } from "@/types";
import { Badge } from "@/app/ui/badge";
import { Button } from "@/app/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/app/ui/card";
import { khmerNumber } from "@/lib/khmerNumber";
import PageText from "@/app/components/PageText";

/**
 * The pages read from a book's PDF, each as OCR read it. With `pdfUrl`, the
 * original PDF stays beside them (on large screens) so the text can be
 * compared with it; a page's "PDF" button turns the PDF to that page.
 */
export default function UploadedBookPages({
  pages,
  pdfUrl,
}: {
  pages: UploadedBookPage[];
  pdfUrl?: string;
}) {
  const [pdfPage, setPdfPage] = useState(pages[0]?.number ?? 1);

  const list = (
    <div className="flex min-w-0 flex-col gap-6">
      {pages.length > 1 && (
        <nav aria-label="ទំព័រ" className="flex flex-wrap justify-center gap-1.5">
          {pages.map((page) => (
            <Badge key={page.number} variant="outline" asChild>
              <a href={`#page-${page.number}`} onClick={() => setPdfPage(page.number)}>
                {khmerNumber(page.number)}
              </a>
            </Badge>
          ))}
        </nav>
      )}

      {pages.map((page) => (
        <Card
          key={page.number}
          id={`page-${page.number}`}
          className={`scroll-mt-20 ${pdfUrl && page.number === pdfPage ? "ring-2 ring-amber-ink/40" : ""}`}
        >
          <CardHeader className="border-b">
            <CardTitle className="text-sm font-normal text-ink-muted">
              ទំព័រ {khmerNumber(page.number)}
            </CardTitle>
            {pdfUrl && (
              <CardAction>
                {/* Large screens turn the PDF beside the text; small ones open it on its own. */}
                <Button
                  variant="outline"
                  size="xs"
                  className="hidden lg:inline-flex"
                  onClick={() => setPdfPage(page.number)}
                >
                  <FileText />
                  PDF
                </Button>
                <Button variant="outline" size="xs" className="lg:hidden" asChild>
                  <a href={`${pdfUrl}#page=${page.number}`} target="_blank" rel="noopener noreferrer">
                    <ExternalLink />
                    PDF
                  </a>
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {page.paragraphs.length === 0 ? (
              <p className="text-sm text-ink-muted">ទំព័រទទេ</p>
            ) : (
              <PageText page={page} />
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );

  if (!pdfUrl) return list;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <aside className="hidden lg:block">
        <Card className="sticky top-20 h-[calc(100vh-6rem)] gap-0 py-0">
          <CardHeader className="border-b py-3">
            <CardTitle className="text-sm font-normal text-ink-muted">
              PDF ដើម · ទំព័រ {khmerNumber(pdfPage)}
            </CardTitle>
            <CardAction>
              <Button variant="ghost" size="xs" asChild>
                <a href={`${pdfUrl}#page=${pdfPage}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink />
                  បើក
                </a>
              </Button>
            </CardAction>
          </CardHeader>
          {/* Remounted on each page change: the browser's PDF viewer ignores a changed #page on the same frame. */}
          <iframe
            key={pdfPage}
            src={`${pdfUrl}#page=${pdfPage}`}
            title={`PDF ទំព័រ ${pdfPage}`}
            className="min-h-0 w-full flex-1"
          />
        </Card>
      </aside>
      {list}
    </div>
  );
}

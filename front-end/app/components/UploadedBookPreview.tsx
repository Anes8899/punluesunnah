import Link from "next/link";
import type { UploadedBook } from "@/types";
import UploadedBookPages from "@/app/components/UploadedBookPages";
import { Badge } from "@/app/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/app/ui/breadcrumb";
import { khmerNumber } from "@/lib/khmerNumber";

/**
 * A book uploaded through the admin, shown page by page exactly as its PDF
 * was read, next to the original PDF for comparison.
 */
export default function UploadedBookPreview({
  book,
  basePath,
}: {
  book: UploadedBook;
  basePath: string;
}) {
  const reading = book.importStatus === "reading";
  const pdfUrl = book.sourceFileUrl?.toLowerCase().endsWith(".pdf")
    ? book.sourceFileUrl
    : undefined;

  return (
    <div
      className={`mx-auto px-4 py-6 sm:px-6 ${pdfUrl ? "max-w-7xl" : "max-w-4xl"}`}
    >
      <Breadcrumb className="mb-3">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/">ទំព័រដើម</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={basePath}>សៀវភៅទាំងអស់</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage dir="auto">{book.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="mb-6 flex flex-col items-center gap-2 text-center">
        <h1
          dir="auto"
          className="font-arabic text-3xl leading-relaxed text-amber-ink"
        >
          {book.title}
        </h1>
        {book.author && (
          <p dir="auto" className="text-sm text-ink-muted">
            {book.author}
          </p>
        )}
        <Badge variant="secondary">
          {khmerNumber(book.pages.length)} ទំព័រ
        </Badge>
      </header>

      {book.pages.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-muted">
          {reading
            ? `កំពុងអានសៀវភៅ${
                book.importPagesTotal
                  ? ` (${khmerNumber(book.importPagesDone ?? 0)}/${khmerNumber(book.importPagesTotal)})`
                  : ""
              }…`
            : "មិនទាន់មានទំព័រទេ"}
        </p>
      ) : (
        <UploadedBookPages pages={book.pages} pdfUrl={pdfUrl} />
      )}
    </div>
  );
}

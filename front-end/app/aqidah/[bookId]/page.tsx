import Link from "next/link";
import { notFound } from "next/navigation";
import LessonList from "@/app/components/LessonList";
import UploadedBookPreview from "@/app/components/UploadedBookPreview";
import { getUploadedAqidahBook, isUploadedBookId } from "@/server/books";
import { lessonItems } from "@/lib/bookCollection";
import { bookKey, getBook } from "@/content";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/app/ui/breadcrumb";

export default async function AqidahBookPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = await params;

  // A book uploaded through the admin: preview its pages from the back-end.
  if (isUploadedBookId(bookId)) {
    const uploaded = await getUploadedAqidahBook(bookId);
    if (!uploaded) notFound();
    return <UploadedBookPreview book={uploaded} basePath="/aqidah" />;
  }
  const book = getBook(bookKey("aqidah", Number(bookId)));

  if (!book) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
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
              <Link href="/aqidah">សៀវភៅទាំងអស់</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{book.khmer_title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <p className="font-arabic text-3xl text-amber-ink text-center">
        {book.arabic_title}
      </p>
      <h1 className="mt-1 mb-6 text-2xl font-bold text-ink sm:text-3xl">
        {book.khmer_title}
      </h1>

      {book.lessons.length > 0 && (
        <LessonList items={lessonItems(book, "/aqidah")} />
      )}

      {book.lessons.length === 0 && (
        <p className="py-10 text-center text-sm text-ink-muted">
          មិនទាន់មានមេរៀនទេ
        </p>
      )}
    </div>
  );
}

import "server-only";
import type { UploadedBook } from "@/types";

// Books uploaded through the admin live in the back-end API, not in content/. Their id is a MongoDB ObjectId,
// which is how a page tells them apart from the numeric ids of the books in content/.
const API_URL = process.env.API_URL ?? "http://localhost:4000";

export const isUploadedBookId = (id: string) => /^[0-9a-f]{24}$/i.test(id);

const absolute = (url?: string) => (url?.startsWith("/") ? `${API_URL}${url}` : url);

/** `undefined` when the back-end has no such aqidah book. Always read fresh: editors change it from the admin. */
export async function getUploadedAqidahBook(id: string): Promise<UploadedBook | undefined> {
  const res = await fetch(`${API_URL}/aqidah/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`GET /aqidah/${id} failed with ${res.status}`);
  const book: UploadedBook = await res.json();
  return {
    ...book,
    coverUrl: absolute(book.coverUrl),
    sourceFileUrl: absolute(book.sourceFileUrl),
    pages: book.pages ?? [],
  };
}

"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { API_URL, type BookCategory, type Section } from "@/lib/api"

export type UploadState = { ok: boolean; error?: string }

export async function uploadBook(category: BookCategory, formData: FormData): Promise<UploadState> {
  // An empty <input type="file"> still submits a 0-byte part, which the API would reject.
  for (const field of ["cover", "file"]) {
    const value = formData.get(field)
    if (value instanceof File && value.size === 0) formData.delete(field)
  }

  try {
    const res = await fetch(`${API_URL}/${category}`, { method: "POST", body: formData })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      return { ok: false, error: body?.error ?? `Upload failed with ${res.status}` }
    }
  } catch {
    return { ok: false, error: "Couldn't reach the back-end" }
  }

  revalidatePath(`/${category}`)
  return { ok: true }
}

// Deletes the book with its chapters and uploaded files, then returns to the library.
export async function deleteBook(category: BookCategory, bookId: string): Promise<UploadState> {
  try {
    const res = await fetch(`${API_URL}/${category}/${encodeURIComponent(bookId)}`, { method: "DELETE" })
    // 404 means it's already gone, which is what the user wanted.
    if (!res.ok && res.status !== 404) {
      const body = await res.json().catch(() => null)
      return { ok: false, error: body?.error ?? `Delete failed with ${res.status}` }
    }
  } catch {
    return { ok: false, error: "Couldn't reach the back-end" }
  }

  revalidatePath(`/${category}`, "layout")
  redirect(`/${category}`)
}

// `note` comes from the uploaded file and isn't edited here, so the save leaves it as it is.
export type SectionInput = Omit<Section, "id" | "note">

export async function updateSection(
  category: BookCategory,
  bookId: string,
  chapterId: number,
  sectionId: string,
  input: SectionInput,
): Promise<UploadState> {
  const path = `/${category}/${encodeURIComponent(bookId)}`
  try {
    const res = await fetch(`${API_URL}${path}/chapters/${chapterId}/sections/${encodeURIComponent(sectionId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      return { ok: false, error: body?.error ?? `Save failed with ${res.status}` }
    }
  } catch {
    return { ok: false, error: "Couldn't reach the back-end" }
  }

  // The book page and every section page under it read the same book.
  revalidatePath(`/${category}/[bookId]`, "layout")
  return { ok: true }
}

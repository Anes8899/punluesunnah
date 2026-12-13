import { Skeleton } from "@/components/ui/skeleton"

// Without this, the parent's book-grid skeleton would show while a book loads.
export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-5 py-8 md:px-10 md:py-12">
      <Skeleton className="h-4 w-28" />
      <div className="flex flex-col gap-6 border-b pb-8 sm:flex-row sm:items-end">
        <Skeleton className="aspect-[3/4] w-32 rounded-r-md rounded-l-[3px] md:w-40" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-11 w-3/4" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <div className="flex flex-col">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="my-3 h-10 w-full" />
        ))}
      </div>
    </main>
  )
}

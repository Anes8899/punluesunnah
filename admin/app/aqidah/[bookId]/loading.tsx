import { Skeleton } from "@/components/ui/skeleton"

// Without this, the parent's book-grid skeleton would show while a book loads.
export default function Loading() {
  return (
    <main className="flex flex-col gap-6 p-6">
      <Skeleton className="h-4 w-16" />
      <div className="flex items-start gap-4">
        <Skeleton className="aspect-[3/4] w-24 rounded-lg" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    </main>
  )
}

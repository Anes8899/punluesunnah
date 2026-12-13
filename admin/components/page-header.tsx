// Page title, a short line under it, and an optional action on the right.
export function PageHeader({
  title,
  description,
  action,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </header>
  )
}

// Small pill showing how many sections have Khmer: green when all do, amber otherwise.
export function Progress({ done, total }: { done: number; total: number }) {
  if (total === 0) return <span className="text-muted-foreground">No sections</span>
  const complete = done === total
  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span
          className={`absolute inset-y-0 left-0 rounded-full ${complete ? "bg-primary" : "bg-warn"}`}
          style={{ width: `${(done / total) * 100}%` }}
        />
      </span>
      <span className={complete ? "text-primary" : "text-foreground"}>
        {done}/{total}
      </span>
    </span>
  )
}

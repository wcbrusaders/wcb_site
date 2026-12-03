// Skeleton shown while a members page's server data loads (instead of a blank screen).
export default function MembersLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-8 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded-lg bg-card-bg/60" />
      <div className="h-4 w-80 rounded bg-card-bg/40 mt-3" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mt-8">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-36 rounded-2xl border border-border/40 bg-card-bg/30" />
        ))}
      </div>
    </div>
  )
}

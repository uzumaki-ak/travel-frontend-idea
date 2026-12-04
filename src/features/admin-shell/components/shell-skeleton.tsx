/** Shown while the session is checked: the same frame, without content. */
export function ShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the admin" className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <div className="hidden h-dvh bg-river-deep lg:block" />
      <div>
        <div className="h-16 border-b border-ink/10" />
        <div className="px-4 py-10 sm:px-6 lg:px-10">
          <PanelSkeleton />
        </div>
      </div>
    </div>
  );
}

/** Placeholder blocks for a page's content. */
export function PanelSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-9 w-64 rounded-lg bg-ink/[0.07]" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-ink/[0.05]" />
      <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 rounded-2xl bg-ink/[0.05]" />
        ))}
      </div>
    </div>
  );
}

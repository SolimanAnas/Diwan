/**
 * A calm placeholder in the shape of a مجلس post card (picture, name, verse lines and
 * the action bar), so the page does not jump when the real posts arrive.
 */
export function PostCardSkeleton({ framed = true }: { framed?: boolean }) {
  const bar = 'rounded-full bg-line/50 motion-safe:animate-pulse';
  return (
    <div
      aria-hidden="true"
      className={`px-3 py-3 sm:px-4 ${
        framed ? 'rounded-3xl border border-line/70 bg-surface/80' : 'border-b border-line/60'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className={`size-11 shrink-0 ${bar}`} />
        <div className="flex-1 space-y-2 pt-1">
          <div className={`h-3.5 w-40 max-w-[60%] ${bar}`} />
          <div className={`h-3 w-16 ${bar} bg-line/35`} />
        </div>
      </div>
      <div className="mt-5 space-y-3">
        <div className={`mx-auto h-4 w-3/4 ${bar}`} />
        <div className={`mx-auto h-4 w-2/3 ${bar}`} />
      </div>
      <div className="mt-5 flex justify-between border-t border-line/50 pt-3">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`size-6 ${bar} bg-line/35`} />
        ))}
      </div>
    </div>
  );
}

/** The مجلس feed while it loads: the banner's place, the tab bar and a few post cards. */
export function FeedSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="جارٍ التحميل"
      className="mx-auto w-full max-w-2xl px-3 py-1.5 sm:px-4 sm:py-3"
    >
      <div className="h-28 rounded-(--radius-sheet) bg-line/40 motion-safe:animate-pulse sm:h-32" />
      <div className="mt-3 h-12 rounded-full bg-line/35 motion-safe:animate-pulse" />
      <div className="mt-3 space-y-3">
        {Array.from({ length: cards }, (_, i) => (
          <PostCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

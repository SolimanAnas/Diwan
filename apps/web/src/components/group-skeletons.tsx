import { PostCardSkeleton } from './post-card-skeleton';

const bar = 'rounded-full bg-line/50 motion-safe:animate-pulse';

/** A directory card while the list loads: mark, name, two lines, faces. */
function GroupCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-3xl border border-line/70 bg-surface/80 p-3.5 sm:p-4">
      <div className="size-14 shrink-0 rounded-2xl bg-line/50 motion-safe:animate-pulse" />
      <div className="flex-1 space-y-2 pt-1">
        <div className={`h-4 w-40 max-w-[60%] ${bar}`} />
        <div className={`h-3 w-24 ${bar} bg-line/35`} />
        <div className={`mt-3 h-3 w-full ${bar} bg-line/35`} />
        <div className={`h-3 w-2/3 ${bar} bg-line/35`} />
      </div>
    </div>
  );
}

/** The groups directory while it loads. */
export function GroupDirectorySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="جارٍ التحميل"
      className="mx-auto w-full max-w-2xl px-3 py-1.5 sm:px-4 sm:py-3"
    >
      <div className={`mb-2 h-4 w-28 ${bar} bg-line/35`} />
      <div className="h-28 rounded-(--radius-sheet) bg-line/40 motion-safe:animate-pulse sm:h-32" />
      <div className="mt-3 h-12 rounded-full bg-line/35 motion-safe:animate-pulse" />
      <div className="mt-3 space-y-3">
        {Array.from({ length: 4 }, (_, i) => (
          <GroupCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/** A group's page while it loads: the header card, the tab bar and a couple of posts. */
export function GroupPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="جارٍ التحميل"
      className="mx-auto w-full max-w-2xl px-3 py-1.5 sm:px-4 sm:py-3"
    >
      <div className={`mb-2 h-4 w-40 ${bar} bg-line/35`} />
      <div className="overflow-hidden rounded-(--radius-sheet) border border-line/70 bg-surface/80">
        <div className="h-24 bg-line/40 motion-safe:animate-pulse sm:h-32" />
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-10 size-20 rounded-3xl bg-line/60 ring-4 ring-surface motion-safe:animate-pulse sm:-mt-12 sm:size-24" />
          <div className={`mt-4 h-6 w-48 max-w-[70%] ${bar}`} />
          <div className={`mt-3 h-3 w-36 ${bar} bg-line/35`} />
          <div className={`mt-4 h-3 w-full ${bar} bg-line/35`} />
          <div className={`mt-2 h-3 w-3/4 ${bar} bg-line/35`} />
          <div className="mt-5 h-10 w-40 rounded-(--radius-control) bg-line/45 motion-safe:animate-pulse" />
        </div>
      </div>
      <div className="mt-3 h-12 rounded-full bg-line/35 motion-safe:animate-pulse" />
      <div className="mt-3 space-y-3">
        {Array.from({ length: 2 }, (_, i) => (
          <PostCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/** Calm, reduced-motion-safe skeleton placeholder matching Diwan's paper & surface tokens. */
export function PageSkeleton({
  maxWidth = 'max-w-3xl',
  cards = 3,
}: {
  maxWidth?: string;
  cards?: number;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="جارٍ التحميل"
      className={`mx-auto w-full ${maxWidth} px-4 py-10 sm:px-6 sm:py-14`}
    >
      <div className="space-y-3">
        <div className="h-9 w-48 max-w-full rounded-lg bg-line/60 motion-safe:animate-pulse" />
        <div className="h-5 w-80 max-w-full rounded-lg bg-line/40 motion-safe:animate-pulse" />
      </div>
      <div className="mt-10 space-y-4">
        {Array.from({ length: cards }, (_, i) => (
          <div
            key={i}
            className="h-28 rounded-(--radius-sheet) border border-line bg-surface/70 motion-safe:animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

import { PostCardSkeleton } from '@/components/post-card-skeleton';

export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="جارٍ التحميل"
      className="mx-auto w-full max-w-2xl px-3 py-3 sm:px-4 sm:py-6"
    >
      <div className="h-5 w-24 rounded-full bg-line/45 motion-safe:animate-pulse" />
      <div className="mt-3">
        <PostCardSkeleton />
      </div>
      <div className="ms-3 mt-6 space-y-1 border-s-2 border-line/50 ps-2 sm:ms-5 sm:ps-3">
        <PostCardSkeleton framed={false} />
        <PostCardSkeleton framed={false} />
      </div>
    </div>
  );
}

import { PageSkeleton } from '@/components/ui/page-skeleton';

// In the (lobby) route group so it covers only /duels. A loading boundary
// above /duels/[id] or /duels/[id]/recap would stream those pages with HTTP 200
// before notFound() runs, and private duels and recaps must answer 404.
export default function Loading() {
  return <PageSkeleton maxWidth="max-w-2xl" cards={3} />;
}

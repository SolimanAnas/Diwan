import { PageSkeleton } from '@/components/ui/page-skeleton';

export default function Loading() {
  return <PageSkeleton maxWidth="max-w-5xl" cards={2} />;
}

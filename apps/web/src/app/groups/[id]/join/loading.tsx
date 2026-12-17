import { PageSkeleton } from '@/components/ui/page-skeleton';

export default function Loading() {
  return <PageSkeleton maxWidth="max-w-md" cards={1} />;
}

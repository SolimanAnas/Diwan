import { redirect } from 'next/navigation';

// Legacy internal URL from the previous HTML-cache release. Never serve poem text here.
export default async function SavedPoemRedirect({ params }: PageProps<'/poems/saved/[slug]'>) {
  redirect(`/poems/${encodeURIComponent((await params).slug)}`);
}

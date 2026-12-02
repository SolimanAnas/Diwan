import type { Metadata } from 'next';
import { PostView } from './post-view';

export const metadata: Metadata = { title: 'منشور' };

export default function PostPage() {
  return <PostView />;
}

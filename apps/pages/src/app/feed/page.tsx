import type { Metadata } from 'next';
import { FeedView } from './feed-view';

export const metadata: Metadata = {
  title: 'المجلس',
  description: 'أبيات وخواطر أهل المجلس، بنسبتها الموثّقة. نسخة محلية تعمل دون خادم.',
};

export default function FeedPage() {
  return <FeedView />;
}

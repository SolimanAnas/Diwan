import type { Metadata } from 'next';
import { LettersView } from './letters-view';

export const metadata: Metadata = { title: 'أبيات الحرف' };

export default function LettersPage() {
  return <LettersView />;
}

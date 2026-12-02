import type { Metadata } from 'next';
import { ComposeForm } from './compose-form';

export const metadata: Metadata = { title: 'انشر' };

export default function ComposePage() {
  return <ComposeForm />;
}

import type { Metadata } from 'next';
import { MyLibraryView } from './my-library-view';

export const metadata: Metadata = { title: 'مكتبتي' };

export default function MyLibraryPage() {
  return <MyLibraryView />;
}

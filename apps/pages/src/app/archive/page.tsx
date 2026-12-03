import type { Metadata } from 'next';
import { ArchiveView } from './archive-view';

export const metadata: Metadata = {
  title: 'الأرشيف الكامل',
  description: 'تصفّح وقراءة أكثر من مليون بيت من قاعدة البيانات المحلية دون اتصال.',
};

export default function ArchivePage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <ArchiveView />
    </div>
  );
}

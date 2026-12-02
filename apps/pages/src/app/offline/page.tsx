import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'لا اتصال', robots: { index: false } };

export default function OfflinePage() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16 text-center sm:px-6">
      <h1 className="font-verse text-3xl font-bold">لا اتصال بالإنترنت</h1>
      <p className="mt-3 text-ink-soft">
        هذه الصفحة لم تُحفظ على جهازك بعد. المكتبة المحفوظة تعمل دون اتصال.
      </p>
      <Link href="/library/" className="mt-6 inline-block underline underline-offset-4">
        إلى المكتبة
      </Link>
    </div>
  );
}

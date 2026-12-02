import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16 text-center sm:px-6">
      <h1 className="font-verse text-3xl font-bold">لم نجد هذه الصفحة</h1>
      <p className="mt-3 text-ink-soft">لعل الرابط تغيّر. ابحث عن البيت في المكتبة.</p>
      <Link href="/library/" className="mt-6 inline-block underline underline-offset-4">
        إلى المكتبة
      </Link>
    </div>
  );
}

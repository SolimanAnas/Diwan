'use client';

// Last-resort boundary: replaces the root layout, so it carries its own document.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body
        style={{
          fontFamily: 'system-ui, Tahoma, sans-serif',
          padding: '4rem 1rem',
          textAlign: 'center',
        }}
      >
        <h1>تعذّر تحميل التطبيق</h1>
        <p>حدث خطأ غير متوقع. أعد المحاولة بعد قليل.</p>
        <button type="button" onClick={reset} style={{ minHeight: 44, padding: '0 1.25rem' }}>
          أعد المحاولة
        </button>
      </body>
    </html>
  );
}

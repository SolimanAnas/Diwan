'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-verse text-3xl font-bold">تعذّر عرض هذه الصفحة</h1>
      <p className="mt-4 text-ink-soft">
        حدث خطأ في الخادم أو انقطع الاتصال. أعد المحاولة، فإن تكرر الخطأ فعد بعد قليل.
      </p>
      {error.digest ? (
        <p className="mt-2 text-sm text-ink-soft">
          رمز الخطأ: <bdi dir="ltr">{error.digest}</bdi>
        </p>
      ) : null}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>أعد المحاولة</Button>
        <ButtonLink href="/" variant="secondary">
          الصفحة الرئيسية
        </ButtonLink>
      </div>
    </div>
  );
}

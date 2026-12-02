import { FULL_APP_URL } from '@/lib/paths';

/** Says where the real thing is: posts, duels and accounts shared with other people. */
export function FullAppNote({ what, className = '' }: { what: string; className?: string }) {
  return (
    <p className={`manuscript-frame p-4 text-sm text-ink-soft ${className}`}>
      هذه نسخة تعمل على جهازك وحده، دون خادم: {what} تجريبية وتبقى في هذا المتصفح. للمنشورات
      والسجالات الحقيقية مع الناس استخدم{' '}
      {FULL_APP_URL ? (
        <a href={FULL_APP_URL} className="font-medium text-ink underline underline-offset-4">
          التطبيق الكامل
        </a>
      ) : (
        <strong className="text-ink">التطبيق الكامل</strong>
      )}
      .
    </p>
  );
}

import { FULL_APP_URL } from '@/lib/paths';

/**
 * Says where the real thing is (posts, duels and accounts shared with other
 * people). One quiet line that opens, so it never pushes the content down.
 */
export function FullAppNote({ what, className = '' }: { what: string; className?: string }) {
  return (
    <details
      className={`local-note rounded-(--radius-control) border border-line/70 bg-surface/60 text-sm ${className}`}
    >
      <summary className="flex min-h-11 items-center gap-2 px-4 text-ink-soft">
        <span aria-hidden="true" className="size-1.5 rotate-45 bg-gilt" />
        <span className="flex-1">نسخة تعمل على جهازك: {what} تجريبية</span>
        <span aria-hidden="true" className="chevron transition-transform">
          ‹
        </span>
      </summary>
      <p className="px-4 pb-3 leading-7 text-ink-soft">
        كل ما تفعله هنا يبقى في هذا المتصفح ولا يراه أحد. للمنشورات والسجالات الحقيقية مع الناس
        استخدم{' '}
        {FULL_APP_URL ? (
          <a href={FULL_APP_URL} className="font-medium text-ink underline underline-offset-4">
            التطبيق الكامل
          </a>
        ) : (
          <strong className="text-ink">التطبيق الكامل</strong>
        )}
        .
      </p>
    </details>
  );
}

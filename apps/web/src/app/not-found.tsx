import { ButtonLink } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-verse text-3xl font-bold">لم نجد هذه الصفحة</h1>
      <p className="mt-4 text-ink-soft">ربما تغيّر العنوان أو كُتب خطأً.</p>
      <div className="mt-8 flex justify-center">
        <ButtonLink href="/" variant="secondary">
          العودة إلى الصفحة الرئيسية
        </ButtonLink>
      </div>
    </div>
  );
}

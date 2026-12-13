import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, LegalSection } from '@/components/legal-page';
import { SUPPORT_EMAIL } from '@/lib/site-info';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/about',
  title: 'عن ديوان',
  description: 'ديوان مكتبة للشعر العربي الموثّق: اقرأ الشعر، وألقِه، وساجل به.',
});

const link = 'text-ink underline underline-offset-4';

export default function AboutPage() {
  return (
    <LegalPage
      title="عن ديوان"
      intro={
        <p>
          ديوان مكتبة للشعر العربي، يُنسب فيها كل بيت إلى قائله ومرجعه. نريد أن يجد القارئ الشعر
          الصحيح، وأن يلقيه، وأن يتبارى به مع غيره.
        </p>
      }
    >
      <LegalSection title="ما تفعله في ديوان">
        <p>
          <strong className="text-ink">المكتبة:</strong> تصفّح الأبيات والقصائد والشعراء، وابحث
          بالكلمة أو الوزن أو القافية، وحمّل الأرشيف الكامل لتقرأه دون اتصال.
        </p>
        <p>
          <strong className="text-ink">المجلس:</strong> انشر بيتًا تحبه أو من نظمك، وأرفق إلقاءك
          بصوتك إن شئت.
        </p>
        <p>
          <strong className="text-ink">السجال:</strong> بيت ببيت مع صديق أو مع خصم افتراضي، وتحدٍّ
          يومي باسم «أكمل البيت».
        </p>
      </LegalSection>

      <LegalSection title="كيف نتعامل مع النصوص">
        <p>
          لا ننسب بيتًا بالظن. كل نص يحمل مرجعه وحالة حقوقه ودرجة ثبوت نسبته، وما لم نراجعه نقول ذلك.
          التفاصيل في{' '}
          <Link href="/about/trust" className={link}>
            منهج التوثيق
          </Link>
          . ولأصحاب الحقوق{' '}
          <Link href="/about/takedown" className={link}>
            نموذج طلب الإزالة
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="التواصل">
        <p>
          للملاحظات والدعم والاستفسارات:{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={link} dir="ltr">
            {SUPPORT_EMAIL}
          </a>
        </p>
        <p>
          <Link href="/privacy" className={link}>
            سياسة الخصوصية
          </Link>
          {' · '}
          <Link href="/terms" className={link}>
            شروط الاستخدام
          </Link>
          {' · '}
          <Link href="/about/account-deletion" className={link}>
            حذف الحساب
          </Link>
        </p>
      </LegalSection>
    </LegalPage>
  );
}

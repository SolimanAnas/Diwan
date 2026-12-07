import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalList, LegalPage, LegalSection } from '@/components/legal-page';
import { DELETION_DAYS, SUPPORT_EMAIL } from '@/lib/site-info';

export const metadata: Metadata = {
  title: 'حذف الحساب والبيانات',
  description: 'كيف تطلب حذف حسابك في ديوان وما الذي يُحذف.',
};

const link = 'text-ink underline underline-offset-4';

export default function AccountDeletionPage() {
  const subject = encodeURIComponent('طلب حذف الحساب');
  const body = encodeURIComponent('أطلب حذف حسابي وجميع بياناتي المرتبطة به في ديوان.');
  return (
    <LegalPage title="حذف الحساب والبيانات" intro={<p>يمكنك طلب حذف حسابك وبياناتك في أي وقت.</p>}>
      <LegalSection title="كيف تطلب الحذف">
        <LegalList
          items={[
            <>
              أرسل رسالة من البريد المسجَّل في حسابك إلى{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`}
                className={link}
                dir="ltr"
              >
                {SUPPORT_EMAIL}
              </a>{' '}
              بعنوان «طلب حذف الحساب».
            </>,
            'نتحقق أن الطلب من صاحب الحساب، ثم نؤكد لك التنفيذ بالبريد.',
            `ننفّذ الحذف خلال ${DELETION_DAYS} يومًا من وصول الطلب.`,
          ]}
        />
      </LegalSection>

      <LegalSection title="ما الذي يُحذف">
        <LegalList
          items={[
            'ملفك: الاسم المعروض والمعرّف والنبذة، وبريدك وبيانات الدخول.',
            'منشوراتك وردودك، ومحفوظاتك ومتابعاتك.',
            'تسجيلاتك الصوتية، وسجل موافقاتك.',
          ]}
        />
      </LegalSection>

      <LegalSection title="ما قد يبقى">
        <p>
          قد نبقي أقل ما يلزم نظامًا أو لحماية الخدمة، كسجلات البلاغات والإجراءات الإشرافية. ونحذف
          النسخ الاحتياطية لدى مزوّدي الاستضافة بحسب دورتها المعتادة.
        </p>
      </LegalSection>

      <LegalSection title="قبل أن تحذف">
        <p>
          الحذف نهائي ولا يمكن التراجع عنه. وللاطلاع على ما نجمعه راجع{' '}
          <Link href="/privacy" className={link}>
            سياسة الخصوصية
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}

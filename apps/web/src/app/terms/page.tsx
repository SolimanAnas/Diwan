import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalList, LegalPage, LegalSection } from '@/components/legal-page';
import { LEGAL_UPDATED, SUPPORT_EMAIL } from '@/lib/site-info';

export const metadata: Metadata = {
  title: 'شروط الاستخدام',
  description: 'الشروط التي تحكم استعمال ديوان: الحساب والمحتوى والحقوق والإشراف.',
};

const link = 'text-ink underline underline-offset-4';

export default function TermsPage() {
  return (
    <LegalPage
      title="شروط الاستخدام"
      updated={LEGAL_UPDATED}
      intro={<p>باستعمالك ديوان توافق على هذه الشروط. إن لم توافق فلا تستعمل الخدمة.</p>}
    >
      <LegalSection title="الحساب">
        <LegalList
          items={[
            'تدخل برمز يصل إلى بريدك، وأنت مسؤول عن حفظ بريدك وعن كل ما يجري في حسابك.',
            'اذكر بيانات صحيحة، ولا تنتحل شخصًا آخر.',
            'يجوز لنا إيقاف الحساب أو تقييده عند مخالفة هذه الشروط.',
          ]}
        />
      </LegalSection>

      <LegalSection title="ما تنشره">
        <p>
          يبقى ما تكتبه وتسجّله لك. وبنشره في ديوان تأذن لنا بعرضه وتخزينه ونقله بالقدر اللازم لتشغيل
          الخدمة، وتقرّ بأن لك الحق في نشره.
        </p>
        <LegalList
          items={[
            'انسب الشعر إلى قائله، ولا تنشر نصًا محميًا لا تملك حق نشره.',
            'لا تنشر ما يتضمن إساءة أو تحريضًا أو كراهية أو انتهاكًا لخصوصية غيرك.',
            'لا تسجّل صوت غيرك ولا تنشره دون إذنه.',
            'لا تستعمل الخدمة لإرسال رسائل مزعجة أو لتعطيلها أو لسحب محتواها آليًا بما يضر بها.',
          ]}
        />
      </LegalSection>

      <LegalSection title="نصوص المكتبة">
        <p>
          نعرض الشعر الذي صار ملكًا عامًا أو المرخَّص لنا، مع مرجعه وحالة حقوقه. نبذل الجهد في دقة النص
          والنسبة، لكن قد يقع خطأ؛ وللإبلاغ عنه استعمل «بلّغ عن خطأ» في صفحة البيت، وانظر{' '}
          <Link href="/about/trust" className={link}>
            منهج التوثيق
          </Link>
          . ولأصحاب الحقوق{' '}
          <Link href="/about/takedown" className={link}>
            طلب الإزالة
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="الإشراف">
        <p>
          نراجع البلاغات، ويجوز لنا إخفاء المحتوى المخالف أو حذفه وإيقاف من يتكرر منه ذلك. وقد يحجب
          المحتوى مؤقتًا إلى حين النظر في الأمر.
        </p>
      </LegalSection>

      <LegalSection title="إخلاء المسؤولية">
        <p>
          تُقدَّم الخدمة كما هي دون ضمان بخلوها من الانقطاع أو الخطأ. ولا نتحمل مسؤولية ما ينشره
          المستخدمون. وبالقدر الذي يسمح به القانون لا نُسأل عن خسارة غير مباشرة تنشأ عن استعمال
          الخدمة.
        </p>
      </LegalSection>

      <LegalSection title="إنهاء الاستعمال">
        <p>
          يمكنك التوقف في أي وقت وطلب حذف حسابك من{' '}
          <Link href="/about/account-deletion" className={link}>
            صفحة حذف الحساب
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="التعديل والتواصل">
        <p>
          قد نعدّل هذه الشروط، ونحدّث التاريخ أعلى الصفحة، واستمرارك في الاستعمال بعد التعديل موافقة
          عليه. للتواصل:{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={link} dir="ltr">
            {SUPPORT_EMAIL}
          </a>
          . انظر أيضًا{' '}
          <Link href="/privacy" className={link}>
            سياسة الخصوصية
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}

import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { InstallApp } from '@/components/install-app';
import { JsonLd } from '@/components/json-ld';
import { ShareButton } from '@/components/share-button';
import { buttonClass } from '@/components/ui/button';
import { publicMetadata, publicUrl } from '@/lib/seo';
import { GOOGLE_PLAY_URL, TESTING_GROUP_URL } from '@/lib/site-info';

const brand = getBrand();
const description = `جرّب تطبيق ${brand.name} للشعر العربي على أندرويد. ابحث عن قصيدة، واحفظ أبياتك المفضّلة، وساجل أصدقاءك. انضم إلى الاختبار أو اقرأ من المتصفح مباشرة.`;

export const metadata = publicMetadata({
  path: '/app',
  title: `تطبيق ${brand.name} للشعر العربي على أندرويد والويب`,
  description,
});

const previews = [
  {
    src: '/brand/store/shot-library.png',
    alt: 'البحث في المكتبة حسب الشاعر والبحر والقافية',
    href: '/library',
  },
  {
    src: '/brand/store/shot-poem.png',
    alt: 'قراءة قصيدة على قدر أهل العزم للمتنبي',
    href: '/poems/mutanabbi-ala-qadr',
  },
  {
    src: '/brand/store/shot-daily.png',
    alt: 'بيت اليوم وأدوات حفظ البيت ومشاركته',
    href: '/daily',
  },
];

export default function AppPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-14">
      <JsonLd
        data={{
          '@type': 'MobileApplication',
          name: brand.name,
          alternateName: 'Diwan',
          description,
          url: publicUrl('/app'),
          inLanguage: 'ar',
          operatingSystem: 'Android',
          applicationCategory: 'EducationalApplication',
          image: publicUrl(brand.assets.icon512),
          screenshot: previews.map(({ src }) => publicUrl(src)),
          installUrl: GOOGLE_PLAY_URL,
        }}
      />
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <header className="flex items-center gap-4">
            <Image
              src={brand.assets.icon192}
              width={68}
              height={68}
              alt=""
              className="size-16 rounded-2xl shadow-md"
            />
            <div>
              <h1 className="font-verse text-3xl font-bold sm:text-4xl">تطبيق {brand.name}</h1>
              <p className="text-sm font-medium text-rubric">مكتبة الشعر العربي على هاتفك</p>
            </div>
          </header>
          <p className="mt-5 leading-loose text-ink-soft">
            هل تذكر شطرًا من قصيدة؟ ابحث عنه لتجد بقيّة الأبيات واسم الشاعر ومصدر النص. احفظ ما تحب،
            وشارك إلقاءك في المجلس، وساجل صديقًا بيتًا ببيت.
          </p>
          <section className="manuscript-frame mt-6 p-5">
            <h2 className="font-verse text-2xl font-bold">جرّب نسخة أندرويد</h2>
            <p className="mt-1 text-sm text-ink-soft">
              النسخة قيد الاختبار. انضم إلى المجموعة واتّبع تعليمات التسجيل، ثم افتح المتجر بحساب
              Google الذي سجّلت به.
            </p>
            <ol className="mt-4 space-y-2">
              <li>
                <a href={TESTING_GROUP_URL} className={buttonClass('primary', 'w-full')}>
                  ١. انضم إلى مجموعة تيليجرام
                </a>
              </li>
              <li>
                <a href={GOOGLE_PLAY_URL} className={buttonClass('secondary', 'w-full')}>
                  ٢. افتح التطبيق في <bdi>Google Play</bdi>
                </a>
              </li>
            </ol>
          </section>
          <section className="mt-6 space-y-2">
            <h2 className="font-verse text-2xl font-bold">اقرأ من المتصفح</h2>
            <p className="text-sm text-ink-soft">
              إذا لم يظهر التطبيق في المتجر أو كنت تستخدم آيفون، يمكنك{' '}
              <Link href="/library" className="font-medium text-ink underline underline-offset-4">
                تصفّح المكتبة
              </Link>{' '}
              دون تثبيت أو تسجيل دخول.
            </p>
            <InstallApp />
          </section>
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-center py-4">
            {previews.map(({ src, alt, href }, i) => (
              <Link
                key={src}
                href={href}
                prefetch={false}
                className={`relative block w-[36%] shrink-0 overflow-hidden rounded-2xl border-2 border-ink shadow-xl transition-transform hover:z-10 hover:scale-105 sm:rounded-3xl sm:border-4 ${i === 1 ? 'z-10 -mx-[5%]' : i === 0 ? 'rotate-6 scale-90' : '-rotate-6 scale-90'}`}
              >
                <Image
                  src={src}
                  alt={alt}
                  width={780}
                  height={1688}
                  sizes="(min-width: 1024px) 170px, 36vw"
                  className="w-full"
                />
              </Link>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-sm text-ink-soft">
            دلّ صديقًا على {brand.name}
            <ShareButton
              title={`تطبيق ${brand.name}`}
              text={`جرّب ${brand.name} لقراءة الشعر العربي والمساجلة مع الأصدقاء`}
              path="/app"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

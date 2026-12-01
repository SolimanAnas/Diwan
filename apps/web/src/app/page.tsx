import { getBrand } from '@workspace/brand';
import { connection } from 'next/server';
import { LibraryStats } from '@/components/library-stats';
import { ButtonLink } from '@/components/ui/button';
import { VerseShowcase } from '@/components/verse-showcase';
import { getViewer } from '@/lib/viewer';
import { getLibraryStats, getRandomVerifiedVerse } from '@/lib/library';

export default async function HomePage() {
  await connection(); // A fresh verse on every visit.
  const brand = getBrand();
  const [viewer, verse, stats] = await Promise.all([
    getViewer(),
    getRandomVerifiedVerse(),
    getLibraryStats(),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <div className="py-12 sm:py-20">
        {verse ? (
          <VerseShowcase initialVerse={verse} />
        ) : (
          <p className="mx-auto max-w-xl rounded-(--radius-sheet) border border-line bg-surface p-6 text-center text-ink-soft">
            لا توجد أبيات موثّقة بعد. شغّل <code dir="ltr">pnpm db:seed</code> لإضافة المجموعة الأولى.
          </p>
        )}
      </div>

      <section
        aria-label="إحصاءات المكتبة"
        className="mx-auto max-w-2xl border-t border-line py-10 sm:py-12"
      >
        <LibraryStats stats={stats} />
      </section>

      <section className="mx-auto max-w-2xl border-t border-line py-12 text-center sm:py-16">
        <h1 className="font-verse text-3xl leading-[1.6] font-bold sm:text-4xl">{brand.tagline}</h1>
        <p className="mx-auto mt-4 max-w-[52ch] text-lg text-ink-soft">
          كل بيت هنا منسوب إلى قائله ومرجعه. وما لم نتحقق منه نقول ذلك صراحة، ولا ننسبه إلى أحد
          بالظن.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {viewer?.profile ? <ButtonLink href="/feed">ادخل المجلس</ButtonLink> : null}
          <ButtonLink href="/library" variant={viewer?.profile ? 'secondary' : 'primary'}>
            تصفّح المكتبة
          </ButtonLink>
          {viewer?.profile ? null : viewer ? (
            <ButtonLink href="/onboarding" variant="secondary">
              أكمل ملفك
            </ButtonLink>
          ) : (
            <ButtonLink href="/sign-in" variant="secondary">
              ادخل المجلس
            </ButtonLink>
          )}
        </div>
      </section>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { Composer } from '@/components/composer';
import { getVersePage } from '@/lib/library';
import { requireProfile } from '@/lib/viewer';
import { publishingVoiceStatus } from '@/lib/voice';

export const metadata: Metadata = { title: 'انشر في المجلس' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export default async function ComposePage({ searchParams }: PageProps<'/compose'>) {
  const params = await searchParams;
  const verseParam =
    typeof params.verse === 'string' && UUID_RE.test(params.verse) ? params.verse : null;
  const kindParam = params.kind === 'original' || params.kind === 'thought' ? params.kind : 'verse';
  const recite = params.recite === '1';
  const viewer = await requireProfile(`/compose${verseParam ? `?verse=${verseParam}` : ''}`);
  const voice = await publishingVoiceStatus(viewer.user.id);

  const verse = verseParam ? await getVersePage(verseParam) : null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">انشر في المجلس</h1>
      <p className="mt-2 text-ink-soft">
        بيتًا تحبه، أو أبياتًا من نظمك، أو خاطرة، ولك أن ترفق إلقاءك بصوتك. نبحث عن كل بيت في المكتبة
        لننسبه إلى قائله، وما لم نجده نقول إنه غير موثّق.{' '}
        <Link href="/about/trust" className="underline underline-offset-4">
          كيف نوثّق
        </Link>
      </p>
      <div className="mt-8">
        <Composer
          voice={voice}
          recite={recite}
          initialKind={kindParam}
          libraryVerse={
            verse
              ? {
                  id: verse.id,
                  sadr: verse.sadr,
                  ajuz: verse.ajuz,
                  poetName: verse.poet?.nameAr ?? null,
                  poemTitle: verse.poem.titleAr,
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}

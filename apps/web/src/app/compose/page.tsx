import type { Metadata } from 'next';
import Link from 'next/link';
import { Composer } from '@/components/composer';
import { PoemRecordingComposer } from '@/components/poem-recording-composer';
import { poemDisplayTitle } from '@/lib/poem-title';
import { getGroup } from '@/lib/groups';
import { getPoemPageById } from '@/lib/library';
import { getVersePage } from '@/lib/library';
import { requireProfile } from '@/lib/viewer';
import { publishingVoiceStatus } from '@/lib/voice';

export const metadata: Metadata = { robots: { index: false }, title: 'انشر في المجلس' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export default async function ComposePage({ searchParams }: PageProps<'/compose'>) {
  const params = await searchParams;
  const verseParam =
    typeof params.verse === 'string' && UUID_RE.test(params.verse) ? params.verse : null;
  const poemParam =
    typeof params.poem === 'string' && UUID_RE.test(params.poem) ? params.poem : null;
  const recite = params.recite === '1';
  const groupParam =
    typeof params.group === 'string' && UUID_RE.test(params.group) ? params.group : null;
  // A thought first: most readers are not poets. A chosen library verse or a recitation is a verse.
  const kindParam =
    params.kind === 'original' || params.kind === 'thought' || params.kind === 'verse'
      ? params.kind
      : verseParam || recite
        ? 'verse'
        : 'thought';
  const viewer = await requireProfile(
    `/compose${verseParam ? `?verse=${verseParam}` : poemParam ? `?poem=${poemParam}` : ''}`,
  );
  const voice = await publishingVoiceStatus(viewer.user.id);
  // Only a member can publish into a group; otherwise it is a plain post.
  const group = groupParam ? await getGroup(groupParam, viewer.user.id) : null;
  const publishInto = group?.role ? { id: group.id, name: group.name } : undefined;

  const verse = verseParam ? await getVersePage(verseParam) : null;
  const recordedPoem = poemParam ? await getPoemPageById(poemParam) : null;

  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3 pb-28 sm:py-8">
      <h1 className="text-center font-verse text-2xl font-bold">
        {recordedPoem ? 'إضافة تسجيل' : 'انشر في المجلس'}
      </h1>
      <p className="mt-0.5 text-center text-sm text-ink-soft">
        شارك أهل المجلس ما تكتب.{' '}
        <Link href="/about/trust" className="underline underline-offset-4">
          كيف نوثّق
        </Link>
      </p>
      <div className="mt-3">
        {recordedPoem ? (
          <PoemRecordingComposer
            voice={voice}
            poem={{
              id: recordedPoem.id,
              slug: recordedPoem.slug,
              title: poemDisplayTitle(recordedPoem.titleAr, recordedPoem.firstSadr),
              poetName: recordedPoem.poetName,
            }}
          />
        ) : (
          <Composer
            voice={voice}
            recite={recite}
            initialKind={kindParam}
            group={publishInto}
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
        )}
      </div>
    </div>
  );
}

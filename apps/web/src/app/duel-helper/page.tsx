import { normalizeForSearch } from '@workspace/arabic';
import { schema } from '@workspace/db';
import { and, count, countDistinct, eq, gte, isNotNull } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { duelOpenings } from '@/content/duel-openings';
import { getDb } from '@/lib/db';
import { groupOpenings } from '@/lib/duels/openings';
import { verseAt } from '@/lib/library';
import { optionalRead } from '@/lib/optional-read';
import { getPublishedLibrary, type PublishedVerse } from '@/lib/published-library';
import { publicMetadata } from '@/lib/seo';
import { verseFirstLetter } from '@/lib/verse-search';
import { LetterGuide } from './letter-guide';

const path = '/duel-helper';
const title = 'بدايات القوافي للمساجلة الشعرية';
export const metadata: Metadata = publicMetadata({
  path,
  title: `${title} من الألف إلى الياء`,
  description:
    'اختر حرف البداية واقرأ ستة أبيات مختارة لكل حرف من حروف الهجاء. انسخ البيت كاملًا، واعرف قائله وحرف الردّ عليه، وتصفّح الأبيات الأكثر استخدامًا في سجالات ديوان.',
});

const { duels, duelParticipants, duelTurns } = schema;
const selections = Object.values(duelOpenings).flat();

/** How often each verse was played, for verses two or more readers recited in finished duels. */
const loadPlays = optionalRead<Record<string, number>>({
  name: 'duel-helper-plays',
  seconds: 3600,
  // The guide is worth reading without the play counts.
  otherwise: {},
  load: async () => {
    // Only aggregate verified verse IDs. Never read transcripts or expose players or counts.
    const rows = await getDb()
      .select({ verseId: duelTurns.verseId, plays: count() })
      .from(duelTurns)
      .innerJoin(duels, eq(duels.id, duelTurns.duelId))
      .innerJoin(duelParticipants, eq(duelParticipants.id, duelTurns.participantId))
      .where(
        and(
          eq(duels.status, 'finished'),
          eq(duelParticipants.kind, 'human'),
          eq(duelTurns.verdict, 'valid'),
          isNotNull(duelTurns.verseId),
        ),
      )
      .groupBy(duelTurns.verseId)
      .having(gte(countDistinct(duelParticipants.userId), 2));
    return Object.fromEntries(rows.map(({ verseId, plays }) => [verseId!, plays]));
  },
});

/** The editors' choices and the verses readers played, with their text from the library. */
async function loadOpenings() {
  const [library, plays] = await Promise.all([getPublishedLibrary(), loadPlays()]);
  const entries = new Map<string, PublishedVerse>();
  for (const verseId of Object.keys(plays)) {
    const entry = library.verseById.get(verseId);
    if (entry) entries.set(verseId, entry);
  }
  for (const [slug, position] of selections) {
    const entry = verseAt(library, slug, position);
    if (entry) entries.set(entry.verse.id, entry);
  }
  return [...entries.values()]
    .filter(({ verse, poem }) => verse.ajuz && poem.verificationStatus === 'verified')
    .map(({ verse, poem }) => ({
      id: verse.id,
      firstLetter: verseFirstLetter(verse),
      rhymeLetter: verse.rhymeLetter,
      sadr: verse.sadr,
      ajuz: verse.ajuz,
      sadrNorm: normalizeForSearch(verse.sadr),
      position: verse.position,
      poem: poem.slug,
      poet: poem.poet?.nameAr ?? null,
      attribution: poem.attributionConfidence,
      plays: plays[verse.id] ?? null,
    }));
}

export default async function DuelHelperPage() {
  await connection();
  const groups = groupOpenings(await loadOpenings());
  return (
    <article className="mx-auto w-full max-w-3xl px-2 py-4 sm:px-6 sm:py-8">
      <LetterGuide groups={groups} title={title} />
      <footer className="mt-5 space-y-3 px-2 text-sm leading-loose text-ink-soft">
        <p>
          لكل حرف ستة أبيات من مختارات ديوان. نعرض أوّلًا حتى خمسة من أكثر الأبيات استخدامًا في
          السجالات المكتملة إذا أنشدها لاعبان مختلفان على الأقل. نحتسب الأدوار الصحيحة فقط ونستبعد
          ردود الخصم الافتراضي.
        </p>
        <Link
          href="/library/topics/duels"
          className="font-medium text-rubric underline underline-offset-4"
        >
          تعلّم المساجلة في ستة أبيات
        </Link>
      </footer>
    </article>
  );
}

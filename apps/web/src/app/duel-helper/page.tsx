import { schema } from '@workspace/db';
import { and, count, countDistinct, eq, gte, isNotNull, or } from 'drizzle-orm';
import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import Link from 'next/link';
import { connection } from 'next/server';
import { duelOpenings } from '@/content/duel-openings';
import { getDb } from '@/lib/db';
import { groupOpenings } from '@/lib/duels/openings';
import { visiblePoem } from '@/lib/library';
import { publicMetadata } from '@/lib/seo';
import { LetterGuide } from './letter-guide';

const path = '/duel-helper';
const title = 'بدايات القوافي للمساجلة الشعرية';
export const metadata: Metadata = publicMetadata({
  path,
  title: `${title} من الألف إلى الياء`,
  description:
    'اختر حرف البداية واقرأ ستة أبيات مختارة لكل حرف من حروف الهجاء. انسخ البيت كاملًا، واعرف قائله وحرف الردّ عليه، وتصفّح الأبيات الأكثر استخدامًا في سجالات ديوان.',
});

const { duels, duelParticipants, duelTurns, verses, poems, poets } = schema;
const selections = Object.values(duelOpenings).flat();

const loadOpenings = unstable_cache(
  async () => {
    const db = getDb();
    // Only aggregate verified verse IDs. Never read transcripts or expose players or counts.
    const played = db
      .select({ verseId: duelTurns.verseId, plays: count().as('plays') })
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
      .having(gte(countDistinct(duelParticipants.userId), 2))
      .as('played');

    const rows = await db
      .select({
        id: verses.id,
        firstLetter: verses.firstLetter,
        rhymeLetter: verses.rhymeLetter,
        sadr: verses.sadr,
        ajuz: verses.ajuz,
        sadrNorm: verses.sadrNorm,
        position: verses.position,
        poem: poems.slug,
        poet: poets.nameAr,
        attribution: poems.attributionConfidence,
        plays: played.plays,
      })
      .from(verses)
      .innerJoin(poems, eq(verses.poemId, poems.id))
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .leftJoin(played, eq(played.verseId, verses.id))
      .where(
        and(
          visiblePoem,
          eq(poems.verificationStatus, 'verified'),
          isNotNull(verses.ajuz),
          or(
            isNotNull(played.verseId),
            ...selections.map(([slug, position]) =>
              and(eq(poems.slug, slug), eq(verses.position, position)),
            ),
          ),
        ),
      );
    return groupOpenings(rows);
  },
  ['duel-helper-openings', JSON.stringify(selections)],
  { revalidate: 3600 },
);

export default async function DuelHelperPage() {
  await connection();
  const groups = await loadOpenings();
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
          تعلّم المساجلة في ثلاثة أبيات
        </Link>
      </footer>
    </article>
  );
}

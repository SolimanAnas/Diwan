import { inArray, sql } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { posts, profiles, users } from '../schema';
import { loadRootEnv } from './env';

/*
 * Sample content for the مجلس feed, for local development only.
 *
 *   pnpm db:seed-demo           add four demo readers and a dozen posts (re-runnable)
 *   pnpm db:seed-demo --remove  delete them again
 *
 * Everything is made of fictional readers (ids `demo-*`, handles `demo_*`, emails
 * `*@demo.invalid`). Verse posts quote real, verified corpus verses through the same
 * library link the app uses, so their «موثّق» label always points at a source.
 */

loadRootEnv();
const url = requireDatabaseUrl();
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
  console.error(`Refusing to write demo posts to a non-local database (${host}).`);
  process.exit(1);
}

const DEMO_USERS = [
  { id: 'demo-layla', handle: 'demo_layla', name: 'ليلى الشامي', bio: 'أقرأ الشعر قبل النوم.' },
  {
    id: 'demo-omar',
    handle: 'demo_omar',
    name: 'عمر الحلبي',
    bio: 'أحفظ المعلقات وأنسى المواعيد.',
  },
  { id: 'demo-salma', handle: 'demo_salma', name: 'سلمى القيسي', bio: 'أكتب أحيانًا، وأقرأ دائمًا.' },
  { id: 'demo-yazan', handle: 'demo_yazan', name: 'يزن الحجازي', bio: 'طالب أدب عربي.' },
] as const;

const handle = createDatabase(url, { max: 1, applicationName: 'seed-demo-posts' });
try {
  const { db } = handle;
  const ids = DEMO_USERS.map((u) => u.id);

  // Deleting the users removes their profiles and posts (and the replies tied to them).
  await db.delete(users).where(inArray(users.id, ids));
  if (process.argv.includes('--remove')) {
    console.log('Removed the demo readers and their posts.');
    process.exit(0);
  }

  await db.insert(users).values(
    DEMO_USERS.map((u) => ({
      id: u.id,
      name: u.name,
      email: `${u.handle}@demo.invalid`,
      emailVerified: true,
    })),
  );
  await db
    .insert(profiles)
    .values(
      DEMO_USERS.map((u) => ({ userId: u.id, handle: u.handle, displayName: u.name, bio: u.bio })),
    );

  // Real verified verses from the corpus, two lines each, from different poems.
  const verseRows = (await db.execute(sql`
    SELECT DISTINCT ON (v.poem_id) v.id
    FROM verses v
    JOIN poems p ON p.id = v.poem_id
    WHERE p.verification_status = 'verified'
      AND p.rights_status IN ('public_domain', 'licensed')
      AND v.ajuz IS NOT NULL
      AND char_length(v.sadr) BETWEEN 14 AND 40
      AND char_length(v.ajuz) BETWEEN 14 AND 40
    ORDER BY v.poem_id, random()
    LIMIT 40
  `)) as unknown as { id: string }[];
  if (verseRows.length < 3) {
    console.error('The corpus has no verified verses yet. Run `pnpm db:seed` first.');
    process.exit(1);
  }
  const verseIds = verseRows
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)
    .map((r) => r.id);

  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
  const libraryVerse = (authorId: string, verseId: string, body: string, h: number) => ({
    authorId,
    kind: 'verse' as const,
    verseId,
    body,
    attribution: 'verified' as const,
    matchScore: 1,
    matcherVersion: 'library-link',
    createdAt: hoursAgo(h),
  });
  const thought = (authorId: string, body: string, h: number) => ({
    authorId,
    kind: 'thought' as const,
    body,
    attribution: 'original' as const,
    createdAt: hoursAgo(h),
  });

  const [question] = await db
    .insert(posts)
    .values(thought('demo-layla', 'ما أول قصيدة حفظتموها؟ وهل ما زلتم تذكرونها؟', 5))
    .returning({ id: posts.id });
  const root = question!.id;

  await db.insert(posts).values([
    libraryVerse('demo-layla', verseIds[0]!, 'أعود إلى هذا البيت كلما ضاق بي يوم.', 2),
    thought(
      'demo-omar',
      'القراءة الجهرية تكشف للمرء إيقاع البيت أكثر من القراءة الصامتة. جرّبوا أن تقرؤوا بيتكم المفضل بصوت عالٍ.',
      9,
    ),
    {
      authorId: 'demo-salma',
      kind: 'original' as const,
      poetryLines: [{ sadr: 'وللحرفِ في صمتِ الليالي حكايةٌ', ajuz: 'تُضيءُ إذا ما أظلمَ القلبُ والدربُ' }],
      body: 'من محاولاتي الأولى، وأرحّب بالنقد.',
      attribution: 'original' as const,
      createdAt: hoursAgo(14),
    },
    libraryVerse('demo-yazan', verseIds[1]!, 'مما علق بذاكرتي منذ الثانوية.', 20),
    libraryVerse('demo-omar', verseIds[2]!, 'بيت لا يملّ المرء إعادته.', 30),
    thought('demo-yazan', 'أجمل ما في الشعر القديم أنه يقول الكثير في سطر واحد، ثم يسكت.', 44),
    // Replies in the question's thread.
    {
      ...thought('demo-omar', 'حفظتُ مطلع معلقة امرئ القيس في المدرسة، وما زال يرنّ في أذني.', 4),
      replyToId: root,
      threadRootId: root,
    },
    {
      ...thought('demo-salma', 'نونية ابن زيدون، وأذكر منها أبياتًا كثيرة إلى اليوم.', 3),
      replyToId: root,
      threadRootId: root,
    },
  ]);

  const counted = (await db.execute(
    sql`SELECT count(*)::int AS count FROM posts WHERE author_id LIKE 'demo-%'`,
  )) as unknown as { count: number }[];
  console.log(`Added ${DEMO_USERS.length} demo readers and ${counted[0]?.count ?? 0} posts.`);
} finally {
  await handle.close();
}

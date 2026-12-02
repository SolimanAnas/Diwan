import { normalizeForSearch } from '@workspace/arabic';
import { poemOf, poetOf, type ClientLibrary } from './library';
import type { LocalPost, LocalState } from './store';

/*
 * The مجلس in the static edition. The posts by other people here are samples,
 * built from the library, so the feed has something to read; they are labelled
 * as such everywhere. Real posts, replies and duels with other people are in
 * the full app.
 */

export interface SampleAuthor {
  handle: string;
  displayName: string;
  bio: string;
}

export const SAMPLE_AUTHORS: SampleAuthor[] = [
  { handle: 'warraq_layl', displayName: 'وراق الليل', bio: 'أقرأ ما تيسّر من المعلقات كل مساء.' },
  { handle: 'nadim_alruwah', displayName: 'نديم الرواة', bio: 'جامع أبيات من كل عصر.' },
  { handle: 'bint_alwadi', displayName: 'بنت الوادي', bio: 'أحب الغزل العذري وشعر الصحراء.' },
  { handle: 'qari_almaqam', displayName: 'قارئ المقام', bio: 'أبحث عن البيت الذي يشبه يومي.' },
  { handle: 'saqi_alkalam', displayName: 'ساقي الكلام', bio: 'حفظ وإنشاد وقليل من النظم.' },
  { handle: 'rawiyat_albasra', displayName: 'راوية البصرة', bio: 'طالبة أدب، تحب الحكمة والزهد.' },
];

const THOUGHTS = [
  'كل بيت جميل يترك في الذاكرة بابًا مفتوحًا. أيّ بيت فتح لكم بابًا هذا الأسبوع؟',
  'القافية تشبه الوعد: يعود إليها الشاعر في آخر كل بيت، وننتظرها ونحن نعرف أنها ستأتي.',
  'أجمل ما في الشعر القديم أنه يُقرأ بصوتٍ عالٍ، حتى حين نقرؤه وحدنا.',
  'حاولت أن أحفظ معلقة كاملة هذا الشهر. وصلتُ إلى الخامس والثلاثين، وما زلت أحبها أكثر مما أحفظها.',
  'لا يكفي أن نحب البيت؛ يجب أن نعرف لمن هو. النسبة الصحيحة جزء من احترام الشعر.',
  'جرّبتُ سجال الأبيات مع الخصم الافتراضي: يعلّمك كم من الأبيات تعرف، وكم منها نسيتَ.',
  'من يقرأ المتنبي صباحًا يحمل بيتًا في جيبه طوال النهار.',
  'الغريب أن أبيات الحكمة تبدو أحدث عهدًا من كثير مما كُتب بالأمس.',
];

const REPLIES = [
  'بيت جميل، شكرًا على مشاركته.',
  'من أحب الأبيات إليّ. قرأته أول مرة في المدرسة وما زلت أذكره.',
  'أضيف إليه البيت الذي يليه في القصيدة، فالمعنى يكتمل به.',
  'تذكّرت به بيتًا آخر يجري على الرويّ نفسه.',
];

const HOUR = 3_600_000;

/** A small, repeatable pseudo-random sequence, so the sample feed is the same on every visit. */
function sequence(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export interface PostView {
  id: string;
  kind: LocalPost['kind'];
  body: string | null;
  lines: string[] | null;
  verseId: string | null;
  attribution: LocalPost['attribution'];
  claimedPoet: string | null;
  createdAt: string;
  replyTo: string | null;
  author: { handle: string; displayName: string; sample: boolean };
  likeCount: number;
}

/** The sample posts. The same library always gives the same posts. */
export function buildSamplePosts(library: ClientLibrary, now: Date = new Date()): PostView[] {
  const random = sequence(library.playable.length + 7);
  const base = Math.floor(now.getTime() / HOUR) * HOUR;
  const posts: PostView[] = [];
  let age = 1;
  for (let index = 0; index < 24 && library.playable.length > 0; index += 1) {
    const author = SAMPLE_AUTHORS[index % SAMPLE_AUTHORS.length]!;
    age += 2 + Math.floor(random() * 9);
    const createdAt = new Date(base - age * HOUR).toISOString();
    const id = `sample-${index + 1}`;
    const thought = index % 4 === 3;
    if (thought) {
      posts.push({
        id,
        kind: 'thought',
        body: THOUGHTS[Math.floor(index / 4) % THOUGHTS.length]!,
        lines: null,
        verseId: null,
        attribution: 'original',
        claimedPoet: null,
        createdAt,
        replyTo: null,
        author: { ...author, sample: true },
        likeCount: 2 + Math.floor(random() * 40),
      });
      continue;
    }
    const verse = library.playable[Math.floor(random() * library.playable.length)]!;
    posts.push({
      id,
      kind: 'verse',
      body: index % 3 === 0 ? 'بيت أعود إليه كلما احتجت إلى كلمة تثبّتني.' : null,
      lines: null,
      verseId: verse.id,
      attribution: 'verified',
      claimedPoet: null,
      createdAt,
      replyTo: null,
      author: { ...author, sample: true },
      likeCount: 3 + Math.floor(random() * 90),
    });
    if (index % 5 === 0) {
      const replier = SAMPLE_AUTHORS[(index + 2) % SAMPLE_AUTHORS.length]!;
      posts.push({
        id: `${id}-r1`,
        kind: 'thought',
        body: REPLIES[index % REPLIES.length]!,
        lines: null,
        verseId: null,
        attribution: 'original',
        claimedPoet: null,
        createdAt: new Date(base - (age - 1) * HOUR).toISOString(),
        replyTo: id,
        author: { ...replier, sample: true },
        likeCount: Math.floor(random() * 9),
      });
    }
  }
  return posts;
}

/** Sample posts and this browser's own, newest first. */
export function allPosts(library: ClientLibrary, state: LocalState): PostView[] {
  const profile = state.profile;
  const mine: PostView[] = profile
    ? state.posts.map((post) => ({
        ...post,
        author: { handle: profile.handle, displayName: profile.displayName, sample: false },
        likeCount: state.likes.includes(post.id) ? 1 : 0,
      }))
    : [];
  return [...buildSamplePosts(library), ...mine].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export function describeVerse(library: ClientLibrary, verseId: string | null) {
  const verse = verseId ? library.byId.get(verseId) : undefined;
  if (!verse) return null;
  const poet = poetOf(library, verse);
  const poem = poemOf(library, verse);
  return { verse, poet, poem };
}

export function sameWords(a: string, b: string): boolean {
  return normalizeForSearch(a) === normalizeForSearch(b);
}

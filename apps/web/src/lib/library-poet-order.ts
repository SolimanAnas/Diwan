import { normalizeForSearch } from '@workspace/arabic';
import type { PoetSort } from './library-params';

interface PoetIdentity {
  slug: string;
  nameAr: string;
}

// A small editorial reading list, not reader analytics or a count of imported poems.
// Prefer the canonical curated slug when present; the offline corpus may use another slug
// or a fuller name for the same poet. Match only reviewed, exact normalized aliases.
const FEATURED_POETS = [
  [
    'al-mutanabbi',
    'المتنبي',
    'أبو الطيب المتنبي',
    'أحمد بن الحسين المتنبي',
    'أبو الطيب أحمد بن الحسين المتنبي',
  ],
  ['imru-al-qays', 'امرؤ القيس', 'امرؤ القيس بن حجر', 'امرؤ القيس الكندي'],
  ['ahmad-shawqi', 'أحمد شوقي'],
  ['antara-bin-shaddad', 'عنترة بن شداد', 'عنترة العبسي'],
  ['abu-tammam', 'أبو تمام', 'أبو تمام الطائي'],
  ['abu-nuwas', 'أبو نواس'],
  ['abu-al-alaa-al-maarri', 'أبو العلاء المعري', 'المعري'],
  ['al-khansa', 'الخنساء', 'تماضر بنت عمرو'],
  ['al-buhturi', 'البحتري'],
  ['jarir', 'جرير', 'جرير بن عطية'],
  ['al-farazdaq', 'الفرزدق'],
  ['ibn-zaydun', 'ابن زيدون', 'أبو الوليد بن زيدون'],
  ['abu-al-qasim-al-shabbi', 'أبو القاسم الشابي', 'الشابي'],
  ['hafiz-ibrahim', 'حافظ إبراهيم'],
  ['zuhayr-bin-abi-sulma', 'زهير بن أبي سلمى'],
  ['abu-firas-al-hamdani', 'أبو فراس الحمداني'],
  ['hassan-bin-thabit', 'حسان بن ثابت'],
  ['abu-al-atahiya', 'أبو العتاهية'],
] as const;

const FEATURED_KEYS = FEATURED_POETS.map(([slug, ...names]) => ({
  slug,
  names: new Set(names.map(normalizeForSearch)),
}));
const arabic = new Intl.Collator('ar');

/** Order only the poets actually present in this edition; leave every catalog entry intact. */
export function orderLibraryPoets<T extends PoetIdentity>(
  poets: readonly T[],
  sort: Exclude<PoetSort, 'era'>,
): T[] {
  const alphabetical = [...poets].sort(
    (a, b) => arabic.compare(a.nameAr, b.nameAr) || a.slug.localeCompare(b.slug, 'en'),
  );
  if (sort === 'name') return alphabetical;

  const keys = alphabetical.map((poet) => ({ poet, name: normalizeForSearch(poet.nameAr) }));
  const selected = new Set<T>();
  for (const entry of FEATURED_KEYS) {
    const match =
      keys.find(({ poet }) => poet.slug === entry.slug) ??
      keys.find(({ poet, name }) => !selected.has(poet) && entry.names.has(name));
    if (match) selected.add(match.poet);
  }

  // If source records contain aliases for the same poet, feature one but retain all records.
  return [...selected, ...alphabetical.filter((poet) => !selected.has(poet))];
}

const INITIAL_ORDER = [...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', '#'];

export function groupLibraryPoets<T extends PoetIdentity>(poets: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const poet of orderLibraryPoets(poets, 'name')) {
    const first = normalizeForSearch(poet.nameAr)[0] ?? '#';
    const initial = INITIAL_ORDER.includes(first) ? first : '#';
    const group = groups.get(initial) ?? [];
    group.push(poet);
    groups.set(initial, group);
  }
  return INITIAL_ORDER.flatMap((letter, index) => {
    const entries = groups.get(letter);
    return entries ? [{ letter, index, entries }] : [];
  });
}

export interface PoetFilterOption extends PoetIdentity {
  eraSlug: string | null;
  meterSlugs: string[];
}

export function filterLibraryPoets<T extends PoetFilterOption>(
  poets: readonly T[],
  era: string | null,
  meter: string | null,
  /** A poet to keep even when it does not match, such as one chosen by a shared link. */
  keep: string | null = null,
) {
  return poets.filter(
    (poet) =>
      poet.slug === keep ||
      ((!era || poet.eraSlug === era) && (!meter || poet.meterSlugs?.includes(meter))),
  );
}

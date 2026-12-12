import { readdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { buildGlossaryReviewQueue, type QueuePoem } from '../lib/glossary-review-queue';

interface CorpusPoem {
  key: string;
  slug?: string;
  titleAr: string;
  publish: boolean;
  verification: { status: string };
  verses: QueuePoem['verses'];
}

const { values: args } = parseArgs({
  options: {
    limit: { type: 'string', default: '200' },
    'skip-common': { type: 'string', default: '180' },
    'min-poems': { type: 'string', default: '2' },
    'term-file': { type: 'string' },
  },
});

function number(value: string | undefined, label: string, min: number, max: number) {
  const n = Number(value);
  if (!/^\d+$/u.test(value ?? '') || !Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(`--${label} must be an integer from ${min} to ${max}`);
  }
  return n;
}

const corpusDir = new URL('../../../../packages/db/seed/corpus/', import.meta.url);
const byKey = new Map<string, CorpusPoem>();
for (const name of readdirSync(corpusDir)
  .filter((f) => f.endsWith('.json'))
  .sort()) {
  const data = JSON.parse(readFileSync(new URL(name, corpusDir), 'utf8')) as {
    poems: CorpusPoem[];
  };
  for (const poem of data.poems) byKey.set(poem.key, poem);
}
const poems = [...byKey.values()]
  .filter((p) => p.publish && p.verification.status === 'verified')
  .map((p) => ({ slug: p.slug ?? p.key, titleAr: p.titleAr, verses: p.verses }));
const parsedTerms: unknown =
  args['term-file'] && JSON.parse(readFileSync(args['term-file'], 'utf8'));
if (
  args['term-file'] &&
  (!Array.isArray(parsedTerms) ||
    !parsedTerms.length ||
    !parsedTerms.every((term) => typeof term === 'string' && term.trim()))
) {
  throw new Error('--term-file must contain a nonempty JSON array of words or phrases');
}
const result = buildGlossaryReviewQueue(poems, {
  limit: number(args.limit, 'limit', 1, 5000),
  skipCommon: number(args['skip-common'], 'skip-common', 0, 5000),
  minPoems: number(args['min-poems'], 'min-poems', 1, 5000),
  terms: Array.isArray(parsedTerms) ? parsedTerms : undefined,
});
process.stdout.write(JSON.stringify(result, null, 2) + '\n');

import { selectPoems, type CorpusFile } from '../corpus-import';

type NamedCorpus = { file: string; corpus: CorpusFile };

export function parseImportArgs(args: readonly string[]) {
  const files: string[] = [];
  const only = new Set<string>();
  let dryRun = false;
  for (const arg of args) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg.startsWith('--only=')) {
      const keys = arg
        .slice('--only='.length)
        .split(',')
        .map((key) => key.trim());
      if (keys.some((key) => key === '')) {
        throw new Error('--only requires a comma-separated list of nonempty poem keys.');
      }
      keys.forEach((key) => only.add(key));
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}. Use --only=key1,key2 or --dry-run.`);
    } else {
      files.push(arg);
    }
  }
  if (files.length === 0) throw new Error('Name at least one file from packages/db/seed/corpus.');
  return { files, only: [...only], dryRun };
}

// Resolve the entire selection before handing anything to the importer.
export function planCorpusImport(inputs: readonly NamedCorpus[], only: readonly string[]) {
  if (only.length === 0) return inputs;
  const found = new Map<string, string>();
  const plan = inputs.flatMap(({ file, corpus }) => {
    const here = only.filter((key) => corpus.poems.some((poem) => poem.key === key));
    if (here.length === 0) return [];
    for (const key of here) {
      const previous = found.get(key);
      if (previous !== undefined) {
        throw new Error(`Poem key ${key} appears in more than one input: ${previous}, ${file}`);
      }
      found.set(key, file);
    }
    return [{ file, corpus: selectPoems(corpus, here) }];
  });
  const missing = only.filter((key) => !found.has(key));
  if (missing.length > 0) {
    throw new Error(`Poems not found in the named files: ${missing.join(', ')}`);
  }
  return plan;
}

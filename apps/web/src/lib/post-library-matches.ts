interface LibraryMatchRow {
  textNorm: string;
  poetId: string | null;
  poetName: string | null;
  poetSlug: string | null;
  poemSlug: string;
  poemTitle: string | null;
  position: number;
}

/** Keep an edition for the text, but do not favor one poet when its attribution differs. */
export function summarizeLibraryMatches(rows: readonly LibraryMatchRow[]) {
  const matches = new Map<
    string,
    Omit<LibraryMatchRow, 'textNorm' | 'poetId'> & { disputed: boolean }
  >();
  const firstPoet = new Map<string, string | null>();
  for (const { textNorm, poetId, ...edition } of rows) {
    const prior = matches.get(textNorm);
    if (!prior) {
      firstPoet.set(textNorm, poetId);
      matches.set(textNorm, { ...edition, disputed: false });
    } else if (firstPoet.get(textNorm) !== poetId) {
      prior.disputed = true;
    }
  }
  return matches;
}

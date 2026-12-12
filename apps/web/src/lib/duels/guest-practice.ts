import { finalLetter, firstLetter, normalizeForSearch, splitVerse } from '@workspace/arabic';
import { DEFAULT_RULES, type DuelState, type RecitedVerse } from '@workspace/duel-engine';
import guestVerses from './guest-verses.json';

export const GUEST_RULES = { ...DEFAULT_RULES, maxTurns: 12 };
const normalized = (sadr: string, ajuz: string | null) =>
  normalizeForSearch(ajuz ? `${sadr} ${ajuz}` : sadr);

const verses = guestVerses.map(([poemSlug, poemTitle, poetName, sadr, ajuz, lastLetter], i) => {
  const favorite = {
    poemSlug: poemSlug!,
    poemTitle: poemTitle!,
    poetName: poetName!,
    sadr: sadr!,
    ajuz: ajuz!,
  };
  const verse: RecitedVerse = {
    sadr: favorite.sadr,
    ajuz: favorite.ajuz,
    verseId: `practice-${i}`,
    recognition: 'verified',
    score: 1,
    firstLetter: firstLetter(favorite.sadr)?.letter ?? null,
    lastLetter: lastLetter!,
    keys: [`verse:practice-${i}`, `text:${normalizeForSearch(favorite.sadr)}`],
    audioAssetId: null,
    source: 'library',
  };
  return { favorite, verse };
});

const byText = new Map(verses.map(({ verse }) => [normalized(verse.sadr, verse.ajuz), verse]));
const byId = new Map(verses.map(({ verse, favorite }) => [verse.verseId, favorite]));
export const guestCorpusVerse = (id: string | null) => byId.get(id) ?? null;

export function guestRecitation(text: string): RecitedVerse {
  const { sadr, ajuz } = splitVerse(text.trim());
  const matched = byText.get(normalized(sadr, ajuz));
  if (matched) return { ...matched, source: 'typed' };
  return {
    sadr,
    ajuz,
    verseId: null,
    recognition: 'none',
    score: 0,
    firstLetter: firstLetter(sadr)?.letter ?? null,
    lastLetter: finalLetter(ajuz ?? sadr),
    keys: [`text:${normalizeForSearch(sadr)}`],
    audioAssetId: null,
    source: 'typed',
  };
}

export function guestAnswer(state: DuelState, random = Math.random): RecitedVerse | null {
  const required = state.turn?.requiredLetter;
  const played = new Set(state.usedKeys);
  const candidates = verses.filter(
    ({ verse }) =>
      (!required || verse.firstLetter === required) &&
      verse.lastLetter !== required &&
      verse.keys.every((key) => !played.has(key)),
  );
  const pool =
    candidates.length > 0
      ? candidates
      : verses.filter(
          ({ verse }) =>
            (!required || verse.firstLetter === required) &&
            verse.keys.every((key) => !played.has(key)),
        );
  return pool[Math.floor(random() * pool.length)]?.verse ?? null;
}

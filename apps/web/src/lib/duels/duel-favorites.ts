'use client';

import { normalizeForSearch } from '@workspace/arabic';
import { useSyncExternalStore } from 'react';

export interface DuelFavorite {
  poemSlug: string;
  poemTitle: string | null;
  poetName: string | null;
  sadr: string;
  ajuz: string | null;
}

const KEY = 'diwan:duel-favorites:v1';
const CHANGE = 'diwan:duel-favorites-changed';
const EMPTY: DuelFavorite[] = [];
let lastRaw: string | null | undefined;
let lastSnapshot = EMPTY;

export function duelFavoriteKey(verse: DuelFavorite) {
  return JSON.stringify([
    verse.poemSlug,
    normalizeForSearch(verse.sadr),
    normalizeForSearch(verse.ajuz ?? ''),
  ]);
}

function isFavorite(value: unknown): value is DuelFavorite {
  if (typeof value !== 'object' || !value) return false;
  const item = value as Record<keyof DuelFavorite, unknown>;
  return (
    typeof item.poemSlug === 'string' &&
    Boolean(item.poemSlug) &&
    typeof item.sadr === 'string' &&
    Boolean(item.sadr) &&
    (item.ajuz === null || typeof item.ajuz === 'string') &&
    (item.poemTitle === null || typeof item.poemTitle === 'string') &&
    (item.poetName === null || typeof item.poetName === 'string')
  );
}

function snapshot() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === lastRaw) return lastSnapshot;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    lastSnapshot = Array.isArray(parsed) ? parsed.filter(isFavorite) : EMPTY;
    lastRaw = raw;
    return lastSnapshot;
  } catch {
    return EMPTY;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  window.addEventListener(CHANGE, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useDuelFavorites() {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Keep public corpus text only, never a duel ID, player, recording or private transcription. */
export function toggleDuelFavorite(verse: DuelFavorite) {
  try {
    const items = snapshot();
    const key = duelFavoriteKey(verse);
    const remaining = items.filter((item) => duelFavoriteKey(item) !== key);
    const { poemSlug, poemTitle, poetName, sadr, ajuz } = verse;
    localStorage.setItem(
      KEY,
      JSON.stringify(
        remaining.length === items.length
          ? [{ poemSlug, poemTitle, poetName, sadr, ajuz }, ...remaining]
          : remaining,
      ),
    );
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch {
    return false;
  }
}

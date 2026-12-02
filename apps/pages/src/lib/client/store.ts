'use client';

import type { DuelRules, DuelState } from '@workspace/duel-engine';
import { useSyncExternalStore } from 'react';
import type { BotLevel } from './duel-meta';

/*
 * The browser is the account. Everything that the full app keeps on a server
 * (profile, posts, follows, saved items, duels, rating) is kept here, in this
 * browser's localStorage, so the static edition needs no server. It is private
 * to this device and never sent anywhere. Clearing site data erases it.
 */

export interface LocalProfile {
  displayName: string;
  handle: string;
  bio: string;
  joinedAt: string;
}

export interface LocalPost {
  id: string;
  kind: 'verse' | 'poem' | 'original' | 'thought';
  body: string | null;
  /** Hemistich pairs or lines as typed, for poems and original verse. */
  lines: string[] | null;
  /** The library verse this was matched to (a typed verse only). */
  verseId: string | null;
  attribution: 'verified' | 'likely' | 'unverified' | 'original';
  claimedPoet: string | null;
  createdAt: string;
  replyTo: string | null;
}

export interface StoredDuel {
  id: string;
  createdAt: string;
  botLevel: BotLevel;
  rules: DuelRules;
  state: DuelState;
  /** Set once the result has been counted in the career. */
  settled: boolean;
  progression: {
    ratingBefore: number;
    ratingAfter: number;
    ratingDelta: number;
    xpEarned: number;
  } | null;
}

export interface Career {
  rating: number;
  xp: number;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  bestStreak: number;
}

export interface LocalState {
  v: 1;
  profile: LocalProfile | null;
  posts: LocalPost[];
  likes: string[];
  saves: string[];
  follows: string[];
  mine: { verses: string[]; poems: string[]; poets: string[] };
  career: Career;
  duels: Record<string, StoredDuel>;
  daily: { lastSolvedDay: string | null; streak: number; choice: string | null };
}

export const EMPTY_STATE: LocalState = {
  v: 1,
  profile: null,
  posts: [],
  likes: [],
  saves: [],
  follows: [],
  mine: { verses: [], poems: [], poets: [] },
  career: {
    rating: 1000,
    xp: 0,
    played: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
    bestStreak: 0,
  },
  duels: {},
  daily: { lastSolvedDay: null, streak: 0, choice: null },
};

const KEY = 'diwan.local.v1';
const listeners = new Set<() => void>();
let memory: string | null = null;
let cachedRaw: string | null | undefined;
let cached: LocalState = EMPTY_STATE;

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

function parse(raw: string | null): LocalState {
  if (!raw) return EMPTY_STATE;
  try {
    const value = JSON.parse(raw) as Partial<LocalState>;
    return {
      ...EMPTY_STATE,
      ...value,
      mine: { ...EMPTY_STATE.mine, ...value.mine },
      career: { ...EMPTY_STATE.career, ...value.career },
      daily: { ...EMPTY_STATE.daily, ...value.daily },
      v: 1,
    };
  } catch {
    return EMPTY_STATE;
  }
}

/** The current state. The same object is returned until the stored text changes. */
export function getState(): LocalState {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

export function updateState(change: (state: LocalState) => LocalState): void {
  const next = change(getState());
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    memory = raw;
  }
  cachedRaw = raw;
  cached = next;
  listeners.forEach((listener) => listener());
}

export function resetState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    memory = null;
  }
  cachedRaw = null;
  cached = EMPTY_STATE;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** The browser's account and data. Empty during prerender and before hydration. */
export function useLocalState(): LocalState {
  return useSyncExternalStore(subscribe, getState, () => EMPTY_STATE);
}

/* ---- small helpers ---- */

export function toggle(list: readonly string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function newId(prefix: string): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}-${Date.now().toString(36)}${random[0]!.toString(36)}`;
}

const HANDLE = /^[a-z0-9_]{3,20}$/u;

export function checkHandle(handle: string): string | null {
  if (!HANDLE.test(handle)) return 'من 3 إلى 20 حرفًا: حروف إنجليزية صغيرة وأرقام و«_».';
  return null;
}

/**
 * Unfinished posts kept on this device, so a closed tab or a lost connection does not
 * cost a reader what they were writing. One draft per place (a new post, a reply to a
 * given post, a post into a group); emptied on publish and on sign-out.
 */

const PREFIX = 'diwan:draft:';
/** A draft older than this is dropped rather than offered back. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type DraftKind = 'verse' | 'original' | 'thought';

export interface Draft {
  kind: DraftKind;
  body: string;
  caption: string;
  claimedPoet: string;
  lines: { sadr: string; ajuz: string }[];
  savedAt: number;
}

const KINDS: readonly DraftKind[] = ['verse', 'original', 'thought'];

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** True when the draft holds anything worth offering back. */
export function hasContent(draft: Omit<Draft, 'savedAt'>): boolean {
  return Boolean(
    draft.body.trim() ||
    draft.caption.trim() ||
    draft.claimedPoet.trim() ||
    draft.lines.some((line) => line.sadr.trim() || line.ajuz.trim()),
  );
}

/** Reads a draft back, or null when there is none, it is stale or it is malformed. */
export function parseDraft(raw: string | null, now = Date.now()): Draft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Draft>;
    if (!value || !KINDS.includes(value.kind as DraftKind)) return null;
    if (typeof value.savedAt !== 'number' || now - value.savedAt > MAX_AGE_MS) return null;
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
    const lines = Array.isArray(value.lines)
      ? value.lines.slice(0, 60).map((line) => ({
          sadr: text((line as { sadr?: unknown })?.sadr, 300),
          ajuz: text((line as { ajuz?: unknown })?.ajuz, 300),
        }))
      : [];
    const draft: Draft = {
      kind: value.kind as DraftKind,
      body: text(value.body, 4000),
      caption: text(value.caption, 4000),
      claimedPoet: text(value.claimedPoet, 80),
      lines,
      savedAt: value.savedAt,
    };
    return hasContent(draft) ? draft : null;
  } catch {
    return null;
  }
}

export function loadDraft(scope: string): Draft | null {
  const store = storage();
  const draft = parseDraft(store?.getItem(PREFIX + scope) ?? null);
  if (!draft) store?.removeItem(PREFIX + scope);
  return draft;
}

export function saveDraft(scope: string, draft: Omit<Draft, 'savedAt'>): void {
  const store = storage();
  if (!store) return;
  try {
    if (hasContent(draft)) {
      store.setItem(PREFIX + scope, JSON.stringify({ ...draft, savedAt: Date.now() }));
    } else {
      store.removeItem(PREFIX + scope);
    }
  } catch {
    // Storage full or blocked: the draft simply is not kept.
  }
}

export function clearDraft(scope: string): void {
  storage()?.removeItem(PREFIX + scope);
}

/** Forgets every draft on this device (sign-out). */
export function clearAllDrafts(): void {
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}

/** Reads what the composer form holds now into a draft. */
export function draftFromForm(form: HTMLFormElement): Omit<Draft, 'savedAt'> {
  const data = new FormData(form);
  const value = (name: string) => {
    const entry = data.get(name);
    return typeof entry === 'string' ? entry : '';
  };
  let lines: { sadr: string; ajuz: string }[] = [];
  try {
    const parsed = JSON.parse(value('lines') || '[]') as { sadr?: string; ajuz?: string | null }[];
    lines = parsed.map((line) => ({ sadr: line.sadr ?? '', ajuz: line.ajuz ?? '' }));
  } catch {
    lines = [];
  }
  const kind = value('kind');
  return {
    kind: KINDS.includes(kind as DraftKind) ? (kind as DraftKind) : 'thought',
    body: value('body'),
    caption: value('caption'),
    claimedPoet: value('claimedPoet'),
    lines,
  };
}

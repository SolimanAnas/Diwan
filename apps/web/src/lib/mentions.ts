/**
 * Mentions in post text: `@handle`, where a handle is 3–20 of a–z, 0–9 and _ (see
 * HANDLE_PATTERN). Typed capitals still match, as handles are stored in lower case. An @ right
 * after a Latin letter, digit, dot or slash is not a mention (an email address, a link); after
 * an Arabic letter it is, since و and ف join the next word («و@layla»).
 */

/** At most this many readers are notified from one post; later mentions still link. */
export const MAX_MENTIONS = 10;

const MENTION_RE = /(?<![a-z0-9_@./])@([a-z0-9_]{3,20})(?![a-z0-9_])/giu;

export type MentionPart = { type: 'text'; text: string } | { type: 'mention'; handle: string };

/** Split text into plain runs and mentions, keeping every character. */
export function splitMentions(text: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION_RE)) {
    const start = match.index;
    if (start > last) parts.push({ type: 'text', text: text.slice(last, start) });
    parts.push({ type: 'mention', handle: match[1]!.toLowerCase() });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
  return parts;
}

/** The distinct handles mentioned in `text`, in order of first appearance, at most MAX_MENTIONS. */
export function extractMentions(text: string | null | undefined): string[] {
  if (!text) return [];
  const handles = new Set<string>();
  for (const part of splitMentions(text)) {
    if (part.type === 'mention') handles.add(part.handle);
    if (handles.size === MAX_MENTIONS) break;
  }
  return [...handles];
}

/** The handle being typed just before `caret` (after an @), or null: for suggestions. */
export function mentionAt(text: string, caret: number): { query: string; start: number } | null {
  const match = /(?<![a-z0-9_@./])@([a-z0-9_]{0,20})$/iu.exec(text.slice(0, caret));
  if (!match) return null;
  return { query: match[1]!.toLowerCase(), start: match.index };
}

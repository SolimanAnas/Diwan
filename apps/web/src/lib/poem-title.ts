const PLACEHOLDER = 'قصيدة بلا عنوان';

/**
 * What to call a poem: its title, or, when it has none (or only the old placeholder), its
 * opening hemistich (مطلع القصيدة), trimmed to a readable length.
 */
export function poemDisplayTitle(
  titleAr: string | null | undefined,
  firstSadr?: string | null,
  maxChars = 48,
): string {
  const title = titleAr?.trim();
  if (title && title !== PLACEHOLDER) return title;
  const opening = firstSadr?.replace(/\s+/gu, ' ').trim();
  if (!opening) return 'قصيدة';
  if (opening.length <= maxChars) return opening;
  const cut = opening.slice(0, maxChars);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 12))}…`;
}

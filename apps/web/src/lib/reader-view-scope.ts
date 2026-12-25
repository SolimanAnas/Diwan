/** Account-scoped client data must never cross an identity or onboarding transition. */
export function readerViewScope(
  userId: string | null,
  pending: boolean,
  onboarding = false,
): string {
  if (pending) return 'pending';
  return userId ? `account:${userId}:${onboarding ? 'onboarding' : 'ready'}` : 'guest';
}

/**
 * Whether this browser is known to hold no account. better-auth reports a guest as pending on every
 * later session check (returning to the tab starts one), so a guest stays a guest until an account
 * appears. An account is never carried over this way.
 */
export function isKnownGuest(before: boolean, userId: string | null, pending: boolean): boolean {
  return userId === null && (before || !pending);
}

export function scopedReaderValue<T extends { scope: string }>(
  value: T | null,
  scope: string,
): T | null {
  return value?.scope === scope ? value : null;
}

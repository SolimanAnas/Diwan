/** Account-scoped client data must never cross an identity or onboarding transition. */
export function readerViewScope(
  userId: string | null,
  pending: boolean,
  onboarding = false,
): string {
  if (pending) return 'pending';
  return userId ? `account:${userId}:${onboarding ? 'onboarding' : 'ready'}` : 'guest';
}

export function scopedReaderValue<T extends { scope: string }>(
  value: T | null,
  scope: string,
): T | null {
  return value?.scope === scope ? value : null;
}

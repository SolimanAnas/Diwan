/**
 * Where a person's profile picture is served from, or null when they have none.
 * The version in the query string changes whenever the photo does, so the browser
 * can keep each version for good.
 */
export function avatarUrlFor(
  userId: string,
  updatedAt: Date | string | number | null | undefined,
): string | null {
  if (updatedAt === null || updatedAt === undefined) return null;
  const version = updatedAt instanceof Date ? updatedAt.getTime() : new Date(updatedAt).getTime();
  return `/api/avatars/${encodeURIComponent(userId)}?v=${version}`;
}

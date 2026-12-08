import 'server-only';
import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { getAuth } from './auth';
import { getDb } from './db';

export interface Viewer {
  readonly user: {
    id: string;
    email: string;
    name: string;
    image: string | null;
    role: 'user' | 'moderator' | 'admin';
  };
  readonly profile: {
    handle: string;
    displayName: string;
    bio: string | null;
    avatarUpdatedAt?: Date | null;
  } | null;
}

function toRole(value: unknown): Viewer['user']['role'] {
  return value === 'moderator' || value === 'admin' ? value : 'user';
}

/** The signed-in user and their profile, or null. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Read the request first: it marks the page dynamic before any configuration is touched.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;

  const [profile] = await getDb()
    .select({
      handle: schema.profiles.handle,
      displayName: schema.profiles.displayName,
      bio: schema.profiles.bio,
      avatarUpdatedAt: schema.profiles.avatarUpdatedAt,
    })
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, session.user.id))
    .limit(1);

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      image: session.user.image ?? null,
      role: toRole((session.user as { role?: unknown }).role),
    },
    profile: profile ?? null,
  };
});

/** Only accept same-site relative paths as post-sign-in destinations. */
export function safeNextPath(value: string | string[] | undefined | null): string | null {
  const next = Array.isArray(value) ? value[0] : value;
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return null;
  return next;
}

/** Require a signed-in user; otherwise send them to sign in and back here. */
export async function requireUser(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
  return viewer;
}

/** Require a signed-in user who has finished onboarding. */
export async function requireProfile(
  returnTo: string,
): Promise<Viewer & { profile: NonNullable<Viewer['profile']> }> {
  const viewer = await requireUser(returnTo);
  if (!viewer.profile) redirect(`/onboarding?next=${encodeURIComponent(returnTo)}`);
  return viewer as Viewer & { profile: NonNullable<Viewer['profile']> };
}

/** Moderators and admins only; anyone else gets a plain 404 (the page's existence is not revealed). */
export async function requireModerator(): Promise<
  Viewer & { profile: NonNullable<Viewer['profile']> }
> {
  const viewer = await getViewer();
  if (!viewer?.profile || viewer.user.role === 'user') notFound();
  return viewer as Viewer & { profile: NonNullable<Viewer['profile']> };
}

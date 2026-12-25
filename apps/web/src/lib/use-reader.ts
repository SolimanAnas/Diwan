'use client';

import { useState } from 'react';
import { authClient } from './auth-client';
import { isKnownGuest } from './reader-view-scope';

/** Who is reading. Pending only until the first answer, not on each later session check. */
export function useReader(): { userId: string | null; isPending: boolean } {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const [guest, setGuest] = useState(false);
  const knownGuest = isKnownGuest(guest, userId, isPending);
  if (knownGuest !== guest) setGuest(knownGuest);
  return { userId, isPending: isPending && !knownGuest };
}

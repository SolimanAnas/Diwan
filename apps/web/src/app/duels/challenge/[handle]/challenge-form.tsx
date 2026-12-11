'use client';

import { NewDuelForm } from '../../(lobby)/new-duel-form';

/** The duel form, fixed to a friend and carrying the reader being challenged. */
export function ChallengeForm({ handle, displayName }: { handle: string; displayName: string }) {
  return (
    <NewDuelForm
      opponent="friend"
      onOpponentChange={() => {}}
      challenge={{ handle, displayName }}
    />
  );
}

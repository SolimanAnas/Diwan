import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { OfflineSnapshot } from '@/components/offline-snapshot';
import { expireInvites, tickDuel } from '@/lib/duels/service';
import { getDuelView, pendingInviteFor } from '@/lib/duels/view';
import { serverEnv } from '@/lib/env';
import { UUID_RE } from '@/lib/http';
import { requireProfile } from '@/lib/viewer';
import { DuelRoom } from './duel-room';

export const metadata: Metadata = { title: 'سجال', robots: { index: false } };

export default async function DuelPage({ params }: PageProps<'/duels/[id]'>) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const viewer = await requireProfile(`/duels/${id}`);

  let view = await getDuelView(id, viewer.user.id);
  if (!view) {
    // A challenge sent to this reader: they answer it on the invitation page.
    const code = await pendingInviteFor(id, viewer.user.id);
    if (code) redirect(`/duels/join/${code}`);
    notFound();
  }
  if (
    view.status === 'lobby' &&
    view.invite &&
    Date.parse(view.invite.expiresAt) <= Date.parse(view.serverNow)
  ) {
    await expireInvites();
    view = (await getDuelView(id, viewer.user.id)) ?? view;
  }
  if (view.status === 'active') {
    // Settle anything that expired while nobody was watching.
    await tickDuel(id);
    view = (await getDuelView(id, viewer.user.id)) ?? view;
  }

  const inviteUrl = view.inviteCode
    ? new URL(`/duels/join/${view.inviteCode}`, serverEnv().APP_URL).toString()
    : null;
  // A finished duel is kept on this device (without recordings) to review offline.
  const finished = view.status === 'finished' || view.status === 'abandoned';
  const snapshot = finished
    ? {
        id: view.id,
        mode: view.mode,
        status: view.status,
        viewerSeat: view.viewerSeat,
        players: view.players,
        result: view.result,
        progression: view.progression,
        history: view.history.map((turn) => ({
          ...turn,
          verse: turn.verse ? { ...turn.verse, audioUrl: null } : null,
        })),
      }
    : null;
  return (
    <>
      {snapshot ? (
        <OfflineSnapshot userId={viewer.user.id} snapshotKey={`duel:${id}`} data={snapshot} />
      ) : null}
      <DuelRoom initial={view} inviteUrl={inviteUrl} />
    </>
  );
}

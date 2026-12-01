import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { tickDuel } from '@/lib/duels/service';
import { getDuelView } from '@/lib/duels/view';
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
  if (!view) notFound();
  if (view.status === 'active') {
    // Settle anything that expired while nobody was watching.
    await tickDuel(id);
    view = (await getDuelView(id, viewer.user.id)) ?? view;
  }

  const inviteUrl = view.inviteCode
    ? new URL(`/duels/join/${view.inviteCode}`, serverEnv().APP_URL).toString()
    : null;
  return <DuelRoom initial={view} inviteUrl={inviteUrl} />;
}

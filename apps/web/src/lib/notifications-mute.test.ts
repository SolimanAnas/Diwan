import { describe, expect, it, vi } from 'vitest';
import { notifyInTransaction, type NewNotification } from './notifications';

vi.mock('./db', () => ({ getDb: vi.fn() }));

type Tx = Parameters<typeof notifyInTransaction>[0];

/** A transaction where `recipient` muted `muted-actor`, recording every inserted row. */
function fakeTx(mutedRows = [{ muterId: 'recipient', mutedId: 'muted-actor' }]) {
  const inserted: unknown[] = [];
  const select = vi.fn(() => ({ from: () => ({ where: async () => mutedRows }) }));
  const tx = {
    select,
    insert: () => ({
      values: (row: unknown) => {
        inserted.push(row);
        return { onConflictDoUpdate: async () => undefined, then: (ok: () => void) => ok() };
      },
    }),
  };
  return { tx: tx as unknown as Tx, inserted, select };
}

const like = (actorId: string): NewNotification => ({
  recipientId: 'recipient',
  actorId,
  kind: 'like',
  postId: '00000000-0000-4000-8000-000000000001',
  groupKey: 'like:post',
});

describe('notifications and mutes', () => {
  it('drops likes, replies and follows from a muted reader', async () => {
    const { tx, inserted } = fakeTx();
    await notifyInTransaction(tx, [
      like('muted-actor'),
      { recipientId: 'recipient', actorId: 'muted-actor', kind: 'reply' },
      { recipientId: 'recipient', actorId: 'muted-actor', kind: 'follow', groupKey: 'follow:x' },
    ]);
    expect(inserted).toEqual([]);
  });

  it('still delivers social notifications from everyone else', async () => {
    const { tx, inserted } = fakeTx();
    await notifyInTransaction(tx, [like('friend')]);
    expect(inserted).toHaveLength(1);
  });

  it('never silences duel notifications, so a match does not stall', async () => {
    const { tx, inserted } = fakeTx();
    await notifyInTransaction(tx, [
      { recipientId: 'recipient', actorId: 'muted-actor', kind: 'duel_result' },
    ]);
    expect(inserted).toHaveLength(1);
  });

  it('skips the mute lookup when nothing can be muted', async () => {
    const { tx, select } = fakeTx();
    await notifyInTransaction(tx, [{ recipientId: 'recipient', actorId: null, kind: 'frame' }]);
    expect(select).not.toHaveBeenCalled();
  });
});

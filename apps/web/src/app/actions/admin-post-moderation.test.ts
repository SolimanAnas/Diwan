import { beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@workspace/db';
import { moderatePostDirectly } from './moderation';
import { ATTRIBUTION_EVENTS } from '@/lib/moderation-attribution';

const spies = vi.hoisted(() => ({
  viewer: vi.fn(),
  db: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock('@/lib/viewer', () => ({ getViewer: spies.viewer }));
vi.mock('@/lib/db', () => ({ getDb: spies.db }));
vi.mock('@/lib/suspensions', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: spies.revalidate }));

const id = '00000000-0000-4000-8000-000000000001';
const actorId = 'admin-test';

function request(intent: string, note = 'مراجعة تجريبية') {
  const data = new FormData();
  data.set('id', id);
  data.set('intent', intent);
  data.set('note', note);
  return data;
}

function fakeDb(found = true, latest?: { action: string; publicCorrection: string | null }) {
  const row = found ? [{ id }] : [];
  const values = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn().mockReturnValue({
    where: () => ({ returning: async () => row }),
  });
  const tx = {
    update: vi.fn().mockReturnValue({ set }),
    insert: vi.fn().mockReturnValue({ values }),
    select: () => ({
      from: () => ({
        where: () => ({
          for: async () => row,
          orderBy: () => ({ limit: async () => (latest ? [latest] : []) }),
        }),
      }),
    }),
  };
  spies.db.mockReturnValue({ transaction: (run: (arg: typeof tx) => Promise<unknown>) => run(tx) });
  return { ...tx, values, set };
}

beforeEach(() => {
  vi.resetAllMocks();
  spies.viewer.mockResolvedValue({ user: { id: actorId, role: 'admin' }, profile: {} });
});

describe('direct post moderation', () => {
  it.each(['user', 'moderator'] as const)('rejects a %s without touching storage', async (role) => {
    spies.viewer.mockResolvedValue({ user: { id: 'reader', role }, profile: {} });
    expect((await moderatePostDirectly(request('hide_post'))).status).toBe('error');
    expect(spies.db).not.toHaveBeenCalled();
  });

  it('rejects a missing profile, blank reason, and permanent deletion', async () => {
    spies.viewer.mockResolvedValueOnce({ user: { id: actorId, role: 'admin' }, profile: null });
    expect((await moderatePostDirectly(request('hide_post'))).status).toBe('error');
    expect((await moderatePostDirectly(request('hide_post', '   '))).status).toBe('error');
    expect((await moderatePostDirectly(request('delete_post'))).status).toBe('error');
    expect(spies.db).not.toHaveBeenCalled();
  });

  it.each([
    ['hide_post', 'hidden', 'post.hide'],
    ['restore_post', 'visible', 'post.restore'],
  ] as const)(
    'updates state and audits %s without changing the post text',
    async (intent, state, action) => {
      const { update, set, insert, values } = fakeDb();
      expect(await moderatePostDirectly(request(intent))).toEqual({ status: 'done' });
      expect(update).toHaveBeenCalledWith(schema.posts);
      expect(set).toHaveBeenCalledWith({ moderationState: state });
      expect(insert).toHaveBeenCalledWith(schema.moderationActions);
      expect(insert).toHaveBeenCalledWith(schema.auditEvents);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({ actorId, action, targetId: id }),
      );
    },
  );

  it('does not audit or refresh a post that failed the state guard', async () => {
    const { insert } = fakeDb(false);
    expect((await moderatePostDirectly(request('restore_post'))).status).toBe('error');
    expect(insert).not.toHaveBeenCalled();
    expect(spies.revalidate).not.toHaveBeenCalled();
  });

  it('stores the public correction separately and leaves the original post untouched', async () => {
    const { update, insert, values } = fakeDb();
    expect(
      await moderatePostDirectly(request('correct_attribution', 'الصواب في نسبة البيت كذا.')),
    ).toEqual({ status: 'done' });
    expect(update).not.toHaveBeenCalled();
    expect(insert).toHaveBeenCalledExactlyOnceWith(schema.auditEvents);
    expect(values).toHaveBeenCalledWith({
      actorId,
      targetType: 'post',
      targetId: id,
      action: 'post.attribution_correction',
      metadata: { publicCorrection: 'الصواب في نسبة البيت كذا.' },
    });
  });
  it('withdraws the displayed correction with a private audit reason and no post change', async () => {
    const shown = 'الصواب في نسبة البيت كذا.';
    const { update, insert, values } = fakeDb(true, {
      action: ATTRIBUTION_EVENTS.correct,
      publicCorrection: shown,
    });
    const data = request('withdraw_attribution_correction', 'السبب للإدارة فقط.');
    data.set('shownCorrection', shown);
    expect(await moderatePostDirectly(data)).toEqual({ status: 'done' });
    expect(update).not.toHaveBeenCalled();
    expect(insert).toHaveBeenCalledExactlyOnceWith(schema.auditEvents);
    expect(values).toHaveBeenCalledWith({
      actorId,
      targetType: 'post',
      targetId: id,
      action: ATTRIBUTION_EVENTS.withdraw,
      metadata: { note: 'السبب للإدارة فقط.' },
    });
  });

  it.each([
    { action: ATTRIBUTION_EVENTS.withdraw, publicCorrection: null },
    { action: ATTRIBUTION_EVENTS.correct, publicCorrection: 'تصحيح أحدث' },
    undefined,
  ])(
    'does not withdraw a missing, outdated, or already withdrawn correction (%j)',
    async (latest) => {
      const { insert } = fakeDb(true, latest);
      const data = request('withdraw_attribution_correction');
      data.set('shownCorrection', 'التصحيح الذي كان ظاهرًا');
      expect((await moderatePostDirectly(data)).status).toBe('error');
      expect(insert).not.toHaveBeenCalled();
      expect(spies.revalidate).not.toHaveBeenCalled();
    },
  );
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { schema } from '@workspace/db';
import { moderatePostDirectly, searchPostAttributionSources } from './moderation';
import { ATTRIBUTION_EVENTS, parseAttributionSource } from '@/lib/moderation-attribution';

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

const candidateId = '00000000-0000-4000-8000-000000000002';
function fakeDb(
  found = true,
  latest?: { action: string; publicCorrection: string | null; sourceVerseId?: string },
  candidateSadr = 'لولا الحياء',
) {
  const row = found
    ? [{ id, kind: 'verse', lines: [{ sadr: 'لَوْلا الحياء', ajuz: 'ولزرت قبرك' }], verseId: null }]
    : [];
  const values = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn().mockReturnValue({
    where: () => ({ returning: async () => row }),
  });
  const tx = {
    update: vi.fn().mockReturnValue({ set }),
    insert: vi.fn().mockReturnValue({ values }),
    select: () => ({
      from: () => ({
        innerJoin: () => ({
          where: () => ({
            limit: async () => [{ id: candidateId, sadr: candidateSadr, ajuz: 'ولزرت قبرك' }],
          }),
        }),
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

  it('keeps source search admin-only and does not touch storage for invalid IDs', async () => {
    spies.viewer.mockResolvedValueOnce({ user: { id: 'reader', role: 'moderator' }, profile: {} });
    expect(await searchPostAttributionSources(id)).toEqual([]);
    expect(await searchPostAttributionSources('invalid')).toEqual([]);
    expect(spies.db).not.toHaveBeenCalled();
  });

  it('searches the stored post before returning source choices', async () => {
    const result = [
      { id: candidateId, poet: 'جرير', title: 'البيت', sadr: 'لولا الحياء', ajuz: null },
    ];
    const lookup = vi.fn().mockResolvedValue(result);
    spies.db.mockReturnValue({
      select: () => ({
        from: () => ({
          leftJoin: () => ({
            where: () => ({
              limit: async () => [
                { lines: [{ sadr: 'لولا الحياء', ajuz: null }], sadr: null, ajuz: null },
              ],
            }),
          }),
        }),
      }),
      selectDistinctOn: () => ({
        from: () => ({
          innerJoin: () => ({
            leftJoin: () => ({
              where: () => ({ orderBy: () => ({ limit: lookup }) }),
            }),
          }),
        }),
      }),
    });
    expect(await searchPostAttributionSources(id)).toEqual(result);
    expect(lookup).toHaveBeenCalledWith(40);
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
  it('records a matching Library source instead of changing the author’s post', async () => {
    const { update, values } = fakeDb();
    const data = request('correct_attribution');
    data.set('sourceLink', '/poems/a-poem#v1');
    expect(await moderatePostDirectly(data)).toEqual({ status: 'done' });
    expect(update).not.toHaveBeenCalled();
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ATTRIBUTION_EVENTS.correct,
        metadata: { note: 'مراجعة تجريبية', sourceVerseId: candidateId },
      }),
    );
  });

  it('does not accept an external URL or attach a different verse', async () => {
    const { insert } = fakeDb(true, undefined, 'لو اختلف نص البيت');
    const data = request('correct_attribution');
    data.set('sourceLink', 'https://example.org/poems/a-poem#v1');
    expect((await moderatePostDirectly(data)).status).toBe('error');
    expect(spies.db).not.toHaveBeenCalled();
    data.set('sourceLink', '/poems/a-poem#v1');
    expect((await moderatePostDirectly(data)).status).toBe('error');
    expect(insert).not.toHaveBeenCalled();
  });

  it('accepts a Diwan verse link but requires an exact verse anchor on poem URLs', () => {
    expect(parseAttributionSource(`https://diwanlibrary.com/verses/${candidateId}`)).toEqual({
      verseId: candidateId,
    });
    expect(parseAttributionSource('/poems/a-poem')).toBeNull();
    expect(parseAttributionSource('//evil.example/poems/a-poem#v1')).toBeNull();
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

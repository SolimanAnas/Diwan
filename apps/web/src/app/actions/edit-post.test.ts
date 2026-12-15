import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ATTRIBUTION_EVENTS } from '@/lib/moderation-attribution';
import { editPost } from './posts';

const spies = vi.hoisted(() => ({
  db: vi.fn(),
  match: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@/lib/viewer', () => ({
  getViewer: async () => ({ user: { id: 'author' }, profile: {} }),
}));
vi.mock('@/lib/db', () => ({ getDb: spies.db }));
vi.mock('@/lib/suspensions', () => ({ activeSuspension: async () => null }));
vi.mock('@/lib/action-limits', () => ({ withinActionLimit: async () => true }));
vi.mock('@/lib/attribution', () => ({ suggestAttribution: spies.match }));
vi.mock('@/lib/mentions-server', () => ({ notifyMentions: spies.notify }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const id = '00000000-0000-4000-8000-000000000001';
const line = { sadr: 'يا ليلة طال فيها السهد والسهر', ajuz: 'حتى تمنيت أن يأتي بها القمر' };

function request(lines?: unknown) {
  const form = new FormData();
  form.set('body', 'تعليق محرّر');
  if (lines !== undefined) form.set('lines', JSON.stringify(lines));
  return form;
}

function fakeDb({ kind = 'verse', current = true, event = '' } = {}) {
  const set = vi.fn().mockReturnValue({ where: async () => undefined });
  const tx = {
    select: () => ({
      from: () => ({
        where: () => ({
          for: async () => (current ? [{ id }] : []),
          orderBy: () => ({ limit: async () => (event ? [{ action: event }] : []) }),
        }),
      }),
    }),
    update: () => ({ set }),
  };
  spies.db.mockReturnValue({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [
            { id, kind, threadRootId: null, attribution: 'verified', body: null, editedAt: null },
          ],
        }),
      }),
    }),
    transaction: (run: (arg: typeof tx) => Promise<unknown>) => run(tx),
  });
  return set;
}

beforeEach(() => {
  vi.resetAllMocks();
  spies.match.mockResolvedValue({ decision: 'none', best: null });
});

describe('editing a quoted verse', () => {
  it('does not touch the verse or its attribution when only the caption changes', async () => {
    const update = fakeDb({ event: ATTRIBUTION_EVENTS.correct });
    expect(await editPost(id, request())).toEqual({ status: 'saved' });
    expect(update).toHaveBeenCalledWith({ body: 'تعليق محرّر', editedAt: expect.any(Date) });
    expect(spies.match).not.toHaveBeenCalled();
  });

  it('uses the new verified match and clears the old publisher attribution', async () => {
    const update = fakeDb();
    spies.match.mockResolvedValue({ decision: 'verified', best: { verseId: 'new', score: 1 } });
    expect(await editPost(id, request([line]))).toEqual({ status: 'saved' });
    expect(spies.match).toHaveBeenCalledWith(line);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        verseId: 'new',
        attribution: 'verified',
        claimedPoet: null,
        poetryLines: [line],
      }),
    );
  });

  it('does not carry the old source onto an unmatched replacement', async () => {
    const update = fakeDb();
    expect(await editPost(id, request([line]))).toEqual({ status: 'saved' });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ verseId: null, attribution: 'unverified', claimedPoet: null }),
    );
  });

  it('does not replace verse text with an active public correction', async () => {
    const update = fakeDb({ event: ATTRIBUTION_EVENTS.correct });
    expect((await editPost(id, request([line]))).status).toBe('error');
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects multiple lines for a quote and does not overwrite a newer edit', async () => {
    const update = fakeDb({ current: false });
    expect((await editPost(id, request([line, line]))).status).toBe('error');
    expect(spies.match).not.toHaveBeenCalled();
    expect((await editPost(id, request([line]))).status).toBe('error');
    expect(update).not.toHaveBeenCalled();
  });

  it('leaves a library recitation linked to its existing text', async () => {
    const update = fakeDb({ kind: 'recitation' });
    expect(await editPost(id, request([line]))).toEqual({ status: 'saved' });
    expect(spies.match).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ body: 'تعليق محرّر', editedAt: expect.any(Date) });
  });
});

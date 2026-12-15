import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTION_LIMIT_MESSAGE } from '@/lib/action-limits';
import type * as ActionLimits from '@/lib/action-limits';
import { toggleFollow, toggleLike } from './social';

const spies = vi.hoisted(() => ({
  viewer: vi.fn(),
  db: vi.fn(),
  within: vi.fn(),
  blocked: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@/lib/viewer', () => ({ getViewer: spies.viewer }));
vi.mock('@/lib/db', () => ({ getDb: spies.db }));
vi.mock('@/lib/posts', () => ({ isBlockedEitherWay: spies.blocked }));
vi.mock('@/lib/notifications', () => ({ notify: spies.notify }));
vi.mock('@/lib/frames-server', () => ({ syncFramesQuietly: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/action-limits', async (importOriginal) => ({
  ...(await importOriginal<typeof ActionLimits>()),
  withinActionLimit: spies.within,
}));

const postId = '00000000-0000-4000-8000-000000000001';

/** A database where the viewer has not liked or followed yet (`removed` empty) unless given. */
function fakeDb(removed: unknown[] = []) {
  const insert = vi.fn().mockReturnValue({
    values: () => ({ onConflictDoNothing: async () => undefined }),
  });
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => [{ id: postId, authorId: 'author' }] }),
      }),
    }),
    delete: () => ({ where: () => ({ returning: async () => removed }) }),
    insert,
  };
  spies.db.mockReturnValue(db);
  return db;
}

beforeEach(() => {
  vi.resetAllMocks();
  spies.viewer.mockResolvedValue({ user: { id: 'reader' }, profile: {} });
  spies.blocked.mockResolvedValue(false);
});

describe('social action limits', () => {
  it('refuses a like over the limit without storing it or notifying', async () => {
    const db = fakeDb();
    spies.within.mockResolvedValue(false);
    expect(await toggleLike(postId)).toBeNull();
    expect(spies.within).toHaveBeenCalledWith('reader', 'like');
    expect(db.insert).not.toHaveBeenCalled();
    expect(spies.notify).not.toHaveBeenCalled();
  });

  it('never limits taking a like back', async () => {
    const db = fakeDb([{ postId }]);
    (db as { select: unknown }).select = () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: postId, authorId: 'author' }],
          then: (resolve: (rows: unknown[]) => void) => resolve([{ value: 0 }]),
        }),
      }),
    });
    expect(await toggleLike(postId)).toEqual({ liked: false, count: 0 });
    expect(spies.within).not.toHaveBeenCalled();
  });

  it('refuses a follow over the limit, closing the unfollow/follow loop', async () => {
    const db = fakeDb();
    spies.within.mockResolvedValue(false);
    expect(await toggleFollow('poet-reader')).toEqual({
      following: false,
      message: ACTION_LIMIT_MESSAGE,
    });
    expect(spies.within).toHaveBeenCalledWith('reader', 'follow');
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('never limits unfollowing', async () => {
    fakeDb([{ id: 'poet-reader' }]);
    expect(await toggleFollow('poet-reader')).toEqual({ following: false });
    expect(spies.within).not.toHaveBeenCalled();
  });
});

describe('mute', () => {
  it('is refused for oneself and for signed-out visitors', async () => {
    const { setMute } = await import('./social');
    expect(await setMute('reader', true)).toBeNull();
    spies.viewer.mockResolvedValue(null);
    expect(await setMute('someone', true)).toBeNull();
    expect(spies.db).not.toHaveBeenCalled();
  });

  it('mutes an existing reader without any rate limit', async () => {
    const { setMute } = await import('./social');
    const db = fakeDb();
    expect(await setMute('poet-reader', true)).toEqual({ muted: true });
    expect(db.insert).toHaveBeenCalledTimes(1);
    expect(spies.within).not.toHaveBeenCalled();
  });
});

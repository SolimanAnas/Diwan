import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as PostActions from '@/app/actions/posts';
import type * as TakedownActions from '@/app/actions/takedowns';
import type * as ImagesRoute from '@/app/api/post-images/route';
import type * as PendingImages from './pending-images';
import { POST_IMAGES_PENDING_MAX } from './post-images';
import { POSTS_PER_HOUR } from './post-rules';
import { TAKEDOWNS_PER_EMAIL_PER_DAY } from './takedown-rules';

/*
 * Limits against a real Postgres, in its own database (the test database name + "_limits"):
 * requests sent at the same moment must not get past them. Also who may reply in a group.
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const viewer = vi.hoisted(() => ({ current: '' }));
vi.mock('./viewer', () => ({
  getViewer: async () => ({
    user: { id: viewer.current, role: 'user' },
    profile: { handle: 'x', displayName: 'x' },
  }),
}));
vi.mock('next/cache', () => ({
  revalidatePath: () => undefined,
  updateTag: () => undefined,
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

describe.skipIf(!baseUrl)('limits under parallel requests (integration)', () => {
  let handle: DatabaseHandle;
  let actions: typeof PostActions;
  let takedowns: typeof TakedownActions;
  let images: typeof ImagesRoute;
  let pendingImages: typeof PendingImages;

  async function user() {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name: 'x', email: `${id}@example.test` });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: 'x' });
    return id;
  }

  function publish(fields: Record<string, string>) {
    const form = new FormData();
    form.set('kind', 'thought');
    form.set('body', 'خاطرة');
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return actions.publishPost({ status: 'idle' }, form);
  }

  async function upload() {
    const form = new FormData();
    form.set('image', new Blob([PICTURE], { type: 'image/png' }), 'a.png');
    form.set('width', '1');
    form.set('height', '1');
    const response = await images.POST(
      new Request('http://localhost:3999/api/post-images', {
        method: 'POST',
        headers: { origin: 'http://localhost:3999' },
        body: form,
      }),
    );
    return response.status;
  }

  const times = <T>(n: number, run: () => Promise<T>) =>
    Promise.all(Array.from({ length: n }, run));

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_limits`;
    parsed.pathname = `/${name}`;
    const admin = createDatabase(baseUrl!, { max: 1 });
    const exists = await admin.db.execute(sql`SELECT 1 FROM pg_database WHERE datname = ${name}`);
    if (exists.length === 0) await admin.db.execute(sql.raw(`CREATE DATABASE "${name}"`));
    await admin.close();
    const reset = createDatabase(parsed.toString(), { max: 1 });
    await dropEverything(reset.db);
    await reset.close();
    await runMigrations(parsed.toString());
    handle = createDatabase(parsed.toString(), { max: 2 });

    Object.assign(process.env, {
      DATABASE_URL: parsed.toString(),
      APP_URL: 'http://localhost:3999',
      BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
      SPEECH_PROVIDER: 'mock',
    });
    actions = await import('@/app/actions/posts');
    takedowns = await import('@/app/actions/takedowns');
    images = await import('@/app/api/post-images/route');
    pendingImages = await import('./pending-images');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('publishes no more posts than the hourly limit', async () => {
    viewer.current = await user();
    const results = await times(50, () => publish({}));
    expect(results.filter((result) => result.status === 'published')).toHaveLength(POSTS_PER_HOUR);
    const stored = await handle.db
      .select({ id: schema.posts.id })
      .from(schema.posts)
      .where(eq(schema.posts.authorId, viewer.current));
    expect(stored).toHaveLength(POSTS_PER_HOUR);
  });

  it('holds no more unpublished pictures than the limit, and deletes them after a day', async () => {
    viewer.current = await user();
    const statuses = await times(40, upload);
    expect(statuses.filter((status) => status === 200)).toHaveLength(POST_IMAGES_PENDING_MAX);
    expect(new Set(statuses)).toEqual(new Set([200, 429]));

    // A day later another reader's upload clears them, but never a published picture.
    const [post] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: viewer.current,
        kind: 'thought',
        attribution: 'original',
        body: 'صورة',
      })
      .returning({ id: schema.posts.id });
    const mine = eq(schema.postImages.ownerId, viewer.current);
    const [kept] = await handle.db.select({ id: schema.postImages.id }).from(schema.postImages);
    await handle.db
      .update(schema.postImages)
      .set({ postId: post!.id })
      .where(eq(schema.postImages.id, kept!.id));
    await handle.db
      .update(schema.postImages)
      .set({ createdAt: new Date(Date.now() - 25 * 3_600_000) })
      .where(mine);
    viewer.current = await user();
    expect(await upload()).toBe(200);
    expect(
      await handle.db.select({ id: schema.postImages.id }).from(schema.postImages).where(mine),
    ).toEqual([kept]);
  });

  it('rejects an expired image before publishing or editing a post', async () => {
    viewer.current = await user();
    const [draft] = await handle.db
      .insert(schema.postImages)
      .values({
        ownerId: viewer.current,
        mimeType: 'image/png',
        width: 1,
        height: 1,
        data: PICTURE,
        createdAt: new Date(Date.now() - 25 * 3_600_000),
      })
      .returning({ id: schema.postImages.id });
    const message = 'إحدى الصور لم تعد متاحة. ارفعها من جديد.';
    expect(await publish({ imageId: draft!.id })).toMatchObject({ status: 'error', message });
    const postsBefore = await handle.db
      .select({ id: schema.posts.id })
      .from(schema.posts)
      .where(eq(schema.posts.authorId, viewer.current));
    expect(postsBefore).toHaveLength(0);

    const result = await publish({ body: 'النص الأول' });
    const edit = new FormData();
    edit.set('body', 'النص المعدل');
    edit.set('imagesChanged', '1');
    edit.set('imageId', draft!.id);
    expect(await actions.editPost(result.postId!, edit)).toMatchObject({
      status: 'error',
      message,
    });
    const [post] = await handle.db
      .select({ body: schema.posts.body })
      .from(schema.posts)
      .where(eq(schema.posts.id, result.postId!));
    expect(post?.body).toBe('النص الأول');
  });

  it('skips an image held for publishing even after its cleanup deadline', async () => {
    viewer.current = await user();
    const now = Date.now();
    const [draft] = await handle.db
      .insert(schema.postImages)
      .values({
        ownerId: viewer.current,
        mimeType: 'image/png',
        width: 1,
        height: 1,
        data: PICTURE,
        createdAt: new Date(now),
      })
      .returning({ id: schema.postImages.id });

    const attached = await handle.db.transaction(async (tx) => {
      expect(await pendingImages.lockUsableImages(tx, [draft!.id], viewer.current)).toBe(true);
      // Simulates a competing cleanup at a later time. It must not wait for this lock.
      await pendingImages.purgePendingImages(now + 2 * pendingImages.PENDING_IMAGE_MS);
      const [post] = await tx
        .insert(schema.posts)
        .values({
          authorId: viewer.current,
          kind: 'thought',
          attribution: 'original',
          body: 'صورة',
        })
        .returning({ id: schema.posts.id });
      await tx
        .update(schema.postImages)
        .set({ postId: post!.id })
        .where(eq(schema.postImages.id, draft!.id));
      return post!.id;
    });
    await pendingImages.purgePendingImages(now + 2 * pendingImages.PENDING_IMAGE_MS);
    const [kept] = await handle.db
      .select({ postId: schema.postImages.postId })
      .from(schema.postImages)
      .where(eq(schema.postImages.id, draft!.id));
    expect(kept?.postId).toBe(attached);
  });

  it('limits cleanup batches and rejects over-limit uploads before reading the body', async () => {
    viewer.current = await user();
    const amount = pendingImages.PENDING_IMAGE_PURGE_BATCH + 1;
    await handle.db.insert(schema.postImages).values(
      Array.from({ length: amount }, () => ({
        ownerId: viewer.current,
        mimeType: 'image/png',
        width: 1,
        height: 1,
        data: PICTURE,
        createdAt: new Date(Date.now() - 25 * 3_600_000),
      })),
    );
    expect(await pendingImages.purgePendingImages()).toBe(pendingImages.PENDING_IMAGE_PURGE_BATCH);
    const remaining = await handle.db
      .select({ id: schema.postImages.id })
      .from(schema.postImages)
      .where(eq(schema.postImages.ownerId, viewer.current));
    expect(remaining.length).toBeGreaterThan(0);

    const { ACTION_LIMITS, withinActionLimit } = await import('./action-limits');
    await times(ACTION_LIMITS.postImage.max, () => withinActionLimit(viewer.current, 'postImage'));
    const request = new Request('http://localhost:3999/api/post-images', {
      method: 'POST',
      headers: { origin: 'http://localhost:3999' },
      body: 'not an image',
    });
    expect((await images.POST(request)).status).toBe(429);
    expect(request.bodyUsed).toBe(false);
  });

  it('takes no more takedown requests from one address than the daily limit', async () => {
    const form = new FormData();
    form.set('claimantName', 'صاحب الحق');
    form.set('claimantEmail', 'claimant@example.test');
    form.set('claimantRelationship', 'owner');
    form.set('workDescription', 'وصف كافٍ للعمل المطلوب حذفه من الموقع.');
    form.set('targetUrls', 'https://example.test/poems/a');
    form.set('goodFaith', 'on');
    const results = await times(20, () => takedowns.submitTakedown({ status: 'idle' }, form));
    expect(results.filter((result) => result.status === 'sent')).toHaveLength(
      TAKEDOWNS_PER_EMAIL_PER_DAY,
    );
  });

  it('refuses replies from a reader the group has banned, also deeper in the thread', async () => {
    const owner = await user();
    const banned = await user();
    const [group] = await handle.db
      .insert(schema.groups)
      .values({ name: 'حلقة', createdBy: owner, visibility: 'open' })
      .returning({ id: schema.groups.id });
    await handle.db
      .insert(schema.groupMembers)
      .values({ groupId: group!.id, userId: owner, role: 'owner' });
    viewer.current = owner;
    const root = await publish({ groupId: group!.id });
    const reply = await publish({ replyToId: root.postId! });

    viewer.current = banned;
    expect((await publish({ replyToId: root.postId! })).status).toBe('published');
    await handle.db
      .insert(schema.groupBans)
      .values({ groupId: group!.id, userId: banned, bannedBy: owner });
    for (const replyToId of [root.postId!, reply.postId!]) {
      expect(await publish({ replyToId })).toMatchObject({
        status: 'error',
        message: 'لا يمكنك الرد في هذه المجموعة.',
      });
    }
  });
});

/** A 1×1 PNG. */
const PICTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

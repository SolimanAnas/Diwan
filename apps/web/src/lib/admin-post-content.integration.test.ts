import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Moderation from '@/app/actions/moderation';
import type * as Posts from './posts';
import type * as Voice from './voice';

/*
 * Admin actions on a post's content against a real Postgres, in its own database (the test
 * database name + "_admin_posts"): remove, redact and permanent deletion.
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const viewer = vi.hoisted(() => ({
  current: null as null | { user: { id: string; role: 'user' | 'moderator' | 'admin' } },
}));
vi.mock('./viewer', () => ({
  getViewer: async () =>
    viewer.current && { ...viewer.current, profile: { handle: 'x', displayName: 'x' } },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
const storage = vi.hoisted(() => ({ removed: [] as string[], fail: false }));
vi.mock('./voice', async (importOriginal) => ({
  ...(await importOriginal<typeof Voice>()),
  getAudioStorage: () => ({
    async delete(key: string) {
      if (storage.fail) throw new Error('storage unavailable');
      storage.removed.push(key);
    },
  }),
}));

describe.skipIf(!baseUrl)('admin post content (integration)', () => {
  let handle: DatabaseHandle;
  let moderation: typeof Moderation;
  let posts: typeof Posts;
  let admin: string;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: name });
    return id;
  }

  async function verse(authorId: string, caption: string | null) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({
        authorId,
        kind: 'verse',
        attribution: 'unverified',
        poetryLines: [{ sadr: 'قفا نبك من ذكرى حبيب ومنزل', ajuz: 'بسقط اللوى بين الدخول فحومل' }],
        body: caption,
      })
      .returning({ id: schema.posts.id });
    return row!.id;
  }

  async function thought(authorId: string, body: string) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({ authorId, kind: 'thought', attribution: 'original', body })
      .returning({ id: schema.posts.id });
    return row!.id;
  }

  async function attachImage(ownerId: string, postId: string, position = 0) {
    const [row] = await handle.db
      .insert(schema.postImages)
      .values({
        ownerId,
        postId,
        mimeType: 'image/jpeg',
        width: 10,
        height: 10,
        position,
        data: Buffer.from([0xff, 0xd8]),
      })
      .returning({ id: schema.postImages.id });
    return row!.id;
  }

  async function recitedVerse(authorId: string) {
    const [consent] = await handle.db
      .insert(schema.consents)
      .values({ userId: authorId, kind: 'audio_recording', policyVersion: 'test' })
      .returning({ id: schema.consents.id });
    const [audio] = await handle.db
      .insert(schema.audioAssets)
      .values({
        ownerId: authorId,
        purpose: 'post',
        storageKey: `posts/${randomUUID()}.webm`,
        mimeType: 'audio/webm',
        status: 'ready',
        consentId: consent!.id,
      })
      .returning({ id: schema.audioAssets.id, storageKey: schema.audioAssets.storageKey });
    const [row] = await handle.db
      .insert(schema.posts)
      .values({
        authorId,
        kind: 'verse',
        attribution: 'unverified',
        poetryLines: [{ sadr: 'ألا ليت الشباب يعود يومًا', ajuz: 'فأخبره بما فعل المشيب' }],
        audioAssetId: audio!.id,
      })
      .returning({ id: schema.posts.id });
    return { post: row!.id, audio: audio! };
  }

  const audioRow = async (id: string) =>
    (await handle.db.select().from(schema.audioAssets).where(eq(schema.audioAssets.id, id)))[0]!;

  function act(intent: string, postId: string, fields: Record<string, string> = {}) {
    const form = new FormData();
    form.set('id', postId);
    form.set('intent', intent);
    form.set('note', 'مخالفة لآداب المجلس');
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    return moderation.moderatePostContent(form);
  }

  const notices = async (recipientId: string) =>
    (
      await handle.db
        .select({ data: schema.notifications.data, postId: schema.notifications.postId })
        .from(schema.notifications)
        .where(
          and(
            eq(schema.notifications.recipientId, recipientId),
            eq(schema.notifications.kind, 'moderation'),
          ),
        )
    ).map((row) => ({ ...row.data?.moderation, postId: row.postId }));

  const postRow = async (id: string) =>
    (await handle.db.select().from(schema.posts).where(eq(schema.posts.id, id)))[0]!;

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_admin_posts`;
    parsed.pathname = `/${name}`;
    const root = createDatabase(baseUrl!, { max: 1 });
    const exists = await root.db.execute(sql`SELECT 1 FROM pg_database WHERE datname = ${name}`);
    if (exists.length === 0) await root.db.execute(sql.raw(`CREATE DATABASE "${name}"`));
    await root.close();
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
    moderation = await import('@/app/actions/moderation');
    posts = await import('./posts');
    admin = await user('المشرف العام');
  }, 90_000);

  afterAll(async () => {
    viewer.current = null;
    await handle?.close();
  });

  it('is for admins only', async () => {
    const author = await user('كاتب');
    const post = await verse(author, 'تعليق');
    for (const role of ['user', 'moderator'] as const) {
      viewer.current = { user: { id: author, role } };
      expect((await act('remove_post', post)).status).toBe('error');
    }
    expect((await postRow(post)).moderationState).toBe('visible');
  });

  it('removes a post, tells its author why, and can restore it', async () => {
    viewer.current = { user: { id: admin, role: 'admin' } };
    const author = await user('مخالف');
    const post = await verse(author, 'تعليق مسيء');

    expect(await act('remove_post', post)).toEqual({ status: 'done' });
    expect((await postRow(post)).moderationState).toBe('removed');
    expect(await posts.getPost(post, null)).toBeNull();
    expect(await notices(author)).toEqual([
      { action: 'remove_post', note: 'مخالفة لآداب المجلس', postId: null },
    ]);

    const restore = new FormData();
    restore.set('id', post);
    restore.set('intent', 'restore_post');
    restore.set('note', 'أُعيد بعد المراجعة');
    expect(await moderation.moderatePostDirectly(restore)).toEqual({ status: 'done' });
    expect((await postRow(post)).moderationState).toBe('visible');
  });

  it('redacts a chosen picture and the caption, keeps the verse, and labels the post', async () => {
    viewer.current = { user: { id: admin, role: 'admin' } };
    const author = await user('مصوّر');
    const post = await verse(author, 'رقم هاتفي ٠١٢٣');
    const offending = await attachImage(author, post, 0);
    const kept = await attachImage(author, post, 1);

    expect(await act('redact_post', post, { removeImageId: offending, removeText: '1' })).toEqual({
      status: 'done',
    });
    const view = await posts.getPost(post, null);
    expect(view?.images.map((image) => image.id)).toEqual([kept]);
    expect(view?.body).toBeNull();
    expect(view?.poetryLines).toHaveLength(1);
    expect(view?.editedByTeam).toBe(true);
    expect(await notices(author)).toEqual([
      {
        action: 'redact_post',
        note: 'مخالفة لآداب المجلس',
        removed: ['text', 'image'],
        postId: post,
      },
    ]);
    // The removed caption is kept for the team only.
    const [audit] = await handle.db
      .select({ metadata: schema.auditEvents.metadata })
      .from(schema.auditEvents)
      .where(
        and(eq(schema.auditEvents.targetId, post), eq(schema.auditEvents.action, 'post.redacted')),
      );
    expect(audit?.metadata).toMatchObject({ originalBody: 'رقم هاتفي ٠١٢٣' });
  });

  it('will not empty a thought by redaction', async () => {
    viewer.current = { user: { id: admin, role: 'admin' } };
    const post = await thought(await user('مفكّر'), 'خاطرة كاملة');
    expect((await act('redact_post', post, { removeText: '1' })).status).toBe('error');
    expect((await act('redact_post', post, {})).status).toBe('error');
    expect((await postRow(post)).body).toBe('خاطرة كاملة');
    expect((await posts.getPost(post, null))?.editedByTeam).toBe(false);
  });

  it('erases a post permanently but keeps its replies in their thread', async () => {
    viewer.current = { user: { id: admin, role: 'admin' } };
    const author = await user('منتهك');
    const replier = await user('مُعلّق');
    const fan = await user('معيد');
    const post = await verse(author, 'نص منقول بلا إذن');
    await attachImage(author, post);
    await handle.db.insert(schema.reposts).values({ userId: fan, postId: post });
    const [reply] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: replier,
        kind: 'thought',
        attribution: 'original',
        body: 'رد باقٍ',
        replyToId: post,
        threadRootId: post,
      })
      .returning({ id: schema.posts.id });

    expect((await act('purge_post', post, { confirm: 'نعم' })).status).toBe('error');
    expect(await act('purge_post', post, { confirm: 'احذف' })).toEqual({ status: 'done' });

    const row = await postRow(post);
    expect(row).toMatchObject({
      body: '',
      poetryLines: null,
      kind: 'thought',
      moderationState: 'removed',
    });
    expect(row.deletedAt).not.toBeNull();
    const images = await handle.db
      .select()
      .from(schema.postImages)
      .where(eq(schema.postImages.postId, post));
    expect(images).toEqual([]);
    const left = await handle.db
      .select()
      .from(schema.reposts)
      .where(eq(schema.reposts.postId, post));
    expect(left).toEqual([]);
    expect((await postRow(reply!.id)).threadRootId).toBe(post);
    expect(await notices(author)).toEqual([
      { action: 'purge_post', note: 'مخالفة لآداب المجلس', postId: null },
    ]);
    // Nothing of the content is kept in the audit entry.
    const [audit] = await handle.db
      .select({ metadata: schema.auditEvents.metadata })
      .from(schema.auditEvents)
      .where(
        and(eq(schema.auditEvents.targetId, post), eq(schema.auditEvents.action, 'post.purged')),
      );
    expect(audit?.metadata).toEqual({ note: 'مخالفة لآداب المجلس' });
  });

  it('keeps the post and sends no notice when its recording cannot be removed', async () => {
    viewer.current = { user: { id: admin, role: 'admin' } };
    const author = await user('مُنشد');
    const { post, audio } = await recitedVerse(author);

    storage.fail = true;
    try {
      const result = await act('purge_post', post, { confirm: 'احذف' });
      expect(result.status).toBe('error');
      expect(result.message).toContain('التسجيل الصوتي');
    } finally {
      storage.fail = false;
    }
    const kept = await postRow(post);
    expect(kept.deletedAt).toBeNull();
    expect(kept.audioAssetId).toBe(audio.id);
    expect(kept.poetryLines).toHaveLength(1);
    expect((await audioRow(audio.id)).deletedAt).toBeNull();
    expect(await notices(author)).toEqual([]);

    // Once the recording can be removed, the deletion goes through and the author is told.
    expect(await act('purge_post', post, { confirm: 'احذف' })).toEqual({ status: 'done' });
    expect(storage.removed).toContain(audio.storageKey);
    expect((await postRow(post)).deletedAt).not.toBeNull();
    expect((await audioRow(audio.id)).status).toBe('deleted');
    expect(await notices(author)).toEqual([
      { action: 'purge_post', note: 'مخالفة لآداب المجلس', postId: null },
    ]);
  });
});

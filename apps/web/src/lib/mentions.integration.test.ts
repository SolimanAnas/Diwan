import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as MentionsServer from './mentions-server';
import type * as MentionsRoute from '@/app/api/mentions/route';
import type { MentionSuggestion } from '@/app/api/mentions/route';

/*
 * Mentions against a real Postgres, in its own database (the test database name + "_mentions"):
 * who is told, and who is suggested while typing @.
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const viewer = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
vi.mock('./viewer', () => ({
  getViewer: async () =>
    viewer.current && { ...viewer.current, profile: { handle: 'x', displayName: 'x' } },
}));

describe.skipIf(!baseUrl)('mentions (integration)', () => {
  let handle: DatabaseHandle;
  let mentions: typeof MentionsServer;
  let route: typeof MentionsRoute;

  async function user(name: string, at: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db.insert(schema.profiles).values({ userId: id, handle: at, displayName: name });
    return id;
  }

  async function thought(authorId: string, body: string) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({ authorId, kind: 'thought', attribution: 'original', body })
      .returning({ id: schema.posts.id });
    return row!.id;
  }

  const mentionsOf = async (recipientId: string) =>
    (
      await handle.db
        .select({ actorId: schema.notifications.actorId })
        .from(schema.notifications)
        .where(
          and(
            eq(schema.notifications.recipientId, recipientId),
            eq(schema.notifications.kind, 'mention'),
          ),
        )
    ).map((row) => row.actorId);

  async function suggest(q: string) {
    const response = await route.GET(new Request(`http://localhost/api/mentions?q=${q}`));
    const body = (await response.json()) as { suggestions: MentionSuggestion[] };
    return body.suggestions.map((s) => s.handle);
  }

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_mentions`;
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
    mentions = await import('./mentions-server');
    route = await import('@/app/api/mentions/route');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('tells each mentioned reader once, and nobody who should not be told', async () => {
    const author = await user('الكاتب', 'katib');
    const layla = await user('ليلى', 'layla');
    const parent = await user('صاحب المنشور', 'parent_author');
    const blocker = await user('الحاظر', 'blocker');
    const muter = await user('الكاتم', 'muter');
    await handle.db.insert(schema.blocks).values({ blockerId: blocker, blockedId: author });
    await handle.db.insert(schema.mutes).values({ muterId: muter, mutedId: author });

    const body = '@layla @LAYLA @katib @parent_author @blocker @muter @nobody_here';
    const post = await thought(author, body);
    await mentions.notifyMentions({ authorId: author, postId: post, text: body, skip: [parent] });

    expect(await mentionsOf(layla)).toEqual([author]);
    for (const quiet of [author, parent, blocker, muter])
      expect(await mentionsOf(quiet)).toEqual([]);
  });

  it('on an edit, tells only readers newly mentioned', async () => {
    const author = await user('المحرّر', 'editor');
    const first = await user('الأول', 'first_one');
    const second = await user('الثاني', 'second_one');
    const post = await thought(author, 'إلى @first_one');
    await mentions.notifyMentions({ authorId: author, postId: post, text: 'إلى @first_one' });
    // Read, so a repeat would add a new row instead of refreshing the unread one.
    await handle.db
      .update(schema.notifications)
      .set({ readAt: new Date() })
      .where(eq(schema.notifications.recipientId, first));

    await mentions.notifyMentions({
      authorId: author,
      postId: post,
      text: 'إلى @first_one و@second_one',
      previousText: 'إلى @first_one',
    });
    expect(await mentionsOf(first)).toHaveLength(1);
    expect(await mentionsOf(second)).toEqual([author]);
  });

  it('suggests handles by prefix, people followed first, never blocked readers', async () => {
    const me = await user('أنا', 'sug_me');
    const followed = await user('متابَع', 'sug_zed');
    await user('آخر', 'sug_amy');
    const blocked = await user('محظور', 'sug_blocked');
    await user('شبيه', 'sugxwild');
    await handle.db.insert(schema.follows).values({ followerId: me, followeeId: followed });
    await handle.db.insert(schema.blocks).values({ blockerId: blocked, blockedId: me });

    viewer.current = { user: { id: me } };
    expect(await suggest('sug_')).toEqual(['sug_zed', 'sug_amy']);
    // With nothing typed after @: the people the viewer follows.
    expect(await suggest('')).toEqual(['sug_zed']);
    // Not a handle: no lookup at all.
    expect(await suggest('%25')).toEqual([]);

    viewer.current = null;
    expect((await route.GET(new Request('http://localhost/api/mentions?q=sug'))).status).toBe(401);
  });
});

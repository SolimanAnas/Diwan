import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import type { DuelState } from '@workspace/duel-engine';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as AudioAccess from './audio-access';
import type * as Recap from './duels/recap';
import type * as Service from './duels/service';
import type * as Posts from './posts';
import type * as Recordings from './recordings';
import type { Viewer } from './viewer';
import type * as Voice from './voice';

/*
 * Who can hear what, once recordings are published: recitation posts and
 * replies, and public duel recaps. Runs against a real Postgres in its own
 * database (the test database name + "_duels"; test files run one at a time).
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]);
const CLIP = { bytes: WEBM, mimeType: 'audio/webm', durationMs: 2000 };

describe.skipIf(!baseUrl)('published recordings and recaps (integration)', () => {
  let handle: DatabaseHandle;
  let access: typeof AudioAccess;
  let recap: typeof Recap;
  let service: typeof Service;
  let posts: typeof Posts;
  let recordings: typeof Recordings;
  let voice: typeof Voice;

  async function user(name: string, role: 'user' | 'moderator' = 'user') {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test`, role });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: name });
    return id;
  }

  const viewerOf = (id: string, role: Viewer['user']['role'] = 'user'): Viewer => ({
    user: { id, email: `${id}@example.test`, name: 'x', image: null, role },
    profile: { handle: `u${id.slice(0, 8)}`, displayName: 'x', bio: null },
  });

  /** A recitation post by `author`, as publishing creates it. */
  async function recitationPost(author: string) {
    await voice.grantConsent(author, 'audio_recording');
    const consent = await voice.activeRecordingConsent(author);
    const { assetId } = await recordings.storeRecording({
      ownerId: author,
      purpose: 'post',
      folder: 'posts',
      consentId: consent!.id,
      deleteAfter: new Date(Date.now() + 86_400_000),
      input: CLIP,
    });
    expect(await access.unattachedRecording(assetId, author)).not.toBeNull();
    const [post] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: author,
        kind: 'recitation',
        poetryLines: [{ sadr: 'بيت من نظمي في الليل', ajuz: 'وآخر في النهار' }],
        attribution: 'original',
        audioAssetId: assetId,
      })
      .returning({ id: schema.posts.id });
    await handle.db
      .update(schema.audioAssets)
      .set({ deleteAfter: null, visibility: 'public' })
      .where(eq(schema.audioAssets.id, assetId));
    return { postId: post!.id, assetId };
  }

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_duels`;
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
    await seedAll(handle.db);

    Object.assign(process.env, {
      DATABASE_URL: parsed.toString(),
      APP_URL: 'http://localhost:3999',
      BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
      SPEECH_PROVIDER: 'mock',
    });
    access = await import('./audio-access');
    recap = await import('./duels/recap');
    service = await import('./duels/service');
    posts = await import('./posts');
    recordings = await import('./recordings');
    voice = await import('./voice');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('a recitation is heard by others only while its author shares publicly', async () => {
    const author = await user('المنشد');
    const reader = await user('القارئ');
    const { postId, assetId } = await recitationPost(author);
    const asset = { id: assetId, ownerId: author };

    // Published, but public sharing not (yet) allowed: only the author.
    expect(await access.mayListen(asset, viewerOf(author))).toBe(true);
    expect(await access.mayListen(asset, viewerOf(reader))).toBe(false);
    expect(await access.mayListen(asset, null)).toBe(false);
    expect((await posts.getPost(postId, reader))!.audio).toEqual({
      url: null,
      state: 'private',
      onlyAuthor: false,
    });
    expect((await posts.getPost(postId, author))!.audio).toMatchObject({
      state: 'playable',
      onlyAuthor: true,
    });

    await voice.grantConsent(author, 'audio_public_sharing');
    expect(await access.mayListen(asset, viewerOf(reader))).toBe(true);
    expect(await access.mayListen(asset, null)).toBe(true);
    expect((await posts.getPost(postId, reader))!.audio).toEqual({
      url: `/api/audio/${assetId}`,
      state: 'playable',
      onlyAuthor: false,
    });

    // Withdrawing public sharing makes it private again at once.
    await voice.revokeConsent(author, 'audio_public_sharing');
    expect(await access.mayListen(asset, viewerOf(reader))).toBe(false);
    expect(await access.mayListen(asset, null)).toBe(false);
  });

  it('hidden, blocked and deleted posts stop playing; moderators can review', async () => {
    const author = await user('صاحب');
    const reader = await user('زائر');
    const moderator = await user('مشرف', 'moderator');
    await voice.grantConsent(author, 'audio_public_sharing');
    const { postId, assetId } = await recitationPost(author);
    const asset = { id: assetId, ownerId: author };
    expect(await access.mayListen(asset, viewerOf(reader))).toBe(true);
    // Attached recordings are no longer "unattached" and never expire.
    expect(await access.unattachedRecording(assetId, author)).toBeNull();

    await handle.db
      .update(schema.posts)
      .set({ moderationState: 'hidden' })
      .where(eq(schema.posts.id, postId));
    expect(await access.mayListen(asset, viewerOf(reader))).toBe(false);
    expect(await access.mayListen(asset, viewerOf(moderator, 'moderator'))).toBe(true);
    await handle.db
      .update(schema.posts)
      .set({ moderationState: 'visible' })
      .where(eq(schema.posts.id, postId));

    await handle.db.insert(schema.blocks).values({ blockerId: author, blockedId: reader });
    expect(await access.mayListen(asset, viewerOf(reader))).toBe(false);
    expect(await access.mayListen(asset, null)).toBe(true);

    await handle.db
      .update(schema.posts)
      .set({ deletedAt: new Date() })
      .where(eq(schema.posts.id, postId));
    expect(await access.mayListen(asset, null)).toBe(false);
    expect(await access.mayListen(asset, viewerOf(author))).toBe(true);
  });

  it("an unattached upload is the owner's alone", async () => {
    const owner = await user('مالك');
    await voice.grantConsent(owner, 'audio_recording');
    await voice.grantConsent(owner, 'audio_public_sharing');
    const consent = await voice.activeRecordingConsent(owner);
    const { assetId } = await recordings.storeRecording({
      ownerId: owner,
      purpose: 'reply',
      folder: 'posts',
      consentId: consent!.id,
      deleteAfter: new Date(Date.now() + 86_400_000),
      input: CLIP,
    });
    const asset = { id: assetId, ownerId: owner };
    expect(await access.mayListen(asset, viewerOf(owner))).toBe(true);
    expect(await access.mayListen(asset, viewerOf(await user('غيره')))).toBe(false);
    expect(await access.mayListen(asset, null)).toBe(false);
    expect(await access.unattachedRecording(assetId, await user('آخر'))).toBeNull();
  });

  it('a recap is public only while every human player agrees, audio only by choice', async () => {
    const host = await user('المضيف');
    const guest = await user('الضيف');
    const stranger = await user('غريب');
    const duelId = await service.createDuel(host, {
      opponent: 'friend',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    const [duel] = await handle.db
      .select({ inviteCode: schema.duels.inviteCode })
      .from(schema.duels)
      .where(eq(schema.duels.id, duelId));
    await service.joinDuel(guest, duel!.inviteCode!);

    // The guest records a verse (mock: nothing heard), so the duel has a recording.
    await voice.grantConsent(guest, 'audio_recording');
    await service.submitRecording(guest, duelId, 1, CLIP);
    const [stateRow] = await handle.db
      .select({ state: schema.duels.state })
      .from(schema.duels)
      .where(eq(schema.duels.id, duelId));
    const assetId = (stateRow!.state as DuelState).turn!.pending!.audioAssetId!;
    const asset = { id: assetId, ownerId: guest };
    // The guest types what they recited; the host accepts it, so the turn counts.
    await service.submitText(
      guest,
      duelId,
      1,
      'سأكتب في المساء قصيدة للنخيل *** وأهدي الحروف إلى صديقي الجميل',
    );
    await service.confirmVerse(guest, duelId, 1);
    await service.reviewVerse(host, duelId, 1, true);

    await expect(
      recap.setRecapSharing(host, duelId, { publish: true, includeAudio: false }),
    ).rejects.toMatchObject({ code: 'not_finished' });
    await service.forfeitDuel(host, duelId);

    // Players see a preview; nobody else sees anything.
    expect(await recap.getRecap(duelId, null)).toBeNull();
    expect(await recap.getRecap(duelId, stranger)).toBeNull();
    expect(await recap.getRecap(duelId, host)).toMatchObject({
      isPublic: false,
      viewerIsPlayer: true,
    });

    await recap.setRecapSharing(host, duelId, { publish: true, includeAudio: false });
    expect(await recap.getRecap(duelId, null)).toBeNull();

    // Recordings need public-sharing consent.
    await expect(
      recap.setRecapSharing(guest, duelId, { publish: true, includeAudio: true }),
    ).rejects.toMatchObject({ code: 'sharing_required' });
    await recap.setRecapSharing(guest, duelId, { publish: true, includeAudio: false });
    let publicRecap = await recap.getRecap(duelId, null);
    expect(publicRecap).toMatchObject({ isPublic: true, viewerIsPlayer: false });
    expect(publicRecap!.turns[0]!.verse?.audioUrl ?? null).toBeNull();
    expect(await access.mayListen(asset, null)).toBe(false);
    // The players can still hear it.
    expect(await access.mayListen(asset, viewerOf(host))).toBe(true);

    await voice.grantConsent(guest, 'audio_public_sharing');
    await recap.setRecapSharing(guest, duelId, { publish: true, includeAudio: true });
    publicRecap = await recap.getRecap(duelId, null);
    expect(publicRecap!.turns[0]!.verse?.audioUrl).toBe(`/api/audio/${assetId}`);
    expect(await access.mayListen(asset, null)).toBe(true);
    expect(await access.mayListen(asset, viewerOf(stranger))).toBe(true);
    expect((await recap.listPublicRecaps(host)).map((item) => item.id)).toEqual([duelId]);

    // Withdrawing public sharing silences the recordings; the recap stays.
    await voice.revokeConsent(guest, 'audio_public_sharing');
    expect(await access.mayListen(asset, null)).toBe(false);
    expect((await recap.getRecap(duelId, null))!.turns[0]!.verse?.audioUrl ?? null).toBeNull();

    // Either player withdrawing makes the whole recap private again.
    await recap.setRecapSharing(host, duelId, { publish: false, includeAudio: false });
    expect(await recap.getRecap(duelId, null)).toBeNull();
    expect(await recap.listPublicRecaps(guest)).toEqual([]);
    await expect(
      recap.setRecapSharing(stranger, duelId, { publish: true, includeAudio: false }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('against the library bot, the player alone decides', async () => {
    const player = await user('متدرب');
    const duelId = await service.createDuel(player, {
      opponent: 'library',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await service.forfeitDuel(player, duelId);
    await recap.setRecapSharing(player, duelId, { publish: true, includeAudio: false });
    const publicRecap = await recap.getRecap(duelId, null);
    expect(publicRecap!.players[1]).toMatchObject({ kind: 'library_bot', handle: null });
  });

  it('limits recordings per minute and per day', async () => {
    const owner = await user('المسجّل');
    await voice.grantConsent(owner, 'audio_recording');
    const consent = await voice.activeRecordingConsent(owner);
    const store = () =>
      recordings.storeRecording({
        ownerId: owner,
        purpose: 'post',
        folder: 'posts',
        consentId: consent!.id,
        deleteAfter: null,
        input: CLIP,
      });
    const ageAll = (interval: string) =>
      handle.db.execute(
        sql`UPDATE audio_assets SET created_at = now() - ${interval}::interval WHERE owner_id = ${owner}`,
      );

    for (let i = 0; i < recordings.RECORDINGS_PER_MINUTE; i += 1) await store();
    expect(await recordings.recordingRateLimited(owner)).toBe(true);

    // An hour later the minute limit has passed, and the day is far from full.
    await ageAll('1 hour');
    expect(await recordings.recordingRateLimited(owner)).toBe(false);

    // Fill the rest of the day.
    const { assetId } = await store();
    await handle.db.execute(sql`
      INSERT INTO audio_assets
        (id, owner_id, purpose, storage_key, mime_type, byte_size, status, visibility, consent_id, created_at)
      SELECT gen_random_uuid(), owner_id, purpose, storage_key || '-' || g, mime_type, byte_size,
             status, visibility, consent_id, now() - interval '1 hour'
      FROM audio_assets, generate_series(1, ${recordings.RECORDINGS_PER_DAY - recordings.RECORDINGS_PER_MINUTE - 1}::int) AS g
      WHERE id = ${assetId}`);
    await ageAll('1 hour');
    expect(await recordings.recordingRateLimited(owner)).toBe(true);

    // A day later, it is allowed again.
    await ageAll('25 hours');
    expect(await recordings.recordingRateLimited(owner)).toBe(false);
  });
});

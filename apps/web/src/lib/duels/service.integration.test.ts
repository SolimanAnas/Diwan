import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import type { DuelState } from '@workspace/duel-engine';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Frames from '../frames-server';
import type * as Notifications from '../notifications';
import type * as Polls from '../polls';
import type * as Posts from '../posts';
import type * as GroupsLib from '../groups';
import type * as Suspensions from '../suspensions';
import type * as Referrals from '../referrals';
import type * as Voice from '../voice';
import type * as Career from './career';
import type * as Service from './service';
import type * as Settlement from './settlement';
import type * as Views from './view';

/*
 * The duel service against a real Postgres. It uses its own database (the
 * test database name + "_duels") so it never races the other suites that
 * reset the shared test database.
 */
const baseUrl = process.env.TEST_DATABASE_URL;

function duelsDatabaseUrl(url: string) {
  const parsed = new URL(url);
  const name = parsed.pathname.slice(1);
  parsed.pathname = `/${name}_duels`;
  return { url: parsed.toString(), name: `${name}_duels` };
}

const CORPUS = {
  qifa: 'قفا نبك من ذكرى حبيب ومنزل *** بسقط اللوى بين الدخول فحومل',
  daa: 'دع الأيام تفعل ما تشاء *** وطب نفسا إذا حكم القضاء',
  ala: 'على قدر أهل العزم تأتي العزائم *** وتأتي على قدر الكرام المكارم',
};
const ORIGINAL = 'سأكتب في المساء قصيدة للنخيل *** وأهدي الحروف إلى صديقي الجميل';
// A WebM (EBML) header is enough: the mock recognizer never decodes audio.
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]);

describe.skipIf(!baseUrl)('duel service (integration)', () => {
  let handle: DatabaseHandle;
  let career: typeof Career;
  let service: typeof Service;
  let settlement: typeof Settlement;
  let views: typeof Views;
  let voice: typeof Voice;
  let notifications: typeof Notifications;
  let frames: typeof Frames;
  let referrals: typeof Referrals;
  let polls: typeof Polls;
  let postsLib: typeof Posts;
  let suspensions: typeof Suspensions;
  let groupsLib: typeof GroupsLib;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: name });
    return id;
  }

  async function state(duelId: string) {
    const [row] = await handle.db
      .select({ state: schema.duels.state })
      .from(schema.duels)
      .where(eq(schema.duels.id, duelId));
    return row!.state as DuelState;
  }

  async function friendDuel() {
    const host = await user('مضيف');
    const guest = await user('ضيف');
    const duelId = await service.createDuel(host, {
      opponent: 'friend',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await service.joinDuel(guest, (await views.getDuelView(duelId, host))!.inviteCode!);
    return { host, guest, duelId };
  }

  function turnRow(duelId: string, turnNumber: number) {
    return handle.db
      .select()
      .from(schema.duelTurns)
      .where(and(eq(schema.duelTurns.duelId, duelId), eq(schema.duelTurns.turnNumber, turnNumber)));
  }

  async function expectCode(promise: Promise<unknown>, code: string) {
    await expect(promise).rejects.toMatchObject({ code });
  }

  beforeAll(async () => {
    const target = duelsDatabaseUrl(baseUrl!);
    const admin = createDatabase(baseUrl!, { max: 1 });
    const exists = await admin.db.execute(
      sql`SELECT 1 FROM pg_database WHERE datname = ${target.name}`,
    );
    if (exists.length === 0) {
      await admin.db.execute(sql.raw(`CREATE DATABASE "${target.name}"`));
    }
    await admin.close();

    const reset = createDatabase(target.url, { max: 1 });
    await dropEverything(reset.db);
    await reset.close();
    await runMigrations(target.url);
    handle = createDatabase(target.url, { max: 2 });
    await seedAll(handle.db);

    Object.assign(process.env, {
      DATABASE_URL: target.url,
      APP_URL: 'http://localhost:3999',
      BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
      SPEECH_PROVIDER: 'mock',
      FOUNDER_EMAILS: ' Founder@Example.test , second-founder@example.test',
      VIP_EMAILS: ' VIP@Example.test ',
    });
    career = await import('./career');
    service = await import('./service');
    settlement = await import('./settlement');
    views = await import('./view');
    voice = await import('../voice');
    notifications = await import('../notifications');
    frames = await import('../frames-server');
    referrals = await import('../referrals');
    polls = await import('../polls');
    postsLib = await import('../posts');
    suspensions = await import('../suspensions');
    groupsLib = await import('../groups');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('plays against the library bot, which answers with a real verse on the right letter', async () => {
    const player = await user('لاعب');
    const duelId = await service.createDuel(player, {
      opponent: 'library',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });

    // Typed, so it is not accepted on its own: confirm, then the bot accepts it.
    await service.submitText(player, duelId, 1, CORPUS.qifa);
    expect((await state(duelId)).turn).toMatchObject({ phase: 'confirming' });
    await service.confirmVerse(player, duelId, 1);
    const after = await state(duelId);
    expect(after.history.map((turn) => [turn.seat, turn.verdict])).toEqual([
      [0, 'valid'],
      [1, 'valid'],
    ]);
    const bot = after.history[1]!;
    expect(bot.requiredLetter).toBe('ل');
    expect(bot.verse).toMatchObject({
      source: 'library',
      recognition: 'verified',
      firstLetter: 'ل',
    });
    expect(after.turn).toMatchObject({ seat: 0, number: 3, requiredLetter: bot.verse!.lastLetter });

    // The log, the snapshot and the turn rows agree.
    const [duel] = await handle.db.select().from(schema.duels).where(eq(schema.duels.id, duelId));
    const events = await handle.db
      .select()
      .from(schema.duelEvents)
      .where(eq(schema.duelEvents.duelId, duelId));
    expect(events.map((event) => event.seq)).toEqual(events.map((_, index) => index + 1));
    expect(duel!.lastEventSeq).toBe(events.length);
    expect(duel!.deadlineAt?.toISOString()).toBe(after.turn!.deadline);
    const turns = await handle.db
      .select()
      .from(schema.duelTurns)
      .where(eq(schema.duelTurns.duelId, duelId));
    expect(turns).toHaveLength(2);
    expect(turns.every((turn) => turn.verdict === 'valid' && turn.verseId !== null)).toBe(true);
    expect(
      turns
        .sort((a, b) => a.turnNumber - b.turnNumber)
        .map((turn) => [turn.textSource, turn.reviewOutcome]),
    ).toEqual([
      ['typed', 'library_bot'],
      ['library', null],
    ]);

    const view = await views.getDuelView(duelId, player);
    expect(view).toMatchObject({ viewerSeat: 0, mockRecognizer: true, canRecord: false });
    expect(view!.players[1]).toMatchObject({
      kind: 'library_bot',
      name: 'المُساجِل',
      botLevel: 'medium',
    });
    expect(view!.history[0]?.verse?.corpus?.poetName).toBeTruthy();

    // Someone else cannot see it.
    expect(await views.getDuelView(duelId, await user('غريب'))).toBeNull();
  });

  it('previews a verse without touching the duel: library text, rule problems, whose turn', async () => {
    const host = await user('مضيف المعاينة');
    const guest = await user('ضيف المعاينة');
    const duelId = await service.createDuel(host, {
      opponent: 'friend',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 45,
      strikesToLose: 2,
    });
    const code = (await views.getDuelView(duelId, host))!.inviteCode!;
    await service.joinDuel(guest, code);
    const before = await state(duelId);

    // Heard unvoweled, on one line: it comes back as the library has it, voweled and split.
    const known = await service.previewText(guest, duelId, 1, CORPUS.qifa.replace(' *** ', ' '));
    expect(known).toMatchObject({ recognition: 'verified', problem: null });
    expect(known.sadr).toBe('قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ');
    expect(known.ajuz).toBe('بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ');
    expect(known.library).toMatchObject({ sadr: known.sadr, ajuz: known.ajuz });

    const unknown = await service.previewText(guest, duelId, 1, ORIGINAL);
    expect(unknown.library).toBeNull();
    expect(unknown.recognition).not.toBe('verified');

    await expectCode(service.previewText(host, duelId, 1, CORPUS.qifa), 'not_your_turn');
    await expectCode(service.previewText(guest, duelId, 2, CORPUS.qifa), 'stale_turn');
    await expectCode(service.previewText(guest, duelId, 1, 'hello'), 'bad_text');
    expect(await state(duelId)).toEqual(before);

    // Once the verse is said, the same verse breaks the no-repeat rule.
    await service.submitText(guest, duelId, 1, CORPUS.qifa);
    await service.confirmVerse(guest, duelId, 1);
    await service.reviewVerse(host, duelId, 1, true);
    const repeat = await service.previewText(host, duelId, 2, CORPUS.qifa);
    expect(repeat.problem).not.toBeNull();
  });

  it('runs a friend duel: invite, guest starts, unverified verse, challenge, dispute', async () => {
    const host = await user('المضيف');
    const guest = await user('الضيف');
    const duelId = await service.createDuel(host, {
      opponent: 'friend',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 45,
      strikesToLose: 2,
    });
    const hostView = await views.getDuelView(duelId, host);
    expect(hostView).toMatchObject({ status: 'lobby', isCreator: true });
    const code = hostView!.inviteCode!;
    await expectCode(service.joinDuel(host, code), 'own_duel');

    expect(await service.joinDuel(guest, code)).toBe(duelId);
    expect(await service.joinDuel(guest, code)).toBe(duelId); // idempotent
    await expectCode(service.joinDuel(await user('ثالث'), code), 'duel_full');
    expect((await state(duelId)).turn).toMatchObject({ seat: 1, number: 1 });

    await expectCode(service.submitText(host, duelId, 1, CORPUS.qifa), 'not_your_turn');
    await service.submitText(guest, duelId, 1, ORIGINAL);
    expect((await state(duelId)).turn).toMatchObject({ phase: 'confirming' });
    await expectCode(service.confirmVerse(guest, duelId, 2), 'stale_turn');
    await service.confirmVerse(guest, duelId, 1);
    expect((await state(duelId)).turn).toMatchObject({ phase: 'reviewing' });
    const reviewing = await views.getDuelView(duelId, host);
    expect(reviewing!.turn?.pending).toMatchObject({ recognition: 'none', problem: null });

    await expectCode(service.reviewVerse(guest, duelId, 1, true), 'not_reviewer');
    await service.reviewVerse(host, duelId, 1, false);
    const after = await state(duelId);
    expect(after.history[0]).toMatchObject({ verdict: 'disputed', points: 0 });
    expect(after.players[1].strikes).toBe(0);
    expect(after.turn).toMatchObject({ seat: 0, requiredLetter: null });

    await service.forfeitDuel(host, duelId);
    const participants = await handle.db
      .select()
      .from(schema.duelParticipants)
      .where(eq(schema.duelParticipants.duelId, duelId));
    expect(Object.fromEntries(participants.map((row) => [row.seat, row.result]))).toEqual({
      0: 'abandoned',
      1: 'won',
    });
    await expectCode(service.passTurn(guest, duelId, 2), 'not_active');
  });

  it('records a verse: consent first, mock transcript, typed correction, private audio', async () => {
    const player = await user('المنشد');
    const duelId = await service.createDuel(player, {
      opponent: 'library',
      mode: 'same_letter',
      letter: 'ع',
      turnSeconds: 60,
      strikesToLose: 3,
    });
    const clip = { bytes: WEBM, mimeType: 'audio/webm', durationMs: 3000 };
    await expectCode(service.submitRecording(player, duelId, 1, clip), 'consent_required');

    await handle.db.insert(schema.consents).values({
      userId: player,
      kind: 'audio_recording',
      policyVersion: voice.recordingPolicyVersion(),
    });
    await service.submitRecording(player, duelId, 1, clip);

    // The mock hears nothing: the player is asked to type what they recited.
    let current = await state(duelId);
    expect(current.turn).toMatchObject({ phase: 'confirming' });
    expect(current.turn!.pending).toMatchObject({ recognition: 'failed', source: 'speech' });
    const assetId = current.turn!.pending!.audioAssetId!;
    const [asset] = await handle.db
      .select()
      .from(schema.audioAssets)
      .where(eq(schema.audioAssets.id, assetId));
    expect(asset).toMatchObject({ status: 'ready', visibility: 'private', ownerId: player });
    expect(asset!.deleteAfter!.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    expect(await voice.getAudioStorage().get(asset!.storageKey)).toEqual(WEBM);
    // A stranger who knows the duel's id cannot attach a correction to the recording.
    await expectCode(service.submitText(await user('غريب'), duelId, 1, CORPUS.ala), 'not_found');
    expect(
      await handle.db
        .select({ source: schema.transcripts.source })
        .from(schema.transcripts)
        .where(eq(schema.transcripts.audioAssetId, assetId)),
    ).toEqual([{ source: 'asr' }]);
    const [heard] = await handle.db
      .select()
      .from(schema.transcripts)
      .where(eq(schema.transcripts.audioAssetId, assetId));
    expect(heard).toMatchObject({ source: 'asr', provider: 'mock', isMock: true, text: '' });
    await expectCode(service.confirmVerse(player, duelId, 1), 'empty_verse');

    // The typed correction is identified, but it is the player's text: it is
    // confirmed and reviewed (here by the bot) like any typed verse.
    await service.submitText(player, duelId, 1, CORPUS.ala);
    current = await state(duelId);
    expect(current.turn).toMatchObject({ phase: 'confirming' });
    expect(current.turn!.pending).toMatchObject({ recognition: 'verified', source: 'corrected' });
    await service.confirmVerse(player, duelId, 1);
    current = await state(duelId);
    expect(current.history[0]).toMatchObject({ verdict: 'valid', seat: 0, review: 'library_bot' });
    expect(current.history[0]!.verse).toMatchObject({ source: 'corrected', audioAssetId: assetId });
    const [correction] = await handle.db
      .select()
      .from(schema.transcripts)
      .where(
        and(
          eq(schema.transcripts.audioAssetId, assetId),
          eq(schema.transcripts.source, 'user_correction'),
        ),
      );
    expect(correction?.correctsId).toBe(heard!.id);
    const [turn] = await handle.db
      .select()
      .from(schema.duelTurns)
      .where(and(eq(schema.duelTurns.duelId, duelId), eq(schema.duelTurns.turnNumber, 1)));
    expect(turn).toMatchObject({
      verdict: 'valid',
      audioAssetId: assetId,
      transcriptId: correction!.id,
      textSource: 'corrected',
      reviewOutcome: 'library_bot',
    });
    expect(turn!.recognitionId).not.toBeNull();

    const view = await views.getDuelView(duelId, player);
    expect(view!.history.at(-1)?.verse?.audioUrl).toBe(`/api/audio/${assetId}`);
  });

  it('sends a typed library verse to the opponent: challenged, it is never attributed', async () => {
    const { host, guest, duelId } = await friendDuel();
    await service.submitText(guest, duelId, 1, CORPUS.qifa);
    await service.confirmVerse(guest, duelId, 1);
    let current = await state(duelId);
    expect(current.history).toHaveLength(0);
    expect(current.turn).toMatchObject({ phase: 'reviewing' });
    const reviewing = await views.getDuelView(duelId, host);
    expect(reviewing!.turn!.pending).toMatchObject({ recognition: 'verified', source: 'typed' });

    await service.reviewVerse(host, duelId, 1, false);
    current = await state(duelId);
    expect(current.history[0]).toMatchObject({ verdict: 'disputed', review: 'challenged' });
    const [row] = await turnRow(duelId, 1);
    expect(row).toMatchObject({
      verdict: 'disputed',
      verseId: null,
      textSource: 'typed',
      reviewOutcome: 'challenged',
    });

    // The database itself refuses to attribute a turn that did not count.
    const [anyVerse] = await handle.db
      .select({ id: schema.verses.id })
      .from(schema.verses)
      .limit(1);
    await expect(
      handle.db
        .update(schema.duelTurns)
        .set({ verseId: anyVerse!.id })
        .where(eq(schema.duelTurns.id, row!.id)),
    ).rejects.toThrow();
    // …and a valid turn of typed text that nobody reviewed.
    await expect(
      handle.db
        .update(schema.duelTurns)
        .set({ verdict: 'valid', reviewOutcome: null })
        .where(eq(schema.duelTurns.id, row!.id)),
    ).rejects.toThrow();
  });

  it('accepted on review, a typed library verse counts and is attributed', async () => {
    const { host, guest, duelId } = await friendDuel();
    await service.submitText(guest, duelId, 1, CORPUS.qifa);
    await service.confirmVerse(guest, duelId, 1);
    await service.reviewVerse(host, duelId, 1, true);
    const current = await state(duelId);
    expect(current.history[0]).toMatchObject({ verdict: 'valid', points: 2, review: 'accepted' });
    const [row] = await turnRow(duelId, 1);
    expect(row).toMatchObject({ verdict: 'valid', textSource: 'typed', reviewOutcome: 'accepted' });
    expect(row!.verseId).not.toBeNull();
    const view = await views.getDuelView(duelId, host);
    expect(view!.history[0]).toMatchObject({ verdict: 'valid', review: 'accepted' });
    expect(view!.history[0]!.verse).toMatchObject({ recognition: 'verified', source: 'typed' });
  });

  it('never verifies the exact text of a corpus record that is not editorially verified', async () => {
    const [qifa] = await handle.db
      .select({ poemId: schema.verses.poemId })
      .from(schema.verses)
      .where(sql`${schema.verses.textNorm} LIKE 'قفا نبك%'`);
    await handle.db
      .update(schema.poems)
      .set({ verificationStatus: 'unreviewed' })
      .where(eq(schema.poems.id, qifa!.poemId));
    try {
      const { host, guest, duelId } = await friendDuel();
      await service.submitText(guest, duelId, 1, CORPUS.qifa);
      const pending = (await state(duelId)).turn!.pending!;
      expect(pending.recognition).not.toBe('verified');
      await service.confirmVerse(guest, duelId, 1);
      await service.reviewVerse(host, duelId, 1, true);
      const current = await state(duelId);
      expect(current.history[0]).toMatchObject({ verdict: 'accepted_unverified', points: 1 });
      const [row] = await turnRow(duelId, 1);
      expect(row!.verseId).toBeNull();
    } finally {
      await handle.db
        .update(schema.poems)
        .set({ verificationStatus: 'verified' })
        .where(eq(schema.poems.id, qifa!.poemId));
    }
  });

  it('times a turn out when its deadline has passed', async () => {
    const host = await user('أ');
    const guest = await user('ب');
    const duelId = await service.createDuel(host, {
      opponent: 'friend',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 45,
      strikesToLose: 1,
    });
    await service.joinDuel(guest, (await views.getDuelView(duelId, host))!.inviteCode!);

    // Pretend the guest's clock ran out a minute ago.
    const stale = await state(duelId);
    stale.turn!.deadline = new Date(Date.now() - 60_000).toISOString();
    await handle.db.update(schema.duels).set({ state: stale }).where(eq(schema.duels.id, duelId));

    await service.tickDuel(duelId);
    const after = await state(duelId);
    expect(after.history[0]).toMatchObject({ seat: 1, verdict: 'timed_out' });
    expect(after.result).toEqual({ winner: 0, reason: 'strikes' });
    const [duel] = await handle.db.select().from(schema.duels).where(eq(schema.duels.id, duelId));
    expect(duel).toMatchObject({ status: 'finished', deadlineAt: null });
    expect(duel!.endedAt).not.toBeNull();
  });

  it('keeps the chosen practice level, and names the opponent by it', async () => {
    const player = await user('المتحدي');
    const duelId = await service.createDuel(player, {
      opponent: 'library',
      botLevel: 'hard',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    const view = await views.getDuelView(duelId, player);
    expect(view!.players[1]).toMatchObject({
      kind: 'library_bot',
      name: 'الجهبذ',
      botLevel: 'hard',
    });
    const [mine] = await views.listMyDuels(player);
    expect(mine).toMatchObject({ opponentName: 'الجهبذ', opponentIsBot: true });
  });

  it('rejects rules outside the offered options', async () => {
    const player = await user('ج');
    await expectCode(
      service.createDuel(player, {
        opponent: 'library',
        mode: 'same_letter',
        letter: null,
        turnSeconds: 60,
        strikesToLose: 3,
      }),
      'invalid_rules',
    );
    await expectCode(
      service.createDuel(player, {
        opponent: 'library',
        mode: 'last_letter',
        letter: null,
        turnSeconds: 61,
        strikesToLose: 3,
      }),
      'invalid_rules',
    );
  });

  it('sweeps expired active duels when no player is connected', async () => {
    const player = await user('المرابط');
    const duelId = await service.createDuel(player, {
      opponent: 'library',
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });

    const [before] = await handle.db
      .select({ state: schema.duels.state, lastEventSeq: schema.duels.lastEventSeq })
      .from(schema.duels)
      .where(eq(schema.duels.id, duelId));
    const state = before!.state as DuelState;
    expect(state.turn?.phase).toBe('reciting');

    const past = new Date(Date.now() - 15_000);
    await handle.db
      .update(schema.duels)
      .set({
        deadlineAt: past,
        state: {
          ...state,
          turn: state.turn ? { ...state.turn, deadline: past.toISOString() } : null,
        },
      })
      .where(eq(schema.duels.id, duelId));

    const swept = await service.sweepExpiredDuels(new Date());
    expect(swept.checked).toBeGreaterThanOrEqual(1);
    expect(swept.errors).toBe(0);

    const [after] = await handle.db
      .select({ state: schema.duels.state, lastEventSeq: schema.duels.lastEventSeq })
      .from(schema.duels)
      .where(eq(schema.duels.id, duelId));
    expect(after!.lastEventSeq).toBeGreaterThan(before!.lastEventSeq);
  });

  it('recovers full duel snapshot with monotonic seq on reconnect after missed turns', async () => {
    const host = await user('المضيف');
    const guest = await user('الضيف');
    const duelId = await service.createDuel(host, {
      opponent: 'friend',
      mode: 'last_letter',
      letter: 'م',
      turnSeconds: 60,
      strikesToLose: 3,
    });
    const invite = (await views.getDuelView(duelId, host))!.inviteCode!;
    await service.joinDuel(guest, invite);

    const initialView = await views.getDuelView(duelId, guest);
    expect(initialView!.status).toBe('active');
    const initialSeq = initialView!.seq;

    // Guest (seat 1) disconnects while host or guest advances; here guest submits before disconnecting.
    await service.submitText(guest, duelId, 1, CORPUS.qifa);

    // On reconnect, host fetches a fresh snapshot and sees the updated seq and turn/history.
    const reconnected = await views.getDuelView(duelId, host);
    expect(reconnected!.seq).toBeGreaterThan(initialSeq);
    expect(reconnected!.history.length + (reconnected!.turn ? 1 : 0)).toBeGreaterThanOrEqual(1);
  });

  /** Turn a friend duel into one the matchmaking queue made: it moves the main rating. */
  async function asMatched(duelId: string) {
    await handle.db
      .update(schema.duels)
      .set({ ladder: 'matchmaking' })
      .where(eq(schema.duels.id, duelId));
  }

  it('keeps ranked duels between friends on their own rating', async () => {
    const host = await user('صديق١');
    const guest = await user('صديق٢');
    await handle.db.transaction((tx) => settlement.ensureActiveSeasonId(tx));
    // Friends playing each other often must not use up the pair's matchmaking allowance either.
    for (let i = 0; i < 5; i++) {
      const id = await service.createDuel(host, {
        opponent: 'friend',
        isRanked: true,
        mode: 'last_letter',
        letter: null,
        turnSeconds: 60,
        strikesToLose: 3,
      });
      await service.joinDuel(guest, (await views.getDuelView(id, host))!.inviteCode!);
      if (i === 4) await asMatched(id);
      await service.submitText(guest, id, 1, CORPUS.qifa);
      await service.confirmVerse(guest, id, 1);
      await service.reviewVerse(host, id, 1, true);
      await service.forfeitDuel(host, id);
      const view = (await views.getDuelView(id, guest))!;
      expect(view.betweenFriends).toBe(i < 4);
      expect(view.progression!.ratingDelta).toBeGreaterThan(i === 3 ? -1 : 0);
      if (i !== 0) continue;

      const [stats] = await handle.db
        .select()
        .from(schema.playerDuelStats)
        .where(eq(schema.playerDuelStats.userId, guest));
      expect(stats).toMatchObject({
        rating: 1000,
        peakRating: 1000,
        rankedPlayed: 0,
        friendPlayed: 1,
        friendWins: 1,
        wins: 1,
      });
      expect(stats!.friendRating).toBeGreaterThan(1000);
      expect(view.players[1]!.rating).toBe(stats!.friendRating);
      expect(
        await handle.db
          .select()
          .from(schema.seasonStandings)
          .where(eq(schema.seasonStandings.userId, guest)),
      ).toEqual([]);
      const ids = async (scope: 'season' | 'friends') =>
        (await career.getLeaderboard(scope, 100)).entries.map((entry) => entry.userId);
      expect(await ids('friends')).toEqual(expect.arrayContaining([host, guest]));
      expect(await ids('season')).not.toContain(guest);
      expect((await career.getPlayerDuelCareer(guest, null)).friendRating).toBe(
        stats!.friendRating,
      );
    }
    const [after] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, guest));
    expect(after).toMatchObject({ rankedPlayed: 1, friendPlayed: 4 });
    expect(after!.rating).toBeGreaterThan(1000);
  });

  it('settles ranked human duels into lifetime & seasonal stats and keeps bot duels XP-only', async () => {
    const host = await user('المتنافس١');
    const guest = await user('المتنافس٢');

    // Ranked friend duel: guest starts, submits a verse, host forfeits -> guest wins after 1 turn.
    const rankedId = await service.createDuel(host, {
      opponent: 'friend',
      isRanked: true,
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await asMatched(rankedId);
    const code = (await views.getDuelView(rankedId, host))!.inviteCode!;
    await service.joinDuel(guest, code);
    await service.submitText(guest, rankedId, 1, CORPUS.qifa);
    await service.confirmVerse(guest, rankedId, 1);
    await service.reviewVerse(host, rankedId, 1, true);
    await service.forfeitDuel(host, rankedId);

    const guestView = await views.getDuelView(rankedId, guest);
    expect(guestView!.isRanked).toBe(true);
    expect(guestView!.progression).not.toBeNull();
    expect(guestView!.progression!.ratingDelta).toBeGreaterThan(0);
    expect(guestView!.progression!.xpEarned).toBeGreaterThan(0);

    const [hostStats] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, host));
    const [guestStats] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, guest));
    expect(guestStats!.rating).toBeGreaterThan(1000);
    expect(hostStats!.rating).toBeLessThan(1000);
    expect(guestStats!.rankedPlayed).toBe(1);
    expect(hostStats!.rankedPlayed).toBe(1);

    const seasonal = await handle.db
      .select()
      .from(schema.seasonStandings)
      .where(eq(schema.seasonStandings.userId, guest));
    expect(seasonal).toHaveLength(1);
    expect(seasonal[0]!.rating).toBeGreaterThan(1000);

    // Sweeping an already-settled duel is a no-op (idempotent).
    await service.sweepExpiredDuels(new Date());
    const [guestAfterSweep] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, guest));
    expect(guestAfterSweep!.xp).toBe(guestStats!.xp);
    expect(guestAfterSweep!.rating).toBe(guestStats!.rating);

    // Bot duel: even if isRanked: true is passed, rating & rankedPlayed never change.
    const botDuelId = await service.createDuel(guest, {
      opponent: 'library',
      isRanked: true,
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await service.submitText(guest, botDuelId, 1, CORPUS.qifa);
    await service.confirmVerse(guest, botDuelId, 1);
    await service.forfeitDuel(guest, botDuelId);

    const [guestAfterBot] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, guest));
    expect(guestAfterBot!.rating).toBe(guestStats!.rating);
    expect(guestAfterBot!.rankedPlayed).toBe(1);
    expect(guestAfterBot!.xp).toBeGreaterThan(guestStats!.xp);
  });

  it('handles 0-turn forfeits, symmetric repeat-opponent decay, and concurrent sweeps safely', async () => {
    const a = await user('المكرر١');
    const b = await user('المكرر٢');

    // 1. 0-turn forfeit: no rating change, does not count toward repeat-opponent decay.
    const d0 = await service.createDuel(a, {
      opponent: 'friend',
      isRanked: true,
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await service.joinDuel(b, (await views.getDuelView(d0, a))!.inviteCode!);
    await service.forfeitDuel(b, d0);
    const [a0] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, a));
    expect(a0!.rating).toBe(1000);
    expect(a0!.rankedPlayed).toBe(0);

    // 2. Repeat-opponent decay across 5 ranked duels (swapping host/guest seats).
    const deltas: number[] = [];
    for (let i = 0; i < 5; i++) {
      const creator = i % 2 === 0 ? a : b;
      const joiner = i % 2 === 0 ? b : a;
      const id = await service.createDuel(creator, {
        opponent: 'friend',
        isRanked: true,
        mode: 'last_letter',
        letter: null,
        turnSeconds: 60,
        strikesToLose: 3,
      });
      await asMatched(id);
      await service.joinDuel(joiner, (await views.getDuelView(id, creator))!.inviteCode!);
      // Joiner (seat 1) always starts turn 1.
      await service.submitText(joiner, id, 1, CORPUS.qifa);
      await service.confirmVerse(joiner, id, 1);
      await service.reviewVerse(creator, id, 1, true);
      await service.forfeitDuel(creator, id);
      const joinerView = await views.getDuelView(id, joiner);
      deltas.push(joinerView!.progression!.ratingDelta);
    }
    // 5th match in 24h has priorMatches24h = 4 -> 0 rating delta.
    expect(deltas[0]!).toBeGreaterThan(0);
    expect(deltas[4]).toBe(0);

    // 3. Concurrent sweeps on an expired ranked duel settle exactly once.
    const expId = await service.createDuel(a, {
      opponent: 'friend',
      isRanked: true,
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 1,
    });
    await service.joinDuel(b, (await views.getDuelView(expId, a))!.inviteCode!);
    await service.submitText(b, expId, 1, CORPUS.qifa);
    await service.confirmVerse(b, expId, 1);
    await service.reviewVerse(a, expId, 1, true);

    const [beforeExp] = await handle.db
      .select({ state: schema.duels.state })
      .from(schema.duels)
      .where(eq(schema.duels.id, expId));
    const st = beforeExp!.state as DuelState;
    const past = new Date(Date.now() - 15_000);
    await handle.db
      .update(schema.duels)
      .set({
        deadlineAt: past,
        state: { ...st, turn: st.turn ? { ...st.turn, deadline: past.toISOString() } : null },
      })
      .where(eq(schema.duels.id, expId));

    const [beforeStats] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, b));

    await Promise.all([
      service.sweepExpiredDuels(new Date()),
      service.sweepExpiredDuels(new Date()),
    ]);

    const [afterStats] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, b));
    expect(afterStats!.wins).toBe(beforeStats!.wins + 1);
  });

  it('needs an active season for matched duels, not for duels between friends', async () => {
    const p = await user('الموسم');
    await handle.db.update(schema.duelSeasons).set({ status: 'ended' });
    await expect(
      handle.db.transaction((tx) => settlement.ensureActiveSeasonId(tx)),
    ).rejects.toThrow(/No active ranked season/);
    await service.createDuel(p, {
      opponent: 'friend',
      isRanked: true,
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await handle.db.update(schema.duelSeasons).set({ status: 'active' });
  });

  it('unlocks achievements on settlement and builds career and leaderboard views', async () => {
    const winner = await user('فائز');
    const loser = await user('خاسر');
    const outsider = await user('زائر');
    const duelId = await service.createDuel(winner, {
      opponent: 'friend',
      isRanked: true,
      mode: 'last_letter',
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    });
    await asMatched(duelId);
    await service.joinDuel(loser, (await views.getDuelView(duelId, winner))!.inviteCode!);
    await service.submitText(loser, duelId, 1, CORPUS.qifa);
    await service.confirmVerse(loser, duelId, 1);
    await service.reviewVerse(winner, duelId, 1, true);
    await service.forfeitDuel(loser, duelId);

    const unlocked = await handle.db
      .select()
      .from(schema.playerAchievements)
      .where(eq(schema.playerAchievements.userId, winner));
    expect(unlocked.map((row) => row.achievementKey)).toContain('first_win');

    const winnerCareer = await career.getPlayerDuelCareer(winner, winner);
    expect(winnerCareer.wins).toBe(1);
    expect(winnerCareer.rankedPlayed).toBe(1);
    expect(winnerCareer.achievements.some((a) => a.key === 'first_win')).toBe(true);
    expect(winnerCareer.recentDuels).toHaveLength(1);
    expect(winnerCareer.recentDuels[0]!.recapVisible).toBe(true);

    const outsiderView = await career.getPlayerDuelCareer(winner, outsider);
    expect(outsiderView.recentDuels[0]!.recapVisible).toBe(false);

    const board = await career.getLeaderboard('season', 20);
    expect(board.season).not.toBeNull();
    expect(board.entries.some((entry) => entry.userId === winner)).toBe(true);
  });

  it('notifies the host when a friend joins, and both players of the result and achievements', async () => {
    const { host, guest, duelId } = await friendDuel();
    const hostInbox = await notifications.listNotifications(host);
    expect(hostInbox.map((n) => [n.kind, n.duelId])).toEqual([['duel_joined', duelId]]);
    expect(await notifications.listNotifications(guest)).toEqual([]);

    await service.submitText(guest, duelId, 1, CORPUS.qifa);
    await service.confirmVerse(guest, duelId, 1);
    await service.reviewVerse(host, duelId, 1, true);
    await service.forfeitDuel(guest, duelId);

    const hostKinds = (await notifications.listNotifications(host)).map((n) => [n.kind, n.data]);
    expect(hostKinds).toContainEqual(['duel_result', { result: 'won' }]);
    expect(hostKinds).toContainEqual(['achievement', { achievementKey: 'first_win' }]);
    const guestKinds = (await notifications.listNotifications(guest)).map((n) => [n.kind, n.data]);
    expect(guestKinds).toEqual([['duel_result', { result: 'lost' }]]);
    expect(await notifications.unreadNotificationCount(host)).toBe(3);

    await notifications.markAllNotificationsRead(host);
    expect(await notifications.unreadNotificationCount(host)).toBe(0);
    expect((await notifications.listNotifications(host)).every((n) => !n.unread)).toBe(true);
  });

  it('groups likes, skips self-notifications, and hides what the reader can no longer see', async () => {
    const author = await user('كاتب');
    const fans = [await user('معجب١'), await user('معجب٢'), await user('معجب٣')];
    const [post] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: author,
        kind: 'thought',
        body: 'خاطرة عن الليل',
        attribution: 'original',
      })
      .returning({ id: schema.posts.id });
    const like = (actorId: string) =>
      notifications.notify({
        recipientId: author,
        actorId,
        kind: 'like',
        postId: post!.id,
        groupKey: `like:${post!.id}`,
      });

    await like(author); // one's own like is never a notification
    for (const fan of fans) {
      await handle.db.insert(schema.postReactions).values({ postId: post!.id, userId: fan });
      await like(fan);
    }
    let inbox = await notifications.listNotifications(author);
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'like', likeCount: 3, postExcerpt: 'خاطرة عن الليل' });
    expect(inbox[0]!.actor?.displayName).toBe('معجب٣');

    // Once read, a new like starts a fresh notification.
    await notifications.markAllNotificationsRead(author);
    await like(fans[0]!);
    expect(await notifications.listNotifications(author)).toHaveLength(2);
    expect(await notifications.unreadNotificationCount(author)).toBe(1);

    // A block hides the blocked reader's notifications; a deleted post hides its own.
    await notifications.notify({ recipientId: author, actorId: fans[1]!, kind: 'follow' });
    await handle.db.insert(schema.blocks).values({ blockerId: author, blockedId: fans[1]! });
    inbox = await notifications.listNotifications(author);
    expect(inbox.some((n) => n.kind === 'follow')).toBe(false);
    await handle.db
      .update(schema.posts)
      .set({ deletedAt: new Date() })
      .where(eq(schema.posts.id, post!.id));
    expect(await notifications.listNotifications(author)).toEqual([]);
    expect(await notifications.unreadNotificationCount(author)).toBe(0);
  });

  it('rolls over the active season, soft-resets seasonal rating, and preserves lifetime stats', async () => {
    const player = await user('بطل_الموسم');
    const [active] = await handle.db
      .select()
      .from(schema.duelSeasons)
      .where(eq(schema.duelSeasons.status, 'active'));
    expect(active).toBeDefined();

    await handle.db
      .insert(schema.playerDuelStats)
      .values({ userId: player, rating: 1400, peakRating: 1400, wins: 8, rankedPlayed: 12 })
      .onConflictDoUpdate({
        target: schema.playerDuelStats.userId,
        set: { rating: 1400, peakRating: 1400, wins: 8, rankedPlayed: 12 },
      });
    await handle.db
      .insert(schema.seasonStandings)
      .values({
        seasonId: active!.id,
        userId: player,
        rating: 1400,
        peakRating: 1400,
        wins: 8,
        rankedPlayed: 12,
      })
      .onConflictDoUpdate({
        target: [schema.seasonStandings.seasonId, schema.seasonStandings.userId],
        set: { rating: 1400, peakRating: 1400, wins: 8, rankedPlayed: 12 },
      });

    const rolled = await settlement.rolloverSeason(handle.db, new Date());
    expect(rolled.endedSeasonSlug).toBe(active!.slug);
    expect(rolled.newSeasonSlug).not.toBe(active!.slug);

    const [lifetime] = await handle.db
      .select()
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, player));
    expect(lifetime!.rating).toBe(1400);
    expect(lifetime!.wins).toBe(8);

    const [newSeason] = await handle.db
      .select()
      .from(schema.duelSeasons)
      .where(eq(schema.duelSeasons.slug, rolled.newSeasonSlug));
    expect(newSeason?.status).toBe('active');

    const [newStanding] = await handle.db
      .select()
      .from(schema.seasonStandings)
      .where(
        and(
          eq(schema.seasonStandings.seasonId, newSeason!.id),
          eq(schema.seasonStandings.userId, player),
        ),
      );
    // Soft reset toward 1000: 1000 + (1400 - 1000) * 0.5 = 1200
    expect(newStanding?.rating).toBe(1200);
    expect(newStanding?.wins).toBe(0);
  });

  it('earns avatar frames from activity, crowns the champion, and wears only earned frames', async () => {
    const reader = await user('قارئ الأوسمة');
    // Seven consecutive days, each at 23:00 in Riyadh (20:00 UTC): a streak and seven nights.
    for (let day = 0; day < 7; day += 1) {
      await handle.db.insert(schema.posts).values({
        authorId: reader,
        kind: 'thought',
        body: `خاطرة الليلة ${day + 1}`,
        attribution: 'original',
        createdAt: new Date(Date.UTC(2026, 10, 1 + day, 20, 0)),
      });
    }
    const progress = await frames.frameProgress(handle.db, reader);
    expect(progress).toMatchObject({
      'night-reader': 7,
      'high-achiever': 7,
      'majlis-member': 7,
      'poetry-lover': 0,
    });
    expect((await frames.syncFrames(handle.db, reader)).sort()).toEqual([
      'high-achiever',
      'night-reader',
    ]);
    expect(await frames.syncFrames(handle.db, reader)).toEqual([]);
    const inbox = await notifications.listNotifications(reader);
    expect(
      inbox
        .filter((n) => n.kind === 'frame')
        .map((n) => n.data?.frameKey)
        .sort(),
    ).toEqual(['high-achiever', 'night-reader']);

    expect(await frames.setWornFrame(reader, 'gem')).toBe(false);
    expect(await frames.setWornFrame(reader, 'night-reader')).toBe(true);
    const [worn] = await handle.db
      .select({ frameKey: schema.profiles.frameKey })
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, reader));
    expect(worn?.frameKey).toBe('night-reader');

    // The season's top ranked player is crowned when it ends.
    const [season] = await handle.db
      .select({ id: schema.duelSeasons.id })
      .from(schema.duelSeasons)
      .where(eq(schema.duelSeasons.status, 'active'));
    await handle.db
      .insert(schema.seasonStandings)
      .values({ seasonId: season!.id, userId: reader, rating: 3000, rankedPlayed: 4, wins: 4 });
    await settlement.rolloverSeason(handle.db);
    expect((await frames.getEarnedFrames(reader)).map((f) => f.key)).toContain('crown');
  });

  it('gives the reserved founder frame only to the founder emails, and puts it on', async () => {
    const founderId = randomUUID();
    await handle.db
      .insert(schema.users)
      .values({ id: founderId, name: 'المؤسس', email: 'founder@example.test' });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: founderId, handle: `f${founderId.slice(0, 8)}`, displayName: 'المؤسس' });
    const someone = await user('قارئ عادي');

    expect(await frames.syncFrames(handle.db, founderId)).toEqual(['founder']);
    expect(await frames.syncFrames(handle.db, someone)).toEqual([]);
    const [profile] = await handle.db
      .select({ frameKey: schema.profiles.frameKey })
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, founderId));
    expect(profile?.frameKey).toBe('founder');
    expect(await frames.setWornFrame(someone, 'founder')).toBe(false);
  });

  it('sends a challenge to one reader: notified, theirs alone, expiring, declinable', async () => {
    const rules = {
      opponent: 'friend' as const,
      mode: 'last_letter' as const,
      letter: null,
      turnSeconds: 60,
      strikesToLose: 3,
    };
    const host = await user('المتحدّي');
    const target = await user('المدعو');
    const stranger = await user('غريب');
    const targetHandle = (
      await handle.db
        .select({ h: schema.profiles.handle })
        .from(schema.profiles)
        .where(eq(schema.profiles.userId, target))
    )[0]!.h;

    await expectCode(
      service.createDuel(host, rules, { inviteeHandle: 'nobody_here', ttlMinutes: 60 }),
      'invitee_not_found',
    );
    await expectCode(
      service.createDuel(host, rules, { inviteeHandle: targetHandle, ttlMinutes: 7 }),
      'invalid_rules',
    );

    const duelId = await service.createDuel(host, rules, {
      inviteeHandle: targetHandle,
      ttlMinutes: 60,
    });
    // Sending again reopens the same challenge instead of piling up another.
    expect(
      await service.createDuel(host, rules, { inviteeHandle: targetHandle, ttlMinutes: 60 }),
    ).toBe(duelId);

    const inbox = await notifications.listNotifications(target);
    expect(inbox.map((n) => [n.kind, n.duelId])).toEqual([['duel_invite', duelId]]);
    expect(inbox[0]!.data?.expiresAt).toBeTruthy();
    const hostView = await views.getDuelView(duelId, host);
    expect(hostView?.invite).toMatchObject({ handle: targetHandle, displayName: 'المدعو' });
    const code = hostView!.inviteCode!;
    // The invitee, not yet a player, is sent to the invitation.
    expect(await views.pendingInviteFor(duelId, target)).toBe(code);
    expect(await views.pendingInviteFor(duelId, stranger)).toBeNull();

    // Only the invited reader may accept.
    await expectCode(service.joinDuel(stranger, code), 'not_invited');
    expect(await service.joinDuel(target, code)).toBe(duelId);
    expect((await views.getDuelView(duelId, host))?.status).toBe('active');

    // A challenge that lapses can no longer be accepted, and is closed.
    const late = await service.createDuel(host, rules, {
      inviteeHandle: targetHandle,
      ttlMinutes: 60,
    });
    await handle.db
      .update(schema.duels)
      .set({ inviteExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.duels.id, late));
    const lateCode = (await views.getDuelView(late, host))!.inviteCode!;
    await expectCode(service.joinDuel(target, lateCode), 'invite_expired');
    expect((await views.getDuelView(late, host))?.status).toBe('cancelled');

    // The sweeper closes challenges nobody opened.
    const idle = await service.createDuel(host, rules, {
      inviteeHandle: targetHandle,
      ttlMinutes: 60,
    });
    await handle.db
      .update(schema.duels)
      .set({ inviteExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.duels.id, idle));
    await service.sweepExpiredDuels();
    expect((await views.getDuelView(idle, host))?.status).toBe('cancelled');

    // Declining closes it; only the invited reader can.
    const declined = await service.createDuel(host, rules, {
      inviteeHandle: targetHandle,
      ttlMinutes: 1440,
    });
    await expectCode(service.declineDuelInvite(stranger, declined), 'not_found');
    await service.declineDuelInvite(target, declined);
    expect((await views.getDuelView(declined, host))?.status).toBe('cancelled');
  });

  it('rewards an invited friend once they are active, and unlocks the ambassador frame', async () => {
    const inviter = await user('الداعي');
    const code = await referrals.ensureReferralCode(inviter);
    expect(await referrals.ensureReferralCode(inviter)).toBe(code);

    // Unknown codes and self-invites are ignored; a reader is recorded only once.
    expect(await referrals.recordReferral(inviter, code)).toBe(false);
    expect(await referrals.recordReferral(await user('أول'), 'no-such-code')).toBe(false);
    const friends: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const friend = await user(`صديق ${i + 1}`);
      expect(await referrals.recordReferral(friend, code)).toBe(true);
      expect(await referrals.recordReferral(friend, code)).toBe(false);
      friends.push(friend);
    }
    expect(await referrals.referralStats(inviter)).toEqual({ joined: 3, counted: 0 });

    // A brand new account with a post is not counted yet: it must be a day old.
    const post = (author: string) =>
      handle.db.insert(schema.posts).values({
        authorId: author,
        kind: 'thought',
        body: 'خاطرة صديق',
        attribution: 'original',
      });
    await post(friends[0]!);
    expect(await frames.syncFrames(handle.db, friends[0]!)).toEqual([]);
    expect(await referrals.referralStats(inviter)).toEqual({ joined: 3, counted: 0 });
    expect(await notifications.listNotifications(inviter)).toEqual([]);

    // A day on, the post counts: the inviter is told, once.
    const aged = new Date(Date.now() - 2 * 86_400_000);
    await handle.db
      .update(schema.users)
      .set({ createdAt: aged })
      .where(eq(schema.users.id, friends[0]!));
    await frames.syncFrames(handle.db, friends[0]!);
    await frames.syncFrames(handle.db, friends[0]!);
    expect(await referrals.referralStats(inviter)).toEqual({ joined: 3, counted: 1 });
    const inbox = await notifications.listNotifications(inviter);
    expect(inbox.map((n) => [n.kind, n.actor?.displayName])).toEqual([['referral', 'صديق 1']]);

    // The others are counted when the inviter opens /invite (their posts came later).
    for (const friend of friends.slice(1)) {
      await post(friend);
      await handle.db
        .update(schema.users)
        .set({ createdAt: aged })
        .where(eq(schema.users.id, friend));
    }
    expect(await referrals.qualifyPending(inviter)).toBe(2);
    expect(await referrals.referralStats(inviter)).toEqual({ joined: 3, counted: 3 });
    expect(await frames.syncFrames(handle.db, inviter)).toEqual(['ambassador']);
    expect((await frames.getEarnedFrames(inviter)).map((f) => f.key)).toContain('ambassador');
  });

  it('runs a poll: one final vote each, results only for those who may see them', async () => {
    const author = await user('صاحب الاستطلاع');
    const voter = await user('مصوّت');
    const watcher = await user('مشاهد');
    const input = {
      question: 'ما أفخر بيت قالته العرب؟',
      options: ['قفا نبك', 'إذا الشعب يومًا أراد الحياة', 'على قدر أهل العزم'],
      duration: '3d' as const,
    };
    const postId = await polls.createPoll(author, input);

    // The poll rides on a visible post; nobody sees counts before voting (except the author).
    const asWatcher = await postsLib.getPost(postId, watcher);
    expect(asWatcher?.body).toBe(input.question);
    expect(asWatcher?.poll).toMatchObject({ total: null, myOptionId: null, closed: false });
    expect(asWatcher?.poll?.options.map((o) => [o.label, o.votes])).toEqual(
      input.options.map((label) => [label, null]),
    );
    const asAuthor = await postsLib.getPost(postId, author);
    expect(asAuthor?.poll).toMatchObject({ total: 0 });

    const [first, second] = asWatcher!.poll!.options;
    await polls.votePoll(voter, postId, first!.id);
    await polls.votePoll(watcher, postId, second!.id);
    await expect(polls.votePoll(voter, postId, second!.id)).rejects.toMatchObject({
      code: 'already_voted',
    });
    await expect(polls.votePoll(author, postId, randomUUID())).rejects.toMatchObject({
      code: 'bad_option',
    });

    const afterVote = await postsLib.getPost(postId, voter);
    expect(afterVote?.poll).toMatchObject({ total: 2, myOptionId: first!.id });
    expect(afterVote?.poll?.options.map((o) => o.votes)).toEqual([1, 1, 0]);
    // A guest still sees no counts.
    expect((await postsLib.getPost(postId, null))?.poll?.total).toBeNull();

    // Once voting closes, everyone sees the result and no one can vote.
    await handle.db
      .update(schema.polls)
      .set({ closesAt: new Date(Date.now() - 1000) })
      .where(eq(schema.polls.postId, postId));
    expect((await postsLib.getPost(postId, null))?.poll).toMatchObject({ closed: true, total: 2 });
    await expect(polls.votePoll(author, postId, first!.id)).rejects.toMatchObject({
      code: 'closed',
    });

    // Polls per day are limited.
    for (let i = 0; i < 4; i += 1) await polls.createPoll(author, input);
    await expect(polls.createPoll(author, input)).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('warns and suspends a reader: publishing stops, reading does not, and the team stays out of reach', async () => {
    const moderator = await user('مراجع');
    const reader = await user('قارئ');
    await handle.db
      .update(schema.users)
      .set({ role: 'moderator' })
      .where(eq(schema.users.id, moderator));
    const note = 'ألفاظ نابية في الردود';

    // A warning is recorded and sent, with no restriction.
    await suspensions.warnUser({ moderatorId: moderator, userId: reader, note });
    expect(await suspensions.activeSuspension(reader)).toBeNull();
    const [warned] = await handle.db
      .select({
        kind: schema.notifications.kind,
        actorId: schema.notifications.actorId,
        data: schema.notifications.data,
      })
      .from(schema.notifications)
      .where(eq(schema.notifications.recipientId, reader));
    expect(warned).toMatchObject({ kind: 'moderation', actorId: null });
    expect(warned?.data?.moderation).toMatchObject({ action: 'warn', note });

    // A suspension lasts the chosen days, and a poll cannot be made meanwhile by the action layer;
    // here the rule itself: it is in force now and not after it ends.
    const now = new Date('2026-01-01T10:00:00Z');
    const until = await suspensions.suspendUser(
      { moderatorId: moderator, userId: reader, note, days: 3 },
      now,
    );
    expect(until.toISOString()).toBe('2026-01-04T10:00:00.000Z');
    expect(await suspensions.activeSuspension(reader, now)).toMatchObject({ reason: note });
    expect(await suspensions.activeSuspension(reader, new Date('2026-01-04T10:00:01Z'))).toBeNull();

    // A new suspension replaces the old one; lifting ends it early; lifting twice is refused.
    await suspensions.suspendUser({ moderatorId: moderator, userId: reader, note, days: 30 });
    const open = await handle.db
      .select({ id: schema.userSuspensions.id })
      .from(schema.userSuspensions)
      .where(
        and(
          eq(schema.userSuspensions.userId, reader),
          isNull(schema.userSuspensions.liftedAt),
          gt(schema.userSuspensions.until, new Date()),
        ),
      );
    expect(open).toHaveLength(1);
    await suspensions.liftSuspension({ moderatorId: moderator, userId: reader, note: 'اعتذر' });
    expect(await suspensions.activeSuspension(reader)).toBeNull();
    await expect(
      suspensions.liftSuspension({ moderatorId: moderator, userId: reader, note: 'x' }),
    ).rejects.toMatchObject({ code: 'not_suspended' });

    // The team cannot be warned or suspended, and an unknown reader is not found.
    await expect(
      suspensions.warnUser({ moderatorId: moderator, userId: moderator, note }),
    ).rejects.toMatchObject({ code: 'protected' });
    await expect(
      suspensions.suspendUser({ moderatorId: moderator, userId: randomUUID(), note, days: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });

    // Everything is in the audit log.
    const logged = await handle.db
      .select({ action: schema.auditEvents.action })
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.targetId, reader));
    expect(logged.map((l) => l.action).sort()).toEqual([
      'user.suspend',
      'user.suspend',
      'user.unsuspend',
      'user.warn',
    ]);
  });

  it('runs an open group: founder, members, limits, and posts that carry the group', async () => {
    const founder = await user('مؤسّس');
    const reader = await user('عضو');
    const input = { name: 'عشّاق المتنبي', description: null };
    const id = await groupsLib.createGroup(founder, input);

    // The founder is its first member and owner.
    expect(await groupsLib.getGroup(id, founder)).toMatchObject({
      name: input.name,
      memberCount: 1,
      role: 'owner',
    });
    expect(await groupsLib.getGroup(id, reader)).toMatchObject({ memberCount: 1, role: null });

    // Joining is idempotent; leaving works; the founder cannot leave; unknown groups are not found.
    await groupsLib.joinGroup(reader, id);
    await groupsLib.joinGroup(reader, id);
    expect(await groupsLib.getGroup(id, reader)).toMatchObject({ memberCount: 2, role: 'member' });
    await expect(groupsLib.leaveGroup(founder, id)).rejects.toMatchObject({
      code: 'owner_cannot_leave',
    });
    await groupsLib.leaveGroup(reader, id);
    expect(await groupsLib.groupRole(id, reader)).toBeNull();
    await expect(groupsLib.joinGroup(reader, randomUUID())).rejects.toMatchObject({
      code: 'not_found',
    });

    // A post published into the group carries it, and shows up in the group's feed only.
    await groupsLib.joinGroup(reader, id);
    const [post] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: reader,
        kind: 'thought',
        body: 'أول منشور في الحلقة',
        attribution: 'original',
        groupId: id,
      })
      .returning({ id: schema.posts.id });
    const [outside] = await handle.db
      .insert(schema.posts)
      .values({ authorId: reader, kind: 'thought', body: 'خارج الحلقة', attribution: 'original' })
      .returning({ id: schema.posts.id });
    const feed = await postsLib.getGroupPosts(id, null, null);
    expect(feed.posts.map((p) => p.id)).toEqual([post!.id]);
    expect(feed.posts[0]?.group).toEqual({ id, name: input.name, private: false });
    expect((await postsLib.getPost(outside!.id, null))?.group).toBeNull();
    expect((await postsLib.getPost(post!.id, null))?.group?.name).toBe(input.name);

    // A reader can found only a few groups.
    await groupsLib.createGroup(founder, { name: 'الثانية', description: null });
    await groupsLib.createGroup(founder, { name: 'الثالثة', description: null });
    await expect(
      groupsLib.createGroup(founder, { name: 'الرابعة', description: null }),
    ).rejects.toMatchObject({ code: 'limit' });
  });

  it('gives the reserved VIP frame only to the VIP emails, without putting it on', async () => {
    const vipId = randomUUID();
    await handle.db
      .insert(schema.users)
      .values({ id: vipId, name: 'عضو مميّز', email: 'vip@example.test' });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: vipId, handle: `v${vipId.slice(0, 8)}`, displayName: 'عضو مميّز' });
    const someone = await user('قارئ عادي');

    expect(await frames.syncFrames(handle.db, vipId)).toEqual(['vip']);
    expect(await frames.syncFrames(handle.db, vipId)).toEqual([]);
    expect(await frames.syncFrames(handle.db, someone)).toEqual([]);
    const [profile] = await handle.db
      .select({ frameKey: schema.profiles.frameKey })
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, vipId));
    expect(profile?.frameKey).toBeNull();
    expect(await frames.setWornFrame(vipId, 'vip')).toBe(true);
    expect(await frames.setWornFrame(someone, 'vip')).toBe(false);
  });

  it('gives VIP for a period and takes the frame back when it lapses', async () => {
    const reader = await user('عضو لفترة');
    const setUntil = (vipUntil: Date | null) =>
      handle.db.update(schema.profiles).set({ vipUntil }).where(eq(schema.profiles.userId, reader));
    const frameKeys = async () =>
      (
        await handle.db
          .select({ key: schema.userFrames.frameKey })
          .from(schema.userFrames)
          .where(eq(schema.userFrames.userId, reader))
      ).map((row) => row.key);
    const worn = async () =>
      (
        await handle.db
          .select({ frameKey: schema.profiles.frameKey })
          .from(schema.profiles)
          .where(eq(schema.profiles.userId, reader))
      )[0]?.frameKey;

    expect(await frames.syncFrames(handle.db, reader)).toEqual([]);
    await setUntil(new Date(Date.now() + 3_600_000));
    expect(await frames.syncFrames(handle.db, reader)).toEqual(['vip']);
    expect(await frames.setWornFrame(reader, 'vip')).toBe(true);
    expect(await worn()).toBe('vip');

    // The date passes: the next visit takes the frame back and off the picture.
    await setUntil(new Date(Date.now() - 1000));
    expect(await frames.syncFrames(handle.db, reader)).toEqual([]);
    expect(await frameKeys()).not.toContain('vip');
    expect(await worn()).toBeNull();
    expect(await frames.setWornFrame(reader, 'vip')).toBe(false);

    // Renewed: it comes back.
    await setUntil(new Date(Date.now() + 3_600_000));
    expect(await frames.syncFrames(handle.db, reader)).toEqual(['vip']);
  });

  it('sweeps lapsed VIP frames for readers who do not come back, and spares the active', async () => {
    const lapsed = await user('انتهت عضويته');
    const active = await user('عضويته سارية');
    // The account on the permanent email list (made by the earlier VIP test) is never swept.
    const [listedUser] = await handle.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, 'vip@example.test'));
    const listed = listedUser!.id;
    for (const [id, until] of [
      [lapsed, new Date(Date.now() + 3_600_000)],
      [active, new Date(Date.now() + 86_400_000)],
      [listed, null],
    ] as const) {
      await handle.db
        .update(schema.profiles)
        .set({ vipUntil: until })
        .where(eq(schema.profiles.userId, id));
      await frames.syncFrames(handle.db, id);
    }
    await frames.setWornFrame(lapsed, 'vip');
    await handle.db
      .update(schema.profiles)
      .set({ vipUntil: new Date(Date.now() - 1000) })
      .where(eq(schema.profiles.userId, lapsed));

    expect(await frames.lapseExpiredVip(handle.db)).toBe(1);
    const holders = (
      await handle.db
        .select({ userId: schema.userFrames.userId })
        .from(schema.userFrames)
        .where(eq(schema.userFrames.frameKey, 'vip'))
    ).map((row) => row.userId);
    expect(holders).toContain(active);
    expect(holders).toContain(listed); // on the permanent email list
    expect(holders).not.toContain(lapsed);
    const [profile] = await handle.db
      .select({ frameKey: schema.profiles.frameKey })
      .from(schema.profiles)
      .where(eq(schema.profiles.userId, lapsed));
    expect(profile?.frameKey).toBeNull();
    expect(await frames.lapseExpiredVip(handle.db)).toBe(0);
  });

  it('earns the host frame from duels others join, not from empty or bot-only ones', async () => {
    const { host } = await friendDuel();
    expect((await frames.frameProgress(handle.db, host)).host).toBe(1);

    // A duel nobody joined, and one with only the library bot, do not count.
    const empty = await handle.db
      .insert(schema.duels)
      .values({
        mode: 'last_letter',
        engineVersion: 'test',
        createdBy: host,
        inviteCode: randomUUID(),
      })
      .returning({ id: schema.duels.id });
    await handle.db
      .insert(schema.duelParticipants)
      .values({ duelId: empty[0]!.id, userId: host, kind: 'human', seat: 0 });
    const botDuel = await handle.db
      .insert(schema.duels)
      .values({
        mode: 'last_letter',
        engineVersion: 'test',
        createdBy: host,
        inviteCode: randomUUID(),
      })
      .returning({ id: schema.duels.id });
    await handle.db.insert(schema.duelParticipants).values([
      { duelId: botDuel[0]!.id, userId: host, kind: 'human', seat: 0 },
      { duelId: botDuel[0]!.id, userId: null, kind: 'library_bot', seat: 1 },
    ]);
    expect((await frames.frameProgress(handle.db, host)).host).toBe(1);
    expect(await frames.syncFrames(handle.db, host)).toEqual([]);

    // Nine more duels that guests joined make ten: the frame is earned.
    for (let i = 0; i < 9; i += 1) {
      const guest = await user(`ضيف ${i}`);
      const [duel] = await handle.db
        .insert(schema.duels)
        .values({
          mode: 'last_letter',
          engineVersion: 'test',
          createdBy: host,
          inviteCode: randomUUID(),
        })
        .returning({ id: schema.duels.id });
      await handle.db.insert(schema.duelParticipants).values([
        { duelId: duel!.id, userId: host, kind: 'human', seat: 0 },
        { duelId: duel!.id, userId: guest, kind: 'human', seat: 1 },
      ]);
    }
    expect((await frames.frameProgress(handle.db, host)).host).toBe(10);
    expect(await frames.syncFrames(handle.db, host)).toContain('host');
  });
});

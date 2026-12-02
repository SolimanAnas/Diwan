import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import type { DuelState } from '@workspace/duel-engine';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Voice from '../voice';
import type * as Service from './service';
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
  let service: typeof Service;
  let views: typeof Views;
  let voice: typeof Voice;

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
    });
    service = await import('./service');
    views = await import('./view');
    voice = await import('../voice');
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
      name: 'الفحل',
      botLevel: 'hard',
    });
    const [mine] = await views.listMyDuels(player);
    expect(mine).toMatchObject({ opponentName: 'الفحل', opponentIsBot: true });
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
});

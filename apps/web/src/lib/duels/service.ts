import 'server-only';
import { randomBytes } from 'node:crypto';
import {
  containsArabic,
  finalLetter,
  firstLetter,
  normalizeForSearch,
  rhymeLetterClass,
} from '@workspace/arabic';
import { schema } from '@workspace/db';
import {
  DEFAULT_RULES,
  ENGINE_VERSION,
  advance,
  apply,
  checkRules,
  ruleProblem,
  startDuel,
  type Command,
  type DuelEvent,
  type DuelMode,
  type DuelState,
  type EngineError,
  type RecitedVerse,
  type Seat,
} from '@workspace/duel-engine';
import { MATCHER_VERSION } from '@workspace/matching';
import { deleteAudio, retentionDeadline } from '@workspace/recognition/retention';
import { and, asc, count, desc, eq, gt, isNotNull, lte, notInArray, sql } from 'drizzle-orm';
import type { AttributionSuggestion } from '../attribution';
import { getDb } from '../db';
import { hitFixedWindow } from '../fixed-window';
import { isBlockedEitherWay } from '../posts';
import {
  recordingRateLimited,
  storeRecording,
  transcribeRecording,
  type RecordingInput,
} from '../recordings';
import { activeRecordingConsent, getAudioStorage } from '../voice';
import { recite } from './recite';
import { isBotTurn, libraryTextChoice } from './library-text';
import { chooseBotVerse } from './bot';
import { notifyInTransaction } from '../notifications';
import { ensureActiveSeasonId, settleFinishedDuel } from './settlement';
import {
  BOT_LEVELS,
  INVITE_TTL_MINUTES,
  MAX_VERSE_CHARS,
  type VersePreview,
  STRIKE_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type BotLevel,
} from './shared';

const {
  duelEvents,
  duelParticipants,
  duelTurns,
  duels,
  poems,
  recognitionResults,
  transcripts,
  verses,
} = schema;

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type DuelRow = typeof duels.$inferSelect;
type ParticipantRow = typeof duelParticipants.$inferSelect;

export type DuelErrorCode =
  | EngineError
  | 'not_found'
  | 'stale_turn'
  | 'invalid_rules'
  | 'duel_full'
  | 'not_invited'
  | 'invite_expired'
  | 'invitee_not_found'
  | 'own_duel'
  | 'blocked'
  | 'consent_required'
  | 'rate_limited'
  | 'bad_text'
  | 'library_text_unavailable'
  | 'outdated_engine';

export class DuelError extends Error {
  constructor(readonly code: DuelErrorCode) {
    super(code);
  }
}

export const DUEL_ERROR_MESSAGES: Record<DuelErrorCode, string> = {
  not_found: 'لم نجد هذا السجال.',
  not_active: 'هذا السجال غير جارٍ الآن.',
  not_your_turn: 'ليس دورك الآن.',
  wrong_phase: 'لا يمكن ذلك في هذه المرحلة من الدور.',
  not_reviewer: 'المراجعة لخصمك لا لك.',
  empty_verse: 'اكتب البيت أولًا: لا يوجد نص لإرساله.',
  stale_turn: 'تغيّر الدور قبل وصول طلبك. هذه آخر حالة للسجال.',
  invalid_rules: 'إعدادات السجال غير صالحة.',
  duel_full: 'اكتمل هذا السجال بلاعبَين، أو لم يعد ينتظر أحدًا.',
  own_duel: 'لا يمكنك الانضمام إلى سجالك. أرسل الرابط إلى صديق.',
  not_invited: 'هذا التحدي موجَّه إلى قارئ آخر.',
  invite_expired: 'انتهت مهلة هذا التحدي.',
  invitee_not_found: 'لم نجد هذا القارئ.',
  blocked: 'لا يمكنك مساجلة هذا الحساب.',
  consent_required: 'وافق على شروط التسجيل الصوتي أولًا.',
  rate_limited: 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.',
  bad_text: 'اكتب بيتًا بالعربية (حتى 420 حرفًا).',
  library_text_unavailable: 'تعذّر اعتماد نصّ المكتبة لهذا الدور. تحقّق من النص مرة أخرى.',
  outdated_engine: 'أُنشئ هذا السجال بإصدار أقدم من القواعد ولا يمكن إكماله.',
};

/* -------------------------------------------------------------------------- */
/* Locking and persistence                                                     */
/* -------------------------------------------------------------------------- */

interface Locked {
  tx: Tx;
  duel: DuelRow;
  participants: ParticipantRow[];
}

/** Run `fn` with the duel row locked: commands on one duel are applied one at a time. */
async function withLockedDuel<T>(duelId: string, fn: (ctx: Locked) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    const [duel] = await tx.select().from(duels).where(eq(duels.id, duelId)).for('update');
    if (!duel) throw new DuelError('not_found');
    const participants = await tx
      .select()
      .from(duelParticipants)
      .where(eq(duelParticipants.duelId, duelId))
      .orderBy(asc(duelParticipants.seat));
    return fn({ tx, duel, participants });
  });
}

interface TaggedEvent {
  event: DuelEvent;
  /** The seat whose command produced it; null for timeouts. */
  actor: Seat | null;
}

const tag = (events: readonly DuelEvent[], actor: Seat | null): TaggedEvent[] =>
  events.map((event) => ({ event, actor }));

function participantAt(ctx: Locked, seat: Seat): ParticipantRow {
  const participant = ctx.participants.find((row) => row.seat === seat);
  if (!participant) throw new Error(`Duel ${ctx.duel.id} has no seat ${seat}`);
  return participant;
}

function joinVerse(verse: RecitedVerse): string | null {
  return [verse.sadr, verse.ajuz].filter(Boolean).join(' *** ') || null;
}

/** Write the new state, the event log, scores, and finished turns. */
async function persist(ctx: Locked, state: DuelState, events: TaggedEvent[], now: Date) {
  if (events.length === 0) return;
  const { tx, duel } = ctx;
  let seq = duel.lastEventSeq;
  await tx.insert(duelEvents).values(
    events.map(({ event, actor }) => ({
      duelId: duel.id,
      seq: (seq += 1),
      type: event.type,
      payload: event,
      actorParticipantId: actor === null ? null : participantAt(ctx, actor).id,
    })),
  );

  const finished = state.status === 'finished';
  await tx
    .update(duels)
    .set({
      state,
      lastEventSeq: seq,
      status: finished ? 'finished' : 'active',
      deadlineAt: state.turn ? new Date(state.turn.deadline) : null,
      endedAt: finished ? now : null,
    })
    .where(eq(duels.id, duel.id));
  duel.lastEventSeq = seq;
  duel.state = state;
  duel.status = finished ? 'finished' : 'active';

  for (const participant of ctx.participants) {
    const player = state.players[participant.seat as Seat];
    let result: ParticipantRow['result'] = null;
    if (finished && state.result) {
      const { winner, reason } = state.result;
      if (winner === null) result = 'draw';
      else if (winner === participant.seat) result = 'won';
      else result = reason === 'forfeit' ? 'abandoned' : 'lost';
    }
    await tx
      .update(duelParticipants)
      .set({
        strikes: player.strikes,
        score: player.score,
        result,
        leftAt: result === 'abandoned' ? now : null,
      })
      .where(eq(duelParticipants.id, participant.id));
  }

  for (const { event } of events) {
    if (event.type !== 'turn_resolved') continue;
    const record = event.record;
    const verse = record.verse;
    const values = {
      participantId: participantAt(ctx, record.seat).id,
      requiredLetter: record.requiredLetter,
      audioAssetId: verse?.audioAssetId ?? null,
      // Attribute the turn to a corpus verse only when it counted as one: the
      // text was identified as a verified corpus verse and the turn is valid
      // (heard unedited, recited by the bot, or accepted on review).
      verseId:
        record.verdict === 'valid' && verse?.recognition === 'verified' ? verse.verseId : null,
      textSource: verse?.source ?? null,
      reviewOutcome: record.review,
      submittedText: verse ? joinVerse(verse) : null,
      verdict: record.verdict,
      verdictReason: record.reason,
      deadlineAt: new Date(Date.parse(record.startedAt) + state.rules.turnSeconds * 1000),
      submittedAt: verse ? new Date(record.resolvedAt) : null,
      resolvedAt: new Date(record.resolvedAt),
    };
    await tx
      .insert(duelTurns)
      .values({ duelId: duel.id, turnNumber: record.number, ...values })
      .onConflictDoUpdate({ target: [duelTurns.duelId, duelTurns.turnNumber], set: values });
  }

  if (finished && state.result) {
    await settleFinishedDuel(tx, {
      duel,
      participants: ctx.participants,
      state,
      now,
    });
  }
}

/* -------------------------------------------------------------------------- */
/* The library bot                                                              */
/* -------------------------------------------------------------------------- */

/**
 * A random verified corpus verse that starts with the required letter and has
 * not been used in this duel. The bot only ever recites real corpus verses.
 */
export async function pickLibraryVerse(
  tx: Tx | Db,
  requiredLetter: string | null,
  usedKeys: readonly string[],
  level: BotLevel,
): Promise<RecitedVerse | null> {
  const usedIds = usedKeys.filter((key) => key.startsWith('verse:')).map((key) => key.slice(6));
  const usedTexts = new Set(
    usedKeys.filter((key) => key.startsWith('text:')).map((key) => key.slice(5)),
  );
  const verifiedVerse = and(
    eq(poems.isPublished, true),
    eq(poems.verificationStatus, 'verified'),
    isNotNull(verses.ajuz),
  );
  const [rows, openingRows] = await Promise.all([
    tx
      .select({
        id: verses.id,
        sadr: verses.sadr,
        ajuz: verses.ajuz,
        sadrNorm: verses.sadrNorm,
        firstLetter: verses.firstLetter,
        rhymeLetter: verses.rhymeLetter,
      })
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .where(
        and(
          verifiedVerse,
          requiredLetter ? eq(verses.firstLetter, requiredLetter) : undefined,
          usedIds.length > 0 ? notInArray(verses.id, usedIds) : undefined,
        ),
      )
      .orderBy(sql`random()`)
      .limit(40),
    // How many verses start with each letter: how easy a letter is to answer.
    tx
      .select({ letter: verses.firstLetter, total: count() })
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .where(verifiedVerse)
      .groupBy(verses.firstLetter),
  ]);
  const candidates = rows
    .filter((row) => !usedTexts.has(row.sadrNorm))
    .map((row) => ({
      ...row,
      lastLetter: row.rhymeLetter
        ? rhymeLetterClass(row.rhymeLetter)
        : finalLetter(row.ajuz ?? row.sadr),
    }));
  const openings = new Map(openingRows.map((row) => [row.letter, row.total]));
  const row = chooseBotVerse(candidates, level, openings);
  if (!row) return null;
  return {
    sadr: row.sadr,
    ajuz: row.ajuz,
    verseId: row.id,
    recognition: 'verified',
    score: 1,
    firstLetter: row.firstLetter,
    lastLetter: row.lastLetter,
    keys: [`verse:${row.id}`, `text:${row.sadrNorm}`],
    audioAssetId: null,
    source: 'library',
  };
}

function botProfileLevel(level: string | null | undefined): BotLevel {
  return (BOT_LEVELS as readonly string[]).includes(level ?? '') ? (level as BotLevel) : 'medium';
}

/** Let the bot take every turn that is now its own (it answers at once, or passes). */
async function playBot(ctx: Locked, state: DuelState, at: Date) {
  const tx = ctx.tx;
  const events: TaggedEvent[] = [];
  let current = state;
  for (let guard = 0; guard < 4; guard += 1) {
    const turn = current.turn;
    if (current.status !== 'active' || !turn || turn.phase !== 'reciting') break;
    if (current.players[turn.seat].kind !== 'library_bot') break;
    const level = botProfileLevel(ctx.participants.find((row) => row.seat === turn.seat)?.botLevel);
    const verse = await pickLibraryVerse(tx, turn.requiredLetter, current.usedKeys, level);
    const command: Command = verse
      ? { type: 'submit', seat: turn.seat, verse, at }
      : { type: 'pass', seat: turn.seat, at };
    const result = apply(current, command);
    if (!result.ok) break;
    current = result.state;
    events.push(...tag(result.events, turn.seat));
  }
  return { state: current, events };
}

/* -------------------------------------------------------------------------- */
/* Commands                                                                     */
/* -------------------------------------------------------------------------- */

function seatOf(ctx: Locked, userId: string): Seat {
  const participant = ctx.participants.find((row) => row.userId === userId);
  if (!participant) throw new DuelError('not_found');
  return participant.seat as Seat;
}

function activeState(ctx: Locked): DuelState {
  if (ctx.duel.status !== 'active' || !ctx.duel.state) throw new DuelError('not_active');
  if (ctx.duel.engineVersion !== ENGINE_VERSION) throw new DuelError('outdated_engine');
  return ctx.duel.state as DuelState;
}

interface CommandOptions {
  /** Reject unless this turn is still current (guards double submissions). */
  turnNumber: number | null;
  now?: Date;
  /** Extra writes in the same transaction once the command has been applied. */
  after?: (ctx: Locked, seat: Seat, state: DuelState) => Promise<void>;
}

/**
 * Apply a player's command: resolve anything that has expired, apply the
 * command, let the bot answer, and persist it all in one transaction.
 */
async function runCommand(
  userId: string,
  duelId: string,
  build: (seat: Seat, at: Date) => Command,
  options: CommandOptions,
): Promise<void> {
  const error = await withLockedDuel(duelId, async (ctx) => {
    const seat = seatOf(ctx, userId);
    const now = options.now ?? new Date();
    const advanced = advance(activeState(ctx), now);
    const events = tag(advanced.events, null);
    let state = advanced.state;
    let failure: DuelErrorCode | null = null;

    if (options.turnNumber !== null && state.turn?.number !== options.turnNumber) {
      failure = 'stale_turn';
    } else {
      const result = apply(state, build(seat, now));
      if (result.ok) {
        state = result.state;
        events.push(...tag(result.events, seat));
      } else {
        failure = result.error;
      }
    }

    const bot = await playBot(ctx, state, now);
    await persist(ctx, bot.state, [...events, ...bot.events], now);
    if (!failure && options.after) await options.after(ctx, seat, bot.state);
    return failure;
  });
  if (error) throw new DuelError(error);
}

/** Resolve expired phases (and bot turns) of an active duel. Safe to call often. */
export async function tickDuel(duelId: string): Promise<void> {
  await withLockedDuel(duelId, async (ctx) => {
    if (ctx.duel.status !== 'active' || !ctx.duel.state) return;
    if (ctx.duel.engineVersion !== ENGINE_VERSION) return;
    const now = new Date();
    const advanced = advance(ctx.duel.state as DuelState, now);
    const bot = await playBot(ctx, advanced.state, now);
    await persist(ctx, bot.state, [...tag(advanced.events, null), ...bot.events], now);
  });
}

/**
 * Scheduled sweeper: advance every active duel whose phase deadline has passed.
 * Safe to run from cron or a background job even when no players are connected.
 */
export async function sweepExpiredDuels(
  now: Date = new Date(),
  limit: number = 100,
): Promise<{ checked: number; errors: number }> {
  const rows = await getDb()
    .select({ id: duels.id })
    .from(duels)
    .where(
      and(
        eq(duels.status, 'active'),
        eq(duels.engineVersion, ENGINE_VERSION),
        isNotNull(duels.deadlineAt),
        lte(duels.deadlineAt, now),
      ),
    )
    .orderBy(asc(duels.deadlineAt))
    .limit(limit);

  await expireInvites(now);
  let errors = 0;
  for (const row of rows) {
    try {
      await tickDuel(row.id);
    } catch (err) {
      errors++;
      console.error(`sweepExpiredDuels failed for ${row.id}:`, err);
    }
  }
  return { checked: rows.length, errors };
}

export function confirmVerse(userId: string, duelId: string, turnNumber: number) {
  return runCommand(userId, duelId, (seat, at) => ({ type: 'confirm', seat, at }), {
    turnNumber,
  });
}

export function reviewVerse(userId: string, duelId: string, turnNumber: number, accept: boolean) {
  return runCommand(userId, duelId, (seat, at) => ({ type: 'review', seat, accept, at }), {
    turnNumber,
  });
}

export function passTurn(userId: string, duelId: string, turnNumber: number) {
  return runCommand(userId, duelId, (seat, at) => ({ type: 'pass', seat, at }), { turnNumber });
}

export function forfeitDuel(userId: string, duelId: string) {
  return runCommand(userId, duelId, (seat, at) => ({ type: 'forfeit', seat, at }), {
    turnNumber: null,
  });
}

/* -------------------------------------------------------------------------- */
/* Creating and joining                                                         */
/* -------------------------------------------------------------------------- */

export interface NewDuelInput {
  opponent: 'friend' | 'library';
  /** The practice opponent's level (library only). */
  botLevel?: BotLevel;
  /** Competitive ranked flag (human friend duels only; forced false for bot duels). */
  isRanked?: boolean;
  mode: DuelMode;
  letter: string | null;
  turnSeconds: number;
  strikesToLose: number;
}

const DUELS_PER_HOUR = 20;

/** Send a duel to one reader (instead of a link anyone can open). */
export interface DuelInvite {
  inviteeHandle: string;
  ttlMinutes: number;
}

export async function createDuel(
  userId: string,
  input: NewDuelInput,
  invite?: DuelInvite,
): Promise<string> {
  const rules = {
    ...DEFAULT_RULES,
    mode: input.mode,
    letter: input.mode === 'same_letter' ? input.letter : null,
    turnSeconds: input.turnSeconds,
    strikesToLose: input.strikesToLose,
  };
  if (
    checkRules(rules).length > 0 ||
    !(TURN_SECONDS_OPTIONS as readonly number[]).includes(rules.turnSeconds) ||
    !(STRIKE_OPTIONS as readonly number[]).includes(rules.strikesToLose)
  ) {
    throw new DuelError('invalid_rules');
  }

  const db = getDb();
  const [recent] = await db
    .select({ value: count() })
    .from(duels)
    .where(and(eq(duels.createdBy, userId), gt(duels.createdAt, new Date(Date.now() - 3_600_000))));
  if ((recent?.value ?? 0) >= DUELS_PER_HOUR) throw new DuelError('rate_limited');

  const now = new Date();
  const isRanked = input.opponent === 'friend' && Boolean(input.isRanked);

  let invitee: { userId: string } | null = null;
  if (invite) {
    if (
      input.opponent !== 'friend' ||
      !(INVITE_TTL_MINUTES as readonly number[]).includes(invite.ttlMinutes)
    ) {
      throw new DuelError('invalid_rules');
    }
    [invitee = null] = await db
      .select({ userId: schema.profiles.userId })
      .from(schema.profiles)
      .where(eq(schema.profiles.handle, invite.inviteeHandle.toLowerCase()))
      .limit(1);
    if (!invitee) throw new DuelError('invitee_not_found');
    if (invitee.userId === userId) throw new DuelError('own_duel');
    if (await isBlockedEitherWay(userId, invitee.userId)) throw new DuelError('blocked');
    // One open challenge per pair: sending again reopens the one already waiting.
    const [open] = await db
      .select({ id: duels.id })
      .from(duels)
      .where(
        and(
          eq(duels.createdBy, userId),
          eq(duels.invitedUserId, invitee.userId),
          eq(duels.status, 'lobby'),
          gt(duels.inviteExpiresAt, now),
        ),
      )
      .limit(1);
    if (open) return open.id;
  }
  const inviteExpiresAt =
    invite && invitee ? new Date(now.getTime() + invite.ttlMinutes * 60_000) : null;

  return db.transaction(async (tx) => {
    const seasonId = isRanked ? await ensureActiveSeasonId(tx, now) : null;
    const [duel] = await tx
      .insert(duels)
      .values({
        mode: rules.mode,
        rules,
        visibility: 'private',
        isRanked,
        seasonId,
        inviteCode: randomBytes(9).toString('base64url'),
        invitedUserId: invitee?.userId ?? null,
        inviteExpiresAt,
        status: input.opponent === 'library' ? 'active' : 'lobby',
        createdBy: userId,
        engineVersion: ENGINE_VERSION,
        startedAt: input.opponent === 'library' ? now : null,
      })
      .returning();
    const human = { duelId: duel!.id, userId, kind: 'human' as const, seat: 0 };
    if (input.opponent === 'friend') {
      await tx.insert(duelParticipants).values(human);
      if (invitee && inviteExpiresAt) {
        await notifyInTransaction(tx, [
          {
            recipientId: invitee.userId,
            actorId: userId,
            kind: 'duel_invite',
            duelId: duel!.id,
            data: { expiresAt: inviteExpiresAt.toISOString() },
          },
        ]);
      }
      return duel!.id;
    }
    const participants = await tx
      .insert(duelParticipants)
      .values([
        human,
        {
          duelId: duel!.id,
          userId: null,
          kind: 'library_bot' as const,
          seat: 1,
          botLevel: input.botLevel ?? 'medium',
        },
      ])
      .returning();
    // Against the bot, the player starts.
    const started = startDuel({ rules, players: ['human', 'library_bot'], firstSeat: 0, at: now });
    await persist({ tx, duel: duel!, participants }, started.state, tag(started.events, null), now);
    return duel!.id;
  });
}

/** Join a friend's duel from its invite link. Returns the duel id. */
export async function joinDuel(userId: string, inviteCode: string): Promise<string> {
  const [found] = await getDb()
    .select({
      id: duels.id,
      createdBy: duels.createdBy,
      status: duels.status,
      invitedUserId: duels.invitedUserId,
      inviteExpiresAt: duels.inviteExpiresAt,
    })
    .from(duels)
    .where(eq(duels.inviteCode, inviteCode))
    .limit(1);
  if (!found) throw new DuelError('not_found');
  if (await isBlockedEitherWay(userId, found.createdBy)) throw new DuelError('blocked');
  if (found.invitedUserId && userId !== found.invitedUserId && userId !== found.createdBy) {
    throw new DuelError('not_invited');
  }
  if (found.status === 'lobby' && found.inviteExpiresAt && found.inviteExpiresAt <= new Date()) {
    await expireInvites();
    throw new DuelError('invite_expired');
  }

  return withLockedDuel(found.id, async (ctx) => {
    if (ctx.participants.some((row) => row.userId === userId)) {
      if (ctx.duel.createdBy === userId && ctx.duel.status === 'lobby') {
        throw new DuelError('own_duel');
      }
      return ctx.duel.id;
    }
    if (ctx.duel.status !== 'lobby' || ctx.participants.length >= 2) {
      throw new DuelError('duel_full');
    }
    const now = new Date();
    const [guest] = await ctx.tx
      .insert(duelParticipants)
      .values({ duelId: ctx.duel.id, userId, kind: 'human', seat: 1 })
      .returning();
    ctx.participants.push(guest!);
    await ctx.tx
      .update(duels)
      .set({ status: 'active', startedAt: now })
      .where(eq(duels.id, ctx.duel.id));
    // The guest is certainly present when joining, so the guest starts.
    const started = startDuel({
      rules: ctx.duel.rules as DuelState['rules'],
      players: ['human', 'human'],
      firstSeat: 1,
      at: now,
    });
    await persist(ctx, started.state, tag(started.events, null), now);
    await notifyInTransaction(ctx.tx, [
      {
        recipientId: ctx.duel.createdBy,
        actorId: userId,
        kind: 'duel_joined',
        duelId: ctx.duel.id,
      },
    ]);
    return ctx.duel.id;
  });
}

/** Close every challenge whose time ran out without an answer. */
export async function expireInvites(now: Date = new Date()): Promise<number> {
  const closed = await getDb()
    .update(duels)
    .set({ status: 'cancelled', endedAt: now })
    .where(
      and(
        eq(duels.status, 'lobby'),
        isNotNull(duels.invitedUserId),
        lte(duels.inviteExpiresAt, now),
      ),
    )
    .returning({ id: duels.id });
  return closed.length;
}

/** The invited reader turns a challenge down. */
export async function declineDuelInvite(userId: string, duelId: string): Promise<void> {
  await withLockedDuel(duelId, async (ctx) => {
    if (ctx.duel.invitedUserId !== userId) throw new DuelError('not_found');
    if (ctx.duel.status !== 'lobby') throw new DuelError('not_active');
    await ctx.tx
      .update(duels)
      .set({ status: 'cancelled', endedAt: new Date() })
      .where(eq(duels.id, duelId));
  });
}

/** The creator withdraws an invitation nobody has accepted yet. */
export async function cancelDuel(userId: string, duelId: string): Promise<void> {
  await withLockedDuel(duelId, async (ctx) => {
    if (ctx.duel.createdBy !== userId) throw new DuelError('not_found');
    if (ctx.duel.status !== 'lobby') throw new DuelError('not_active');
    await ctx.tx
      .update(duels)
      .set({ status: 'cancelled', endedAt: new Date() })
      .where(eq(duels.id, duelId));
  });
}

/* -------------------------------------------------------------------------- */
/* Recitations                                                                  */
/* -------------------------------------------------------------------------- */

async function saveRecognition(
  executor: Db | Tx,
  transcriptId: string,
  suggestion: AttributionSuggestion,
  confirmedLibraryText = false,
): Promise<string> {
  const best = suggestion.decision === 'none' ? null : suggestion.best;
  const [row] = await executor
    .insert(recognitionResults)
    .values({
      transcriptId,
      matcherVersion: confirmedLibraryText
        ? `${MATCHER_VERSION}+library-confirmed-1`
        : MATCHER_VERSION,
      decision: suggestion.decision === 'none' ? 'no_match' : suggestion.decision,
      confidence: Math.min(1, Math.max(0, suggestion.best?.score ?? 0)),
      bestVerseId: best?.verseId ?? null,
      candidates: [suggestion.best, ...suggestion.alternatives]
        .filter((entry) => entry !== null)
        .map((entry) => ({ verseId: entry.verseId, score: entry.score })),
    })
    .returning({ id: recognitionResults.id });
  return row!.id;
}

/** Point the turn's row at the latest transcript and recognition. */
function linkTurnEvidence(
  turnNumber: number,
  transcriptId: string | null,
  recognitionId: string | null,
) {
  return async (ctx: Locked) => {
    if (!transcriptId) return;
    await ctx.tx
      .update(duelTurns)
      .set({ transcriptId, recognitionId })
      .where(and(eq(duelTurns.duelId, ctx.duel.id), eq(duelTurns.turnNumber, turnNumber)));
  };
}

/**
 * A recorded verse for the current turn: store it privately, stop the turn
 * clock, transcribe, identify, and hand the result to the engine.
 */
export async function submitRecording(
  userId: string,
  duelId: string,
  turnNumber: number,
  input: RecordingInput,
): Promise<void> {
  const receivedAt = new Date();
  const db = getDb();
  const consent = await activeRecordingConsent(userId);
  if (!consent) throw new DuelError('consent_required');

  if (await recordingRateLimited(userId, receivedAt)) throw new DuelError('rate_limited');

  // Cheap check before storing anything.
  const [duel] = await db
    .select({ status: duels.status, state: duels.state })
    .from(duels)
    .innerJoin(duelParticipants, eq(duelParticipants.duelId, duels.id))
    .where(and(eq(duels.id, duelId), eq(duelParticipants.userId, userId)))
    .limit(1);
  if (!duel) throw new DuelError('not_found');
  if (duel.status !== 'active') throw new DuelError('not_active');
  if ((duel.state as DuelState | null)?.turn?.number !== turnNumber) {
    throw new DuelError('stale_turn');
  }

  const storage = getAudioStorage();
  const { assetId, storageKey } = await storeRecording({
    ownerId: userId,
    purpose: 'duel_turn',
    folder: `duels/${duelId}`,
    consentId: consent.id,
    deleteAfter: retentionDeadline(receivedAt),
    input,
  });

  // Claim the turn: from here the clock waits for recognition.
  try {
    await runCommand(
      userId,
      duelId,
      (seat, at) => ({ type: 'received', seat, audioAssetId: assetId, at }),
      {
        turnNumber,
        now: receivedAt,
        after: async (ctx, seat, state) => {
          const values = {
            participantId: participantAt(ctx, seat).id,
            requiredLetter: state.turn?.requiredLetter ?? null,
            audioAssetId: assetId,
            verdict: 'pending' as const,
            deadlineAt: new Date(state.turn?.deadline ?? receivedAt),
            submittedAt: receivedAt,
          };
          await ctx.tx
            .insert(duelTurns)
            .values({ duelId, turnNumber, ...values })
            .onConflictDoUpdate({ target: [duelTurns.duelId, duelTurns.turnNumber], set: values });
        },
      },
    );
  } catch (error) {
    await deleteAudio(db, storage, [{ id: assetId, storageKey }]);
    throw error;
  }

  const { text, transcriptId } = await transcribeRecording(assetId, input);

  const recitation = await recite(text, { source: 'speech', audioAssetId: assetId });
  const recognitionId =
    transcriptId && recitation.suggestion
      ? await saveRecognition(db, transcriptId, recitation.suggestion)
      : null;

  await runCommand(
    userId,
    duelId,
    (seat, at) => ({ type: 'submit', seat, verse: recitation.verse, at }),
    { turnNumber, after: linkTurnEvidence(turnNumber, transcriptId, recognitionId) },
  );
}

/**
 * A typed verse: the typed fallback (no microphone) or a correction of the
 * transcript of this turn's recording. Corrections are stored as such, next
 * to what the provider heard.
 */
/** Library checks allowed per player per minute (each is a corpus search). */
const PREVIEWS_PER_MINUTE = 40;

/**
 * Check a verse against the library and the duel's rules without sending it: nothing about
 * the duel changes. For the player whose turn it is, while they recite.
 */
export async function previewText(
  userId: string,
  duelId: string,
  turnNumber: number,
  text: string,
): Promise<VersePreview> {
  const trimmed = text.trim();
  if (trimmed.length > MAX_VERSE_CHARS || !containsArabic(trimmed) || !firstLetter(trimmed)) {
    throw new DuelError('bad_text');
  }
  const db = getDb();
  const [duel] = await db
    .select({ status: duels.status, state: duels.state })
    .from(duels)
    .where(eq(duels.id, duelId))
    .limit(1);
  if (!duel) throw new DuelError('not_found');
  const [me] = await db
    .select({ seat: duelParticipants.seat })
    .from(duelParticipants)
    .where(and(eq(duelParticipants.duelId, duelId), eq(duelParticipants.userId, userId)))
    .limit(1);
  if (!me) throw new DuelError('not_found');
  const state = duel.state as DuelState | null;
  if (duel.status !== 'active' || !state?.turn) throw new DuelError('not_active');
  if (state.turn.number !== turnNumber) throw new DuelError('stale_turn');
  if (state.turn.seat !== me.seat) throw new DuelError('not_your_turn');
  if (!(await hitFixedWindow(`duel-preview:${userId}`, PREVIEWS_PER_MINUTE, 60_000))) {
    throw new DuelError('rate_limited');
  }

  const { verse, suggestion } = await recite(trimmed, { source: 'corrected', audioAssetId: null });
  const best =
    suggestion && (suggestion.decision === 'verified' || suggestion.decision === 'likely')
      ? suggestion.best
      : null;
  return {
    sadr: verse.sadr,
    ajuz: verse.ajuz,
    recognition: verse.recognition,
    canUseLibraryText: Boolean(libraryTextChoice(state, verse, best)),
    library: best
      ? {
          sadr: best.sadr,
          ajuz: best.ajuz,
          poetName: best.poetName,
          poemTitle: best.poemTitle,
          verseId: best.verseId,
        }
      : null,
    problem: verse.firstLetter ? ruleProblem(state, verse) : null,
  };
}

export async function submitText(
  userId: string,
  duelId: string,
  turnNumber: number,
  text: string,
  libraryVerseId?: string,
): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length > MAX_VERSE_CHARS || !containsArabic(trimmed) || !firstLetter(trimmed)) {
    throw new DuelError('bad_text');
  }
  const db = getDb();
  const [duel] = await db
    .select({ state: duels.state })
    .from(duels)
    .where(eq(duels.id, duelId))
    .limit(1);
  const state = duel?.state as DuelState | null | undefined;
  const turn = state?.turn;
  if (libraryVerseId) {
    if (!state || !turn || !isBotTurn(state)) throw new DuelError('wrong_phase');
    if (turn.number !== turnNumber) throw new DuelError('stale_turn');
    const [participant] = await db
      .select({ seat: duelParticipants.seat })
      .from(duelParticipants)
      .where(and(eq(duelParticipants.duelId, duelId), eq(duelParticipants.userId, userId)))
      .limit(1);
    if (!participant) throw new DuelError('not_found');
    if (participant.seat !== turn.seat) throw new DuelError('not_your_turn');
    if (turn.phase !== 'reciting' && turn.phase !== 'confirming')
      throw new DuelError('wrong_phase');
  }
  const audioAssetId =
    turn?.number === turnNumber ? (turn.pending?.audioAssetId ?? turn.audioAssetId) : null;

  const recitation = await recite(trimmed, {
    // A correction of this turn's transcript, or the typed fallback. Either
    // way the player typed it, so the engine sends it to the opponent.
    source: audioAssetId ? 'corrected' : 'typed',
    audioAssetId,
  });

  if (libraryVerseId && state) {
    const best = recitation.suggestion?.best ?? null;
    const canonical =
      best?.verseId === libraryVerseId ? libraryTextChoice(state, recitation.verse, best) : null;
    if (!canonical || !best || !recitation.suggestion)
      throw new DuelError('library_text_unavailable');
    recitation.verse = canonical;
    recitation.suggestion = { ...recitation.suggestion, decision: 'verified' };
  }

  let transcriptId: string | null = null;
  let recognitionId: string | null = null;
  if (audioAssetId) {
    const [heard] = await db
      .select({ id: transcripts.id })
      .from(transcripts)
      .where(and(eq(transcripts.audioAssetId, audioAssetId), eq(transcripts.source, 'asr')))
      .orderBy(desc(transcripts.createdAt))
      .limit(1);
    const [row] = await db
      .insert(transcripts)
      .values({
        audioAssetId,
        source: 'user_correction',
        text: trimmed,
        textNorm: normalizeForSearch(trimmed),
        correctsId: heard?.id ?? null,
      })
      .returning({ id: transcripts.id });
    transcriptId = row!.id;
    if (recitation.suggestion) {
      recognitionId = await saveRecognition(
        db,
        transcriptId,
        recitation.suggestion,
        Boolean(libraryVerseId),
      );
    }
  }

  await runCommand(
    userId,
    duelId,
    (seat, at) => ({ type: 'submit', seat, verse: recitation.verse, at }),
    { turnNumber, after: linkTurnEvidence(turnNumber, transcriptId, recognitionId) },
  );
}

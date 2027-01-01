import 'server-only';
import { schema } from '@workspace/db';
import {
  ruleProblem,
  type DuelState,
  type RecitedVerse,
  type Seat,
  type TextSource,
} from '@workspace/duel-engine';
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { avatarUrlFor } from '@/lib/avatar';
import { getDb } from '../db';
import { libraryTextChoice } from './library-text';
import { activePublicSharingConsent, activeRecordingConsent, getRecognizer } from '../voice';
import {
  BOT_LEVELS,
  botProfile,
  type BotLevel,
  type CorpusRef,
  type DuelStatus,
  type DuelView,
  type PlayerView,
  type TurnView,
  type VerseView,
} from './shared';

const {
  audioAssets,
  duelParticipants,
  duelSeasons,
  duels,
  playerDuelStats,
  poems,
  poets,
  profiles,
  verses,
} = schema;

function levelOf(level: string | null): BotLevel {
  return (BOT_LEVELS as readonly string[]).includes(level ?? '') ? (level as BotLevel) : 'medium';
}

/**
 * The verse's text source. Duels saved before sources were recorded (engine
 * sijal-1) only said voice/typed/library; read them conservatively, never as
 * unedited speech.
 */
function sourceOf(verse: RecitedVerse): TextSource {
  if (verse.source) return verse.source;
  const legacy = (verse as { inputMode?: string }).inputMode;
  if (legacy === 'library') return 'library';
  return verse.audioAssetId ? 'corrected' : 'typed';
}

/**
 * Everything one participant may see of a duel. Null when the duel does not
 * exist or the viewer is not in it (duels are private).
 */
/**
 * Corpus details and recording status for a set of recited verses, as a
 * function from verse to its view.
 */
export async function verseViewer(
  verses_: readonly (RecitedVerse | null)[],
): Promise<
  (verse: RecitedVerse, state?: DuelState) => VerseView & { canUseLibraryText?: boolean }
> {
  const db = getDb();
  const recited = verses_.filter((verse): verse is RecitedVerse => verse !== null);
  const verseIds = [...new Set(recited.map((verse) => verse.verseId).filter((id) => id !== null))];
  const audioIds = [
    ...new Set(recited.map((verse) => verse.audioAssetId).filter((id) => id !== null)),
  ];

  const corpusRows =
    verseIds.length === 0
      ? []
      : await db
          .select({
            verseId: verses.id,
            sadr: verses.sadr,
            ajuz: verses.ajuz,
            poetName: poets.nameAr,
            poemTitle: poems.titleAr,
            poemSlug: poems.slug,
            firstLetter: verses.firstLetter,
            rhymeLetter: verses.rhymeLetter,
            verificationStatus: poems.verificationStatus,
            isPublished: poems.isPublished,
          })
          .from(verses)
          .innerJoin(poems, eq(poems.id, verses.poemId))
          .leftJoin(poets, eq(poets.id, poems.poetId))
          .where(inArray(verses.id, verseIds));
  const corpus = new Map<string, CorpusRef>(
    corpusRows.map(({ verseId, sadr, ajuz, poetName, poemTitle, poemSlug }) => [
      verseId,
      { verseId, sadr, ajuz, poetName, poemTitle, poemSlug },
    ]),
  );
  const library = new Map(
    corpusRows.map((row) => [
      row.verseId,
      {
        ...row,
        verified: row.isPublished && row.verificationStatus === 'verified',
      },
    ]),
  );

  const liveAudio =
    audioIds.length === 0
      ? new Set<string>()
      : new Set(
          (
            await db
              .select({ id: audioAssets.id })
              .from(audioAssets)
              .where(and(inArray(audioAssets.id, audioIds), isNull(audioAssets.deletedAt)))
          ).map((row) => row.id),
        );

  const toVerseView = (verse: RecitedVerse, state?: DuelState) => ({
    ...(state
      ? {
          canUseLibraryText: Boolean(
            libraryTextChoice(state, verse, library.get(verse.verseId ?? '') ?? null),
          ),
        }
      : {}),
    sadr: verse.sadr,
    ajuz: verse.ajuz,
    recognition: verse.recognition,
    source: sourceOf(verse),
    corpus:
      verse.verseId && (verse.recognition === 'verified' || verse.recognition === 'likely')
        ? (corpus.get(verse.verseId) ?? null)
        : null,
    audioUrl:
      verse.audioAssetId && liveAudio.has(verse.audioAssetId)
        ? `/api/audio/${verse.audioAssetId}`
        : null,
    audioDeleted: verse.audioAssetId !== null && !liveAudio.has(verse.audioAssetId),
  });

  return toVerseView;
}

export async function getDuelView(duelId: string, viewerId: string): Promise<DuelView | null> {
  const db = getDb();
  const [duel] = await db.select().from(duels).where(eq(duels.id, duelId)).limit(1);
  if (!duel) return null;
  const betweenFriends = duel.isRanked && duel.ladder === 'friends';

  const participants = await db
    .select({
      seat: duelParticipants.seat,
      kind: duelParticipants.kind,
      userId: duelParticipants.userId,
      strikes: duelParticipants.strikes,
      score: duelParticipants.score,
      result: duelParticipants.result,
      name: profiles.displayName,
      handle: profiles.handle,
      avatarAt: profiles.avatarUpdatedAt,
      recapConsentAt: duelParticipants.recapConsentAt,
      recapIncludeAudio: duelParticipants.recapIncludeAudio,
      botLevel: duelParticipants.botLevel,
      ratingBefore: duelParticipants.ratingBefore,
      ratingAfter: duelParticipants.ratingAfter,
      ratingDelta: duelParticipants.ratingDelta,
      xpEarned: duelParticipants.xpEarned,
      lifetimeRating: betweenFriends ? playerDuelStats.friendRating : playerDuelStats.rating,
      lifetimeXp: playerDuelStats.xp,
      currentStreak: playerDuelStats.currentStreak,
    })
    .from(duelParticipants)
    .leftJoin(profiles, eq(profiles.userId, duelParticipants.userId))
    .leftJoin(playerDuelStats, eq(playerDuelStats.userId, duelParticipants.userId))
    .where(eq(duelParticipants.duelId, duelId));
  const me = participants.find((row) => row.userId === viewerId);
  if (!me) return null;

  const state = duel.state as DuelState | null;
  const players = [0, 1].map((seat): PlayerView | null => {
    const row = participants.find((participant) => participant.seat === seat);
    if (!row) return null;
    const live = state?.players[seat as Seat];
    return {
      seat: seat as Seat,
      kind: row.kind,
      name: row.kind === 'library_bot' ? botProfile(row.botLevel).name : (row.name ?? 'قارئ'),
      handle: row.kind === 'library_bot' ? null : (row.handle ?? null),
      avatarUrl:
        row.kind === 'library_bot' || !row.userId ? null : avatarUrlFor(row.userId, row.avatarAt),
      botLevel: row.kind === 'library_bot' ? levelOf(row.botLevel) : null,
      strikes: live?.strikes ?? row.strikes,
      score: live?.score ?? row.score,
      result: row.result,
      rating: row.kind === 'library_bot' ? null : (row.ratingAfter ?? row.lifetimeRating ?? 1000),
    };
  }) as [PlayerView, PlayerView | null];

  const toVerseView = await verseViewer([
    ...(state?.history.map((record) => record.verse) ?? []),
    state?.turn?.pending ?? null,
  ]);

  const history: TurnView[] = (state?.history ?? [])
    .map((record) => ({
      number: record.number,
      seat: record.seat,
      requiredLetter: record.requiredLetter,
      verdict: record.verdict,
      reason: record.reason,
      points: record.points,
      review: record.review ?? null,
      verse: record.verse ? toVerseView(record.verse) : null,
    }))
    .reverse();

  const turn = state?.status === 'active' ? state.turn : null;
  const isCreator = duel.createdBy === viewerId;
  let seasonNameAr: string | null = null;
  if (duel.seasonId) {
    const [season] = await db
      .select({ nameAr: duelSeasons.nameAr })
      .from(duelSeasons)
      .where(eq(duelSeasons.id, duel.seasonId))
      .limit(1);
    seasonNameAr = season?.nameAr ?? null;
  }

  let invite: DuelView['invite'] = null;
  if (isCreator && duel.status === 'lobby' && duel.invitedUserId && duel.inviteExpiresAt) {
    const [invitee] = await db
      .select({ handle: profiles.handle, displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.userId, duel.invitedUserId))
      .limit(1);
    if (invitee) invite = { ...invitee, expiresAt: duel.inviteExpiresAt.toISOString() };
  }

  return {
    id: duel.id,
    status: duel.status as DuelStatus,
    mode: duel.mode,
    isRanked: duel.isRanked,
    betweenFriends,
    rules: (state?.rules ?? duel.rules) as DuelView['rules'],
    seq: duel.lastEventSeq,
    serverNow: new Date().toISOString(),
    viewerSeat: me.seat as Seat,
    isCreator,
    inviteCode: isCreator && duel.status === 'lobby' ? duel.inviteCode : null,
    invite,
    players,
    turn: turn
      ? {
          number: turn.number,
          seat: turn.seat,
          requiredLetter: turn.requiredLetter,
          phase: turn.phase,
          deadline: turn.deadline,
          pending: turn.pending
            ? {
                canUseLibraryText: false,
                ...toVerseView(
                  turn.pending,
                  turn.seat === me.seat && turn.phase === 'confirming' ? state! : undefined,
                ),
                problem: turn.pending.firstLetter ? ruleProblem(state!, turn.pending) : null,
              }
            : null,
        }
      : null,
    history,
    result: state?.result ?? null,
    progression:
      duel.status === 'finished' && me.ratingAfter !== null && me.xpEarned !== null
        ? {
            ratingBefore: me.ratingBefore ?? me.ratingAfter,
            ratingAfter: me.ratingAfter,
            ratingDelta: me.ratingDelta ?? 0,
            xpEarned: me.xpEarned,
            currentStreak: me.currentStreak ?? 0,
            totalXp: me.lifetimeXp ?? me.xpEarned,
            seasonNameAr,
          }
        : null,
    mockRecognizer: getRecognizer().isMock,
    canRecord: (await activeRecordingConsent(viewerId)) !== null,
    recap:
      duel.status === 'finished'
        ? {
            mine: { consented: me.recapConsentAt !== null, includeAudio: me.recapIncludeAudio },
            opponentConsented: participants
              .filter((row) => row.userId !== viewerId && row.kind === 'human')
              .every((row) => row.recapConsentAt !== null),
            isPublic: participants
              .filter((row) => row.kind === 'human')
              .every((row) => row.recapConsentAt !== null),
            sharesRecordings: (await activePublicSharingConsent(viewerId)) !== null,
          }
        : null,
  };
}

export interface DuelListItem {
  id: string;
  status: DuelStatus;
  mode: DuelView['mode'];
  opponentName: string | null;
  opponentAvatarUrl: string | null;
  opponentIsBot: boolean;
  myScore: number;
  theirScore: number;
  result: PlayerView['result'];
  myTurn: boolean;
  updatedAt: Date;
}

/** The viewer's duels, most recently active first. */
export async function listMyDuels(viewerId: string, limit = 20): Promise<DuelListItem[]> {
  const db = getDb();
  const mine = await db
    .select({
      id: duels.id,
      status: duels.status,
      mode: duels.mode,
      state: duels.state,
      updatedAt: duels.updatedAt,
      seat: duelParticipants.seat,
      score: duelParticipants.score,
      result: duelParticipants.result,
    })
    .from(duelParticipants)
    .innerJoin(duels, eq(duels.id, duelParticipants.duelId))
    .where(
      and(
        eq(duelParticipants.userId, viewerId),
        or(eq(duels.status, 'lobby'), eq(duels.status, 'active'), eq(duels.status, 'finished')),
      ),
    )
    .orderBy(desc(duels.updatedAt))
    .limit(limit);
  if (mine.length === 0) return [];

  const others = await db
    .select({
      duelId: duelParticipants.duelId,
      seat: duelParticipants.seat,
      kind: duelParticipants.kind,
      score: duelParticipants.score,
      userId: duelParticipants.userId,
      name: profiles.displayName,
      avatarAt: profiles.avatarUpdatedAt,
      botLevel: duelParticipants.botLevel,
    })
    .from(duelParticipants)
    .leftJoin(profiles, eq(profiles.userId, duelParticipants.userId))
    .where(
      inArray(
        duelParticipants.duelId,
        mine.map((row) => row.id),
      ),
    );

  return mine.map((row) => {
    const opponent = others.find((other) => other.duelId === row.id && other.seat !== row.seat);
    const state = row.state as DuelState | null;
    const turn = state?.status === 'active' ? state.turn : null;
    const acting = turn ? (turn.phase === 'reviewing' ? 1 - turn.seat : turn.seat) : null;
    return {
      id: row.id,
      status: row.status as DuelStatus,
      mode: row.mode,
      opponentName: opponent
        ? opponent.kind === 'library_bot'
          ? botProfile(opponent.botLevel).name
          : (opponent.name ?? 'قارئ')
        : null,
      opponentAvatarUrl:
        opponent && opponent.kind !== 'library_bot' && opponent.userId
          ? avatarUrlFor(opponent.userId, opponent.avatarAt)
          : null,
      opponentIsBot: opponent?.kind === 'library_bot',
      myScore: row.score,
      theirScore: opponent?.score ?? 0,
      result: row.result,
      myTurn: acting === row.seat,
      updatedAt: row.updatedAt,
    };
  });
}

export interface InviteSummary {
  id: string;
  status: DuelStatus;
  hostName: string;
  hostHandle: string;
  hostId: string;
  hostAvatarUrl: string | null;
  rules: DuelView['rules'];
  /** Set when the duel was sent to one reader. */
  invitedUserId: string | null;
  /** When a sent challenge lapses (ISO). */
  expiresAt: string | null;
  /** The challenge's time ran out before anyone accepted. */
  expired: boolean;
}

/** The invite link of a challenge sent to this reader, if it is still waiting. */
export async function pendingInviteFor(duelId: string, userId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ code: duels.inviteCode })
    .from(duels)
    .where(and(eq(duels.id, duelId), eq(duels.invitedUserId, userId), eq(duels.status, 'lobby')))
    .limit(1);
  return row?.code ?? null;
}

/** What an invite link shows before joining. */
export async function getInvite(code: string): Promise<InviteSummary | null> {
  const [row] = await getDb()
    .select({
      id: duels.id,
      status: duels.status,
      rules: duels.rules,
      hostId: duels.createdBy,
      hostName: profiles.displayName,
      hostHandle: profiles.handle,
      hostAvatarAt: profiles.avatarUpdatedAt,
      invitedUserId: duels.invitedUserId,
      inviteExpiresAt: duels.inviteExpiresAt,
    })
    .from(duels)
    .innerJoin(profiles, eq(profiles.userId, duels.createdBy))
    .where(eq(duels.inviteCode, code))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    status: row.status as DuelStatus,
    hostName: row.hostName,
    hostHandle: row.hostHandle,
    hostId: row.hostId,
    hostAvatarUrl: avatarUrlFor(row.hostId, row.hostAvatarAt),
    rules: row.rules as DuelView['rules'],
    invitedUserId: row.invitedUserId,
    expiresAt: row.inviteExpiresAt?.toISOString() ?? null,
    expired: row.inviteExpiresAt !== null && row.inviteExpiresAt.getTime() <= Date.now(),
  };
}

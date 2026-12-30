import { pgEnum } from 'drizzle-orm/pg-core';

/* Identity ----------------------------------------------------------------- */

export const userRole = pgEnum('user_role', ['user', 'moderator', 'admin']);
/** Owner founded the group; admins and moderators help run it. */
export const groupRole = pgEnum('group_role', ['owner', 'admin', 'moderator', 'member']);

/** What a group is about, for finding it in the directory. */
export const groupCategory = pgEnum('group_category', [
  'poet', // one poet
  'era', // an age of poetry
  'meter', // a meter, or prosody
  'theme', // a purpose: ghazal, elegy, praise
  'region', // a land or a city
  'learning', // study circles
  'general',
]);

/** The two pictures a group can carry. */
export const groupImageKind = pgEnum('group_image_kind', ['cover', 'icon']);
/** Open: anyone reads it and joins. Private: only members read its posts; joining is by request or invitation. */
export const groupVisibility = pgEnum('group_visibility', ['open', 'private']);

/** A reader's gender, used to address them and to refer to them correctly in Arabic. */
export const gender = pgEnum('gender', ['male', 'female']);

/** Whom a reader accepts as an opponent in ranked matchmaking. */
export const duelOpponentGender = pgEnum('duel_opponent_gender', ['any', 'male', 'female']);

export const consentKind = pgEnum('consent_kind', [
  'audio_recording', // record and process my voice (required for any recording)
  'audio_public_sharing', // allow a recording to be published publicly
  'audio_evaluation', // allow a recording to be used to evaluate recognition quality
]);

/* Corpus and trust ---------------------------------------------------------- */

/** Legal status of a text. Only public_domain and licensed corpus works may be published. */
export const rightsStatus = pgEnum('rights_status', [
  'public_domain',
  'licensed',
  'user_original',
  'unknown',
  'takedown',
]);

/**
 * How firmly a text is attributed to its poet, in the terms of Arabic scholarship:
 * established = ثابت النسبة, attributed = منسوب, disputed = مختلف في نسبته,
 * unknown = مجهول القائل.
 */
export const attributionConfidence = pgEnum('attribution_confidence', [
  'established',
  'attributed',
  'disputed',
  'unknown',
]);

/** Editorial review of a corpus record against its cited source. */
export const verificationStatus = pgEnum('verification_status', [
  'unreviewed',
  'verified',
  'needs_correction',
  'rejected',
]);

export const poemForm = pgEnum('poem_form', ['classical', 'tafila', 'other']);
export const poemCompleteness = pgEnum('poem_completeness', ['complete', 'excerpt']);

/**
 * Where the stored wording came from:
 * - source_transcription: copied from the cited source (only allowed when the
 *   source's own text is public domain or licensed to us);
 * - editorial_transcription: entered by our editors and checked against the
 *   cited source, which is then a verification reference only.
 */
export const textOrigin = pgEnum('text_origin', [
  'source_transcription',
  'editorial_transcription',
]);

export const sourceKind = pgEnum('source_kind', [
  'print_edition',
  'manuscript',
  'digital_reference',
  'license_agreement',
]);

/* Social -------------------------------------------------------------------- */

export const postKind = pgEnum('post_kind', ['verse', 'poem', 'original', 'thought', 'recitation']);

/** The label shown on a post: موثّق / مرجّح / غير موثّق / نص أصلي. */
export const postAttribution = pgEnum('post_attribution', [
  'verified',
  'likely',
  'unverified',
  'original',
]);

export const contentVisibility = pgEnum('content_visibility', ['public', 'followers']);
export const moderationState = pgEnum('moderation_state', ['visible', 'hidden', 'removed']);
export const reactionKind = pgEnum('reaction_kind', ['like']);

/* Audio and recognition ----------------------------------------------------- */

export const audioPurpose = pgEnum('audio_purpose', ['duel_turn', 'post', 'reply', 'evaluation']);
export const audioStatus = pgEnum('audio_status', [
  'pending_upload',
  'uploaded',
  'processing',
  'ready',
  'failed',
  'deleted',
]);
export const audioVisibility = pgEnum('audio_visibility', ['private', 'public']);
export const transcriptSource = pgEnum('transcript_source', ['asr', 'user_correction']);

/** Outcome of matching a transcript against the corpus. */
export const recognitionDecision = pgEnum('recognition_decision', [
  'verified',
  'likely',
  'no_match',
  'failed',
]);

/* Duels --------------------------------------------------------------------- */

export const duelMode = pgEnum('duel_mode', ['last_letter', 'same_letter']);
/** Which rating a ranked duel moves: the matchmaking queue's, or the one kept between friends. */
export const duelLadder = pgEnum('duel_ladder', ['matchmaking', 'friends']);
export const duelVisibility = pgEnum('duel_visibility', ['private', 'public']);
export const duelStatus = pgEnum('duel_status', [
  'lobby',
  'active',
  'finished',
  'abandoned',
  'cancelled',
]);
export const participantKind = pgEnum('participant_kind', ['human', 'library_bot']);
export const participantResult = pgEnum('participant_result', ['won', 'lost', 'draw', 'abandoned']);

/**
 * A turn's outcome. Low recognition confidence never produces `invalid` on its
 * own: it leads to correction, opponent acceptance, `disputed`, or
 * `accepted_unverified`.
 */
export const turnVerdict = pgEnum('turn_verdict', [
  'pending',
  'valid',
  'invalid',
  'disputed',
  'accepted_unverified',
  'timed_out',
  'passed',
]);

/* Trust and safety ---------------------------------------------------------- */

export const reportTarget = pgEnum('report_target', [
  'post',
  'profile',
  'verse',
  'poem',
  'duel',
  'audio',
]);
export const reportReason = pgEnum('report_reason', [
  'harassment',
  'spam',
  'copyright',
  'wrong_attribution',
  'inappropriate',
  'other',
  'wrong_text', // the wording or diacritics differ from the sources
  'wrong_metadata', // meter, rhyme letter, era, title or other details are wrong
]);
export const reportStatus = pgEnum('report_status', ['open', 'reviewing', 'resolved', 'dismissed']);
export const moderationActionKind = pgEnum('moderation_action_kind', [
  'hide',
  'restore',
  'remove',
  'warn',
  'suspend',
  'unsuspend',
  'correct_attribution',
]);
export const takedownStatus = pgEnum('takedown_status', [
  'received',
  'reviewing',
  'actioned',
  'rejected',
  'counter_noticed',
]);

/** What a notification is about. */
export const notificationKind = pgEnum('notification_kind', [
  'reply',
  'like',
  'follow',
  'duel_joined',
  'duel_invite',
  'referral',
  'moderation',
  'duel_result',
  'achievement',
  'frame',
  'mention',
  'repost',
  'quote',
  'group_invite',
  'group_request',
  'group_approved',
  'group_post',
  'group_opening',
]);

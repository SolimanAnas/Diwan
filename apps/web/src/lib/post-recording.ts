/** Limits and retention for recitations attached to posts and replies (client-safe). */

/** A recitation may hold several verses, so posts allow longer clips than duel turns. */
export const POST_RECORDING_LIMITS = { maxSeconds: 60, maxBytes: 3_000_000 } as const;

/** A recording that never gets attached to a published post is deleted after this. */
export const UNATTACHED_RECORDING_HOURS = 24;

export interface UploadedRecording {
  ok: true;
  assetId: string;
  audioUrl: string;
  transcript: string;
  mockRecognizer: boolean;
}

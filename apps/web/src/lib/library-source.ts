/*
 * Which source the library reads from: the curated corpus on the server (Neon), or the
 * full archive in this browser. The rules live here, apart from React, so they can be
 * tested on their own.
 *
 * The invariant: the hint cookie only ever decides what the SERVER renders first. It is
 * never proof that an archive exists. The client validates the real local database, and
 * anything short of a valid archive means the curated library.
 */

export const ARCHIVE_HINT_COOKIE = 'diwan-archive';

/** True only for the exact value the client writes when it has a validated archive. */
export function hasArchiveHint(cookieValue: string | undefined | null): boolean {
  return cookieValue === '1';
}

/** The slice of the worker's status the decision needs. */
export interface ArchiveStatusLike {
  supported: boolean;
  installed: boolean;
  damaged?: boolean;
}

export type ArchiveGate = 'checking' | 'ready' | 'unavailable';

/** Whether a reported status may be used: supported, installed, and not found damaged. */
export function gateFromStatus(status: ArchiveStatusLike | null): ArchiveGate {
  if (!status) return 'checking';
  return status.supported && status.installed && !status.damaged ? 'ready' : 'unavailable';
}

/**
 * What a library view shows, given the server's hint and the client's validated gate.
 *  - no hint: curated results from the server, with no archive code involved;
 *  - hint, still validating: a neutral shell (no flash of the wrong results);
 *  - hint, archive valid: the local archive;
 *  - hint, archive missing/damaged: back to curated (the cookie is cleared, the page refreshes).
 */
export type LibraryView = 'curated' | 'archive-shell' | 'archive' | 'curated-fallback';

export function chooseLibraryView(hint: boolean, gate: ArchiveGate): LibraryView {
  if (!hint) return 'curated';
  if (gate === 'checking') return 'archive-shell';
  return gate === 'ready' ? 'archive' : 'curated-fallback';
}

/**
 * Whether an archive hit is a curated verse. The server's answer (matched by poem slug and
 * position) decides; if it could not be asked, the archive's own verified flag stands in.
 */
export function isCuratedHit(
  curatedKeys: ReadonlySet<string> | null,
  key: string,
  archiveStatus: string,
): boolean {
  return curatedKeys ? curatedKeys.has(key) : archiveStatus === 'verified';
}

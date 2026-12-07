import 'server-only';

/** Largest picture accepted after the browser has shrunk it (bytes). */
export const POST_IMAGE_MAX_BYTES = 700_000;
/** Unattached pictures one reader may hold at once (drafts that were never published). */
export const POST_IMAGES_PENDING_MAX = 12;

export type PostImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** The picture format read from its first bytes, or null when it is not one we serve. */
export function sniffImageType(bytes: Uint8Array): PostImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

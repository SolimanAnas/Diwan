import 'server-only';
import sharp from 'sharp';
import { sniffImageType, type PostImageType } from './post-images';
import { readForm } from './request-body';

/** The longest side accepted. The browser shrinks pictures well below this before sending. */
export const IMAGE_MAX_SIDE = 4096;

export interface CleanImage {
  mimeType: PostImageType;
  data: Buffer;
  width: number;
  height: number;
}

export type ImageUploadResult =
  { ok: true; image: CleanImage } | { ok: false; status: number; message: string };

const UNREADABLE = 'تعذّرت قراءة الصورة.';
const TOO_LARGE = 'الصورة كبيرة جدًا.';

const FORMATS = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' } as const;

/**
 * Decode a picture and write it out again. What is stored is therefore a real, still picture of
 * a known size, without the location and camera details a phone puts in the file. Returns null
 * when it cannot be read, and 'too_large' when it is over the pixel or byte limit.
 */
export async function cleanImage(
  bytes: Uint8Array,
  mimeType: PostImageType,
  maxBytes: number,
): Promise<CleanImage | 'too_large' | null> {
  const format = FORMATS[mimeType];
  const open = () => sharp(bytes, { limitInputPixels: IMAGE_MAX_SIDE ** 2 });
  try {
    // Reads the header only: an oversized picture is refused before it is decoded.
    const {
      width,
      height,
      format: actual,
    } = await sharp(bytes, {
      limitInputPixels: false,
    }).metadata();
    if (actual !== format) return null;
    if (width > IMAGE_MAX_SIDE || height > IMAGE_MAX_SIDE) return 'too_large';
    for (const quality of [88, 76, 64]) {
      // autoOrient first: the orientation is one of the details that is dropped.
      const picture = open().autoOrient();
      const { data, info } = await (
        format === 'png' ? picture.png() : picture.toFormat(format, { quality })
      ).toBuffer({ resolveWithObject: true });
      if (data.byteLength <= maxBytes) {
        return { mimeType, data, width: info.width, height: info.height };
      }
      if (format === 'png') break;
    }
    return 'too_large';
  } catch {
    return null;
  }
}

/** Read the `image` field of a multipart upload as a checked, cleaned picture. */
export async function readImageUpload(
  request: Request,
  maxBytes: number,
): Promise<ImageUploadResult> {
  const fail = (status: number, message: string): ImageUploadResult => ({
    ok: false,
    status,
    message,
  });
  const form = await readForm(request, maxBytes + 64_000);
  if (!form.ok) return fail(form.status, form.status === 413 ? TOO_LARGE : UNREADABLE);
  const file = form.value.get('image');
  if (!(file instanceof Blob) || file.size === 0) return fail(400, UNREADABLE);
  if (file.size > maxBytes) return fail(413, TOO_LARGE);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(bytes);
  if (!mimeType) return fail(415, 'صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.');
  const image = await cleanImage(bytes, mimeType, maxBytes);
  if (image === 'too_large') return fail(413, TOO_LARGE);
  if (!image) return fail(415, UNREADABLE);
  return { ok: true, image };
}

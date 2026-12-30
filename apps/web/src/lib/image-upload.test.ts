import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { IMAGE_MAX_SIDE, readImageUpload } from './image-upload';

const LIMIT = 700_000;

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#8a3324' } });

function upload(bytes: Uint8Array, maxBytes = LIMIT) {
  const form = new FormData();
  form.set('image', new Blob([new Uint8Array(bytes)]), 'a');
  return readImageUpload(
    new Request('http://localhost/', { method: 'POST', body: form }),
    maxBytes,
  );
}

describe('readImageUpload', () => {
  it.each(['jpeg', 'png', 'webp'] as const)('keeps a %s with its real size', async (format) => {
    const result = await upload(await picture(40, 30).toFormat(format).toBuffer());
    expect(result).toMatchObject({
      ok: true,
      image: { mimeType: `image/${format}`, width: 40, height: 30 },
    });
  });

  it('drops the location and camera details, after turning the picture upright', async () => {
    const original = await picture(40, 30)
      .jpeg()
      .withExif({ IFD0: { Make: 'SecretCam' }, IFD3: { GPSLatitude: '24/1 42/1 0/1' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const result = await upload(original);
    if (!result.ok) throw new Error(result.message);
    expect(result.image).toMatchObject({ width: 30, height: 40 });
    const { exif, orientation } = await sharp(result.image.data).metadata();
    expect({ exif, orientation }).toEqual({ exif: undefined, orientation: undefined });
  });

  it('refuses a small file that unfolds into a huge picture', async () => {
    const wide = await picture(IMAGE_MAX_SIDE + 1, 1)
      .png()
      .toBuffer();
    expect(await upload(wide)).toMatchObject({ ok: false, status: 413 });

    // The header claims 100000 × 100000; it is refused without decoding.
    const bomb = await picture(10, 10).png().toBuffer();
    bomb.writeUInt32BE(100_000, 16);
    bomb.writeUInt32BE(100_000, 20);
    expect((await upload(bomb)).ok).toBe(false);
  });

  it('keeps only the first frame of an animation', async () => {
    const frames = await sharp({
      create: { width: 8, height: 24, channels: 3, background: '#000', pageHeight: 8 },
    })
      .webp({ loop: 0 })
      .toBuffer();
    const result = await upload(frames);
    if (!result.ok) throw new Error(result.message);
    expect(result.image.height).toBe(8);
    expect((await sharp(result.image.data, { animated: true }).metadata()).pages ?? 1).toBe(1);
  });

  it('refuses files that only start like a picture', async () => {
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 0x41)]);
    expect(await upload(fake)).toMatchObject({ ok: false, status: 415 });
    expect(await upload(Buffer.from('<svg onload=alert(1)>'))).toMatchObject({ status: 415 });
  });
});

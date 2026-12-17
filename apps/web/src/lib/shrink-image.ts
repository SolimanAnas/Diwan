/**
 * Crop a picture to `ratio` (width : height) around its middle and shrink it in the
 * browser to a JPEG of at most `maxBytes`, trying smaller sizes and lower quality in turn.
 * Throws Error('too-large') when even the smallest attempt is over the limit.
 */
export async function shrinkImage(
  file: File,
  { width: targetWidth, ratio, maxBytes }: { width: number; ratio: number; maxBytes: number },
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    let sw = bitmap.width;
    let sh = Math.max(1, Math.round(sw / ratio));
    if (sh > bitmap.height) {
      sh = bitmap.height;
      sw = Math.max(1, Math.round(sh * ratio));
    }
    const sx = Math.floor((bitmap.width - sw) / 2);
    const sy = Math.floor((bitmap.height - sh) / 2);
    const floor = Math.min(targetWidth, Math.max(160, Math.round(targetWidth / 3)));
    let width = Math.min(targetWidth, sw);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const height = Math.max(1, Math.round(width / ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('canvas');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
      for (const quality of [0.86, 0.72, 0.6]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', quality),
        );
        if (blob && blob.size <= maxBytes) return blob;
      }
      width = Math.max(floor, Math.round(width * 0.75));
    }
    throw new Error('too-large');
  } finally {
    bitmap.close();
  }
}

import { LIMITS } from '../types/lulab';

export const MAX_AVATAR_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw upload cap

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image file. Try a PNG, JPEG, or WebP photo.'));
    };
    img.src = objectUrl;
  });
}

function renderSquareDataUrl(img: HTMLImageElement, size: number, mime: string, quality: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser canvas is unavailable for photo resizing.');

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  return canvas.toDataURL(mime, quality);
}

/**
 * Center-crops and compresses an uploaded image file client-side so it fits cleanly
 * inside LIMITS.AVATAR_URL_MAX while remaining crisp at avatar sizes.
 */
export async function processAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPEG, WebP, or GIF).');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Photo must be 15 MB or smaller.');
  }

  const img = await loadImageFromFile(file);
  const attempts: Array<{ size: number; mime: string; quality: number }> = [
    { size: 192, mime: 'image/webp', quality: 0.85 },
    { size: 192, mime: 'image/jpeg', quality: 0.82 },
    { size: 144, mime: 'image/jpeg', quality: 0.72 },
    { size: 112, mime: 'image/jpeg', quality: 0.62 },
  ];

  for (const attempt of attempts) {
    const dataUrl = renderSquareDataUrl(img, attempt.size, attempt.mime, attempt.quality);
    if (dataUrl.length <= LIMITS.AVATAR_URL_MAX) {
      return dataUrl;
    }
  }

  throw new Error('That image could not be compressed small enough for a profile picture.');
}

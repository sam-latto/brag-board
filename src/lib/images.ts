export const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;
/** Largest image we'll decode: about 50 megapixels, well above any phone screenshot. */
export const MAX_SCREENSHOT_PIXELS = 50_000_000;
const MAX_EDGE = 1600;

export type ScreenshotError = 'not-an-image' | 'too-large' | 'too-many-pixels' | 'unreadable';

/** Reads an image's width and height from its header, without decoding the whole picture. */
export function readImageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const finish = (size: { width: number; height: number } | null) => {
      URL.revokeObjectURL(url);
      resolve(size);
    };
    img.onload = () => finish({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => finish(null);
    img.src = url;
  });
}

/**
 * Prepares a screenshot for posting. The image is decoded and redrawn onto a
 * canvas, which checks that it really is an image (not just named like one),
 * shrinks very large images, and drops all metadata such as EXIF location.
 * Its size is checked first, so a small file with huge dimensions can't
 * freeze the tab while decoding.
 */
export async function prepareScreenshot(
  file: File,
): Promise<{ ok: true; blob: Blob } | { ok: false; error: ScreenshotError }> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'not-an-image' };
  if (file.size > MAX_SCREENSHOT_BYTES) return { ok: false, error: 'too-large' };

  const size = await readImageSize(file);
  if (!size || size.width === 0 || size.height === 0) return { ok: false, error: 'unreadable' };
  if (size.width * size.height > MAX_SCREENSHOT_PIXELS) return { ok: false, error: 'too-many-pixels' };

  const scale = Math.min(1, MAX_EDGE / Math.max(size.width, size.height));
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
  } catch {
    return { ok: false, error: 'unreadable' };
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return { ok: false, error: 'unreadable' };
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return blob ? { ok: true, blob } : { ok: false, error: 'unreadable' };
}

export const SCREENSHOT_ERROR_TEXT: Record<ScreenshotError, string> = {
  'not-an-image': 'That file isn’t an image. Pick a screenshot.',
  'too-large': 'That image is over 10 MB. Pick a smaller one.',
  'too-many-pixels': 'That image is too big to use. Pick a normal screenshot.',
  unreadable: 'That image couldn’t be opened. If it’s a HEIC photo, try a screenshot instead.',
};

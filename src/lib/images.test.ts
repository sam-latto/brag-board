import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_SCREENSHOT_BYTES, prepareScreenshot } from './images';

const SIZES: Record<string, [number, number]> = { big: [4000, 3000], huge: [20000, 20000] };

function file(bytes: number, type: string, name = 'shot.png'): File {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: bytes });
  return f;
}

describe('prepareScreenshot', () => {
  let drawn: { width: number; height: number } | null;
  let blobType: string | undefined;
  const close = vi.fn();

  beforeEach(() => {
    drawn = null;
    blobType = undefined;
    // jsdom can't load images: stand in for object URLs and for reading an image's size.
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: (f: File) => `blob:${f.name}`, revokeObjectURL: () => undefined }),
    );
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        naturalWidth = 0;
        naturalHeight = 0;
        set src(url: string) {
          queueMicrotask(() => {
            if (url.includes('fake')) return this.onerror?.();
            const key = Object.keys(SIZES).find((k) => url.includes(k));
            [this.naturalWidth, this.naturalHeight] = key ? SIZES[key]! : [800, 600];
            this.onload?.();
          });
        }
      },
    );
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (f: File) => {
        if (f.name.includes('fake')) throw new Error('cannot decode');
        const big = f.name.includes('big');
        return { width: big ? 4000 : 800, height: big ? 3000 : 600, close };
      }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => ({ drawImage: () => undefined }) as unknown as CanvasRenderingContext2D as never,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, cb, type) {
      drawn = { width: this.width, height: this.height };
      blobType = type;
      cb(new Blob(['jpeg'], { type: type ?? 'image/png' }));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects files that are not images by type', async () => {
    expect(await prepareScreenshot(file(10, 'text/html', 'a.html'))).toEqual({ ok: false, error: 'not-an-image' });
    expect(await prepareScreenshot(file(10, '', 'a.png'))).toEqual({ ok: false, error: 'not-an-image' });
  });

  it('rejects files over the size limit before decoding', async () => {
    const result = await prepareScreenshot(file(MAX_SCREENSHOT_BYTES + 1, 'image/png'));
    expect(result).toEqual({ ok: false, error: 'too-large' });
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it('rejects a file named like an image whose content is not one', async () => {
    expect(await prepareScreenshot(file(10, 'image/png', 'fake.png'))).toEqual({ ok: false, error: 'unreadable' });
  });

  it('re-encodes the image as JPEG, which drops EXIF and other metadata', async () => {
    const result = await prepareScreenshot(file(1000, 'image/jpeg', 'photo.jpg'));
    expect(result.ok).toBe(true);
    expect(blobType).toBe('image/jpeg');
    expect(result.ok && result.blob.type).toBe('image/jpeg');
    expect(drawn).toEqual({ width: 800, height: 600 });
    expect(close).toHaveBeenCalled();
  });

  it('shrinks large images to at most 1600 px on the long edge, while decoding', async () => {
    await prepareScreenshot(file(1000, 'image/png', 'big.png'));
    expect(drawn).toEqual({ width: 1600, height: 1200 });
    expect(createImageBitmap).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ resizeWidth: 1600, resizeHeight: 1200 }),
    );
  });

  it('refuses images with huge dimensions before decoding them', async () => {
    expect(await prepareScreenshot(file(1000, 'image/png', 'huge.png'))).toEqual({
      ok: false,
      error: 'too-many-pixels',
    });
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it('reports unreadable when the canvas cannot draw', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await prepareScreenshot(file(1000, 'image/png'))).toEqual({ ok: false, error: 'unreadable' });
  });

  it('reports unreadable when encoding fails', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(null));
    expect(await prepareScreenshot(file(1000, 'image/png'))).toEqual({ ok: false, error: 'unreadable' });
  });
});

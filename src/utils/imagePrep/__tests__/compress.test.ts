// Upload compression (utils/imagePrep/compress.ts): sizes, passthrough, smallest pick.
import {
  UPLOAD_MAX_SIDE, compressForUpload, compressPicture, encodeSmallest, fitScale, isPassthrough, renameForBlob,
} from '../compress';

type Enc = Record<string, (q?: number) => Blob | null>;

/** A canvas whose toBlob returns what `enc` says per type ("image/webp@1" = lossless). */
function fakeCanvas(enc: Enc, alpha = true): HTMLCanvasElement {
  return {
    width: 4,
    height: 4,
    toBlob(cb: (b: Blob | null) => void, type: string, q?: number) {
      const key = type === 'image/webp' && q === 1 ? 'image/webp@1' : type;
      cb(enc[key] ? enc[key](q) : null);
    },
    getContext: () => ({
      getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, alpha ? 10 : 255]) }),
    }),
  } as unknown as HTMLCanvasElement;
}

const sized = (n: number, type: string) => new Blob([new Uint8Array(n)], { type });

describe('compress', () => {
  const realUA = navigator.userAgent;
  const setUA = (ua: string) => Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });
  afterEach(() => setUA(realUA));

  test('sizes per kind', () => {
    expect(UPLOAD_MAX_SIDE).toEqual({ logo: 512, flag: 256, photo: 768, group: 1080, asset: 1920 });
    expect(fitScale(1024, 512, 512)).toBe(0.5);
    expect(fitScale(100, 100, 512)).toBe(1);
    expect(fitScale(3840, 2160, { w: 1920, h: 1080 })).toBe(0.5);
  });

  test('GIF, SVG and non-pictures pass through', async () => {
    expect(isPassthrough('image/gif')).toBe(true);
    expect(isPassthrough('image/svg+xml')).toBe(true);
    expect(isPassthrough('')).toBe(true);
    expect(isPassthrough('video/mp4')).toBe(true);
    expect(isPassthrough('image/png')).toBe(false);
    const gif = sized(10, 'image/gif');
    expect(await compressPicture(gif, 'logo')).toBeNull();
    expect(await compressForUpload(gif, 'logo')).toBe(gif);
  });

  test('without createImageBitmap the file is kept', async () => {
    const png = sized(10, 'image/png');
    expect(await compressForUpload(png, 'photo')).toBe(png);
  });

  test('picks the smallest of lossy, lossless (logos on Chromium) and original', async () => {
    setUA('Mozilla/5.0 Chrome/120.0');
    const lossy = sized(500, 'image/webp');
    const lossless = sized(300, 'image/webp');
    const canvas = fakeCanvas({ 'image/webp': () => lossy, 'image/webp@1': () => lossless });
    expect(await encodeSmallest(canvas, 'logo')).toBe(lossless);
    // Photos never try lossless.
    expect(await encodeSmallest(canvas, 'photo')).toBe(lossy);
    const tinyOriginal = sized(100, 'image/jpeg');
    expect(await encodeSmallest(canvas, 'photo', tinyOriginal)).toBe(tinyOriginal);
  });

  test('no WebP encoder: PNG when transparent, JPEG when opaque', async () => {
    setUA('Mozilla/5.0 Safari/605');
    const png = sized(800, 'image/png');
    const jpg = sized(200, 'image/jpeg');
    // Safari returns PNG for an unsupported type.
    const enc: Enc = { 'image/webp': () => png, 'image/png': () => png, 'image/jpeg': () => jpg };
    expect(await encodeSmallest(fakeCanvas(enc, true), 'logo')).toBe(png);
    expect(await encodeSmallest(fakeCanvas(enc, false), 'photo')).toBe(jpg);
  });

  test('file names follow the new type', () => {
    expect(renameForBlob('a.png', sized(1, 'image/webp'))).toBe('a.webp');
    expect(renameForBlob('p', sized(1, 'image/jpeg'))).toBe('p.jpg');
    expect(renameForBlob(undefined, sized(1, 'image/webp'))).toBeUndefined();
  });
});

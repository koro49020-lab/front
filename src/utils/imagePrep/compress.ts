// Upload-side compression: every picture that goes to Cloudinary is stored as
// small as it can be while still looking clean on an overlay.
//
// One lossy WebP pass (it keeps transparency) at the largest size an overlay
// ever draws that kind, then the smallest of a few encodes wins. Overlays still
// fetch a sized AVIF variant of the stored file (Themes/shared/cdnImage.ts).
// GIFs (animated logos), SVGs and anything that is not a picture pass through.

export type UploadKind = 'logo' | 'flag' | 'photo' | 'group' | 'asset';

/** Longest side stored per kind (overlay variants: logo 256/512, flag 128, photo 512/768). */
export const UPLOAD_MAX_SIDE: Record<UploadKind, number> = {
  logo: 512,
  flag: 256,
  photo: 768,
  group: 1080, // square team group roster photo (1080×1080)
  asset: 1920,
};

/** Lossy WebP quality per kind: flat logos need a bit more to keep edges crisp. */
export const UPLOAD_WEBP_QUALITY: Record<UploadKind, number> = {
  logo: 0.88,
  flag: 0.85,
  photo: 0.82,
  group: 0.85,
  asset: 0.78,
};

/** Fallback for opaque pictures where the browser cannot encode WebP (Safari). */
const JPEG_QUALITY = 0.85;

/** Limits the long side (number) or fits inside a box ({ w, h }). */
export type MaxSize = number | { w: number; h: number };

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), type, quality);
    } catch {
      resolve(null);
    }
  });
}

function isChromium(): boolean {
  try {
    return typeof navigator !== 'undefined' && /\bChrom(?:e|ium)\//.test(navigator.userAgent);
  } catch {
    return false;
  }
}

function hasTransparency(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return true;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
    return false;
  } catch {
    return true;
  }
}

/** Whether a picture of this type is kept as it is. */
export function isPassthrough(type: string): boolean {
  return !/^image\//i.test(type || '') || /^image\/(gif|svg)/i.test(type);
}

/**
 * The smallest good encode of `canvas` for `kind`:
 *  - lossy WebP at the kind's quality (transparency kept);
 *  - for logos/flags on Chromium also lossless WebP (flat art is often smaller);
 *  - without WebP support: PNG if transparent, else JPEG;
 *  - `original`, when given, if it is smaller still (same pixel size only).
 */
export async function encodeSmallest(
  canvas: HTMLCanvasElement,
  kind: UploadKind,
  original?: Blob | null,
): Promise<Blob> {
  const candidates: Blob[] = [];
  const lossy = await toBlob(canvas, 'image/webp', UPLOAD_WEBP_QUALITY[kind]);
  const webpOk = !!lossy && lossy.type === 'image/webp';
  if (webpOk) {
    candidates.push(lossy!);
    if ((kind === 'logo' || kind === 'flag') && isChromium()) {
      const lossless = await toBlob(canvas, 'image/webp', 1);
      if (lossless && lossless.type === 'image/webp') candidates.push(lossless);
    }
  } else if (hasTransparency(canvas)) {
    const png = await toBlob(canvas, 'image/png');
    if (png) candidates.push(png);
  } else {
    const jpg = await toBlob(canvas, 'image/jpeg', JPEG_QUALITY);
    if (jpg && jpg.type === 'image/jpeg') candidates.push(jpg);
    else if (lossy) candidates.push(lossy);
  }
  if (original) candidates.push(original);
  if (!candidates.length) throw new Error('This picture could not be encoded');
  return candidates.reduce((a, b) => (b.size < a.size ? b : a));
}

export interface Compressed {
  blob: Blob;
  width: number;
  height: number;
}

/** Scale factor so the picture fits `max`, never enlarging. */
export function fitScale(width: number, height: number, max: MaxSize): number {
  return typeof max === 'number'
    ? Math.min(1, max / Math.max(width, height))
    : Math.min(1, max.w / width, max.h / height);
}

/**
 * Resizes + re-encodes one picture for upload. Returns the input unchanged
 * for GIF / SVG / non-pictures and when the browser can't decode it.
 */
export async function compressPicture(file: Blob, kind: UploadKind, max: MaxSize = UPLOAD_MAX_SIDE[kind]): Promise<Compressed | null> {
  if (isPassthrough(file.type) || typeof createImageBitmap !== 'function') return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    return null;
  }
  const scale = fitScale(bitmap.width, bitmap.height, max);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) { bitmap.close(); return null; }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await encodeSmallest(canvas, kind, scale === 1 ? file : null);
  return { blob, width, height };
}

/** compressPicture for uploadToCloudinary: just the blob (the input on passthrough/failure). */
export async function compressForUpload(file: Blob, kind: UploadKind): Promise<Blob> {
  try {
    const out = await compressPicture(file, kind);
    return out ? out.blob : file;
  } catch {
    return file;
  }
}

/** `name` with its extension matching `blob`'s type (a.png → a.webp). */
export function renameForBlob(name: string | undefined, blob: Blob): string | undefined {
  if (!name) return name;
  const m = /^image\/([a-z0-9.+-]+)/i.exec(blob.type || '');
  if (!m) return name;
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase().replace('svg+xml', 'svg');
  return name.replace(/\.[a-z0-9]+$/i, '') + '.' + ext;
}

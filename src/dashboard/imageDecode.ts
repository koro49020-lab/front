// Any picture → something a canvas can draw, so every format ends up as the
// same compressed WebP (hudAssets.ts compressAsset):
//   1. createImageBitmap: PNG, JPEG, WebP, AVIF, GIF, BMP, ICO (fast path).
//   2. An <img> element: SVG and anything else the browser can show.
//   3. Decoders loaded only when needed: HEIC/HEIF (phone photos, heic2any)
//      and TIFF (utif).

export const EXTRA_IMAGE_EXT = /\.(heic|heif|tiff?|svg|bmp|ico|jfif|pjpeg|pjp|apng|jxl)$/i;

const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
const isTiff = (f: File) => /image\/tiff/i.test(f.type) || /\.tiff?$/i.test(f.name);
const isSvg = (f: File) => f.type === 'image/svg+xml' || /\.svg$/i.test(f.name);

/** An SVG with no size of its own is drawn this wide. */
const SVG_DEFAULT_W = 1920;

function viaImg(blob: Blob, svg: boolean): Promise<ImageBitmap> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = async () => {
      try {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (svg && (!w || !h)) { w = SVG_DEFAULT_W; h = Math.round((SVG_DEFAULT_W * 9) / 16); }
        if (!w || !h) throw new Error('no size');
        // An SVG is drawn at a large size so it stays sharp after scaling down.
        if (svg && Math.max(w, h) < SVG_DEFAULT_W) {
          const k = SVG_DEFAULT_W / Math.max(w, h);
          w = Math.round(w * k);
          h = Math.round(h * k);
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(img, 0, 0, w, h);
        resolve(await createImageBitmap(c));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not shown by the browser')); };
    img.src = url;
  });
}

async function heicToBlob(file: File): Promise<Blob> {
  const heic2any = (await import('heic2any')).default as (o: { blob: Blob; toType: string; quality?: number }) => Promise<Blob | Blob[]>;
  const out = await heic2any({ blob: file, toType: 'image/png' });
  return Array.isArray(out) ? out[0] : out;
}

async function tiffToBitmap(file: File): Promise<ImageBitmap> {
  const UTIF: any = await import('utif');
  const lib = UTIF.default || UTIF;
  const buf = await file.arrayBuffer();
  const ifds = lib.decode(buf);
  if (!ifds.length) throw new Error('no picture inside');
  lib.decodeImage(buf, ifds[0]);
  const rgba: Uint8Array = lib.toRGBA8(ifds[0]);
  const w = ifds[0].width;
  const h = ifds[0].height;
  return createImageBitmap(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h));
}

/** The picture, decoded; throws a plain message when nothing can read it. */
export async function decodeAnyImage(file: File): Promise<ImageBitmap> {
  const tried: string[] = [];
  if (!isSvg(file) && !isHeic(file) && !isTiff(file)) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch { tried.push('browser'); }
  }
  if (isHeic(file)) {
    try {
      return await createImageBitmap(await heicToBlob(file));
    } catch { tried.push('HEIC'); }
  }
  if (isTiff(file)) {
    try {
      return await tiffToBitmap(file);
    } catch { tried.push('TIFF'); }
  }
  try {
    // A dropped / pasted SVG often has no type: an untyped blob is not drawn as SVG.
    const blob = isSvg(file) && file.type !== 'image/svg+xml' ? new Blob([file], { type: 'image/svg+xml' }) : file;
    return await viaImg(blob, isSvg(file));
  } catch { tried.push('image'); }
  throw new Error(`${file.name}: this picture could not be read (${tried.join(', ')}). Save it as PNG or JPG and try again.`);
}

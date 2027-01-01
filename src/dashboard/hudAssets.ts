// DisplayHud "Assets": labelled static images of a tournament, each opened in
// OBS through a browser link.
//
// Size: every image is re-encoded here, in the browser, before upload: at
// most ASSET_MAX_SIDE px on its long side and saved as WebP (a compact binary
// format that keeps transparency). The smaller of that and the original is
// sent. The file goes straight to Cloudinary; the backend only keeps
// { id, label, category, url, w, h, bytes } (PUT /api/tournaments/:id/assets).
//
// Server bandwidth: the browser link is public/asset.html with the image
// address inside the link, so OBS loads the page from the static host and the
// image from Cloudinary's CDN, and never calls the backend.
//
// Videos (looping backgrounds) are compressed here too (videoCompress.ts:
// first 5 s, ≤ 1080p, H.264, no audio) and played exactly as stored.
import axios from 'axios';
import api from '../login/api';
import { isVideoUrl, videoPosterUrl } from './sceneMedia.ts';
import { MAX_VIDEO_SECONDS, compressVideo } from './videoCompress.ts';
import { EXTRA_IMAGE_EXT, decodeAnyImage } from './imageDecode.ts';
import { UPLOAD_WEBP_QUALITY, encodeSmallest } from '../utils/imagePrep/compress.ts';

export interface HudAsset {
  id: string;
  label: string;
  /** The group it is shown in (e.g. "Sponsors", "Lower thirds"); older assets have none = "General". */
  category?: string;
  url: string;
  w: number;
  h: number;
  bytes: number;
  /** 'video' = a looping muted background (video/upload URL); missing = 'image'. */
  kind?: 'image' | 'video';
  /** Seconds, videos only. */
  duration?: number;
}

export const ASSET_MAX_SIDE = 1920;
/** Info link backgrounds: at most 1920×1080 (a 16:9 picture comes out exactly that), like background videos. */
export const BACKGROUND_MAX_SIZE = { w: 1920, h: 1080 };
// Any picture or video: everything is converted in the browser (pictures →
// WebP at the usual size/quality, imageDecode.ts; videos → first 5 s, H.264
// MP4, videoCompress.ts). Extensions too, as .mkv / .heic often have no type.
export const VIDEO_EXT = /\.(mp4|m4v|mov|qt|webm|mkv|avi|wmv|asf|flv|f4v|ts|mts|m2ts|mpg|mpeg|m2v|3gp|3g2|ogv|ogg|vob|mxf|hevc|h264|h265)$/i;
export const VIDEO_TYPES = 'video/*,.mkv,.avi,.wmv,.flv,.ts,.mts,.m2ts,.mpg,.mpeg,.3gp,.ogv,.mov,.m4v,.mxf,.vob';
export const MEDIA_ACCEPT = `image/*,.heic,.heif,.tif,.tiff,.svg,.bmp,.ico,.jfif,${VIDEO_TYPES}`;
export const isVideoFile = (f: File) => f.type.startsWith('video/') || (!f.type.startsWith('image/') && VIDEO_EXT.test(f.name));
export const isImageFile = (f: File) => f.type.startsWith('image/') || EXTRA_IMAGE_EXT.test(f.name) || /\.(png|jpe?g|webp|avif|gif)$/i.test(f.name);
// The source can be big: only its first seconds are read and re-encoded.
const MAX_VIDEO_INPUT_BYTES = 1024 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_BYTES = 12 * 1024 * 1024;
export { MAX_VIDEO_SECONDS };

export const assetKind = (a: Pick<HudAsset, 'url' | 'kind'>): 'image' | 'video' =>
  a.kind === 'video' || isVideoUrl(a.url) ? 'video' : 'image';
export const ASSET_WEBP_QUALITY = UPLOAD_WEBP_QUALITY.asset;
export const MAX_ASSETS = 60;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// HUD assets may live on a second Cloudinary account: set
// REACT_APP_ASSET_CLOUD_NAME + REACT_APP_ASSET_UPLOAD_PRESET (an UNSIGNED
// preset on that account) at build time. Unset = the main account and the
// existing logo preset. Team logos / photos stay on the main account.
const CLOUD_NAME = process.env.REACT_APP_ASSET_CLOUD_NAME || 'dczgqqgdp';
// If the preset turns out to shrink or re-encode big images, make an unsigned
// "hud_asset" preset with no incoming transformation and set it in the env.
export const ASSET_UPLOAD_PRESET = process.env.REACT_APP_ASSET_UPLOAD_PRESET || 'team_logo';
const ASSET_FOLDER = 'tournaments/assets';

export const DEFAULT_ASSET_CATEGORY = 'General';
export const MAX_CATEGORY_LENGTH = 40;

/** The category an asset is shown under (older assets have none). */
export const assetCategory = (a: Pick<HudAsset, 'category'>) => (a.category || '').trim() || DEFAULT_ASSET_CATEGORY;

/** A typed category name, tidied the way the backend stores it. */
export const cleanCategory = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, MAX_CATEGORY_LENGTH);

/** The categories in use, in the order their first asset appears. */
export const assetCategories = (assets: HudAsset[]) => Array.from(new Set(assets.map(assetCategory)));

export const newAssetId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** The file's own name, less its extension: "Sponsor-board_final.png" → "Sponsor-board_final". */
export const labelFromFileName = (name: string) =>
  name.replace(/\.[a-z0-9]+$/i, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Asset';

export const formatBytes = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export interface CompressedAsset {
  blob: Blob;
  width: number;
  height: number;
  originalBytes: number;
  kind: 'image' | 'video';
  /** Seconds, videos only. */
  duration?: number;
  /** Videos only: the source was longer than MAX_VIDEO_SECONDS and was cut. */
  trimmed?: boolean;
  /** File extension to upload under. */
  ext?: string;
}

async function prepareVideo(file: File, onProgress?: (fraction: number) => void): Promise<CompressedAsset> {
  if (file.size > MAX_VIDEO_INPUT_BYTES) throw new Error(`${file.name}: bigger than 1 GB`);
  const v = await compressVideo(file, onProgress);
  if (v.blob.size > MAX_VIDEO_UPLOAD_BYTES) throw new Error(`${file.name}: still over 12 MB after compression`);
  return {
    blob: v.blob, width: v.width, height: v.height, originalBytes: file.size,
    kind: 'video', duration: v.duration, trimmed: v.trimmed, ext: v.ext,
  };
}

/**
 * A picture shrunk to maxSide and re-encoded as WebP (or the original, if that
 * is smaller); a video cut to its first MAX_VIDEO_SECONDS and re-encoded
 * (videoCompress.ts). `onProgress` reports video encoding (0..1).
 */
export async function compressAsset(
  file: File,
  maxSide: number | { w: number; h: number } = ASSET_MAX_SIDE,
  onProgress?: (fraction: number) => void,
): Promise<CompressedAsset> {
  if (isVideoFile(file)) return prepareVideo(file, onProgress);
  if (!isImageFile(file)) {
    throw new Error(`${file.name}: not a picture or a video`);
  }
  if (file.size > MAX_INPUT_BYTES) throw new Error(`${file.name}: bigger than 25 MB`);

  const bitmap = await decodeAnyImage(file);
  // A number limits the long side; { w, h } fits the picture inside that box.
  const scale = typeof maxSide === 'number'
    ? Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    : Math.min(1, maxSide.w / bitmap.width, maxSide.h / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // Smallest of lossy WebP (q ASSET_WEBP_QUALITY, transparency kept), the
  // Safari PNG/JPEG fallback, and the original when it is already smaller at
  // the same size (an already-tight WebP/JPG). A GIF becomes a still WebP.
  const sameSize = scale === 1;
  // Only a WebP/JPEG/PNG/AVIF original may be kept as is (other formats are always converted).
  const originalOk = sameSize && /^image\/(webp|jpeg|png|avif)$/.test(file.type);
  const blob = await encodeSmallest(canvas, 'asset', originalOk ? file : null);

  if (blob.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name}: still over 5 MB after compression`);
  return { blob, width, height, originalBytes: file.size, kind: 'image' };
}

/** Uploads one compressed image or video; returns what Cloudinary stored. */
export async function uploadAsset(
  c: CompressedAsset,
  label: string,
  onProgress?: (fraction: number) => void,
): Promise<Omit<HudAsset, 'id' | 'label'>> {
  const form = new FormData();
  const ext = c.kind === 'video'
    ? (c.ext || 'mp4')
    : c.blob.type === 'image/webp' ? 'webp' : (c.blob.type.split('/')[1] || 'png');
  form.append('file', c.blob, `${label.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 40) || 'asset'}.${ext}`);
  form.append('upload_preset', ASSET_UPLOAD_PRESET);
  form.append('folder', ASSET_FOLDER);
  const res = await axios.post(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${c.kind === 'video' ? 'video' : 'image'}/upload`, form, {
    onUploadProgress: onProgress ? (e) => { if (e.total) onProgress(e.loaded / e.total); } : undefined,
  });
  const d = res.data || {};
  if (typeof d.secure_url !== 'string') throw new Error('Upload failed');
  if (c.kind === 'video') {
    return {
      url: d.secure_url, w: d.width || c.width, h: d.height || c.height, bytes: d.bytes || c.blob.size,
      kind: 'video', duration: Number(d.duration) || c.duration || 0,
    };
  }
  if (d.width && d.width < c.width && d.height < c.height) {
    console.warn(`[assets] the "${ASSET_UPLOAD_PRESET}" upload preset shrank ${c.width}x${c.height} to ${d.width}x${d.height}`);
  }
  return {
    url: d.secure_url,
    w: d.width || c.width,
    h: d.height || c.height,
    bytes: d.bytes || c.blob.size,
    kind: 'image',
  };
}

export async function loadAssets(tournamentId: string): Promise<HudAsset[]> {
  const res = await api.get(`/tournaments/${tournamentId}/assets`);
  return Array.isArray(res.data?.assets) ? res.data.assets : [];
}

export async function saveAssets(tournamentId: string, assets: HudAsset[]): Promise<HudAsset[]> {
  const res = await api.put(`/tournaments/${tournamentId}/assets`, { assets });
  return Array.isArray(res.data?.assets) ? res.data.assets : assets;
}

export type AssetFit = 'contain' | 'cover' | 'native';

/** The OBS browser link: public/asset.html with the image address inside, no backend call. */
export function assetLink(asset: Pick<HudAsset, 'url'>, fit: AssetFit = 'contain', origin = window.location.origin): string {
  const params = new URLSearchParams({ u: asset.url });
  if (fit !== 'contain') params.set('fit', fit);
  return `${origin}/asset.html#${params.toString()}`;
}

/**
 * OBS browser link for a tournament background: the same asset.html page,
 * with the background's fit and its colour adjustments (h = hue °, s =
 * saturation %, l = lightness %; left out at the defaults), so the link looks
 * like the background behind the overlays.
 */
export function backgroundLink(
  bg: { url: string; fit?: string; hue?: number; sat?: number; light?: number },
  origin = window.location.origin,
): string {
  const params = new URLSearchParams({ u: bg.url });
  if (bg.fit !== 'contain') params.set('fit', 'cover');
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (num(bg.hue) && bg.hue !== 0) params.set('h', String(Math.round(bg.hue as number)));
  if (num(bg.sat) && bg.sat !== 100) params.set('s', String(Math.round(bg.sat as number)));
  if (num(bg.light) && bg.light !== 100) params.set('l', String(Math.round(bg.light as number)));
  return `${origin}/asset.html#${params.toString()}`;
}

/**
 * The tournament background made from an asset (the BG tick): same file,
 * its size and kind; the current background's fit and colour settings are
 * kept so ticking another asset only swaps the picture.
 */
export function backgroundFromAsset<B extends { fit?: 'cover' | 'contain'; hue?: number; sat?: number; light?: number }>(
  a: Pick<HudAsset, 'url' | 'kind' | 'w' | 'h'>, current?: B | null,
): { url: string; kind: 'image' | 'video'; w: number; h: number; fit: 'cover' | 'contain'; hue?: number; sat?: number; light?: number } {
  const out: { url: string; kind: 'image' | 'video'; w: number; h: number; fit: 'cover' | 'contain'; hue?: number; sat?: number; light?: number } = {
    url: a.url, kind: assetKind(a), w: a.w, h: a.h, fit: current?.fit === 'contain' ? 'contain' : 'cover',
  };
  if (current?.hue != null && current.hue !== 0) out.hue = current.hue;
  if (current?.sat != null && current.sat !== 100) out.sat = current.sat;
  if (current?.light != null && current.light !== 100) out.light = current.light;
  return out;
}

/** A small preview of the stored image (Cloudinary delivery transform; the original is untouched). */
export function assetThumb(url: string, size = 96): string {
  if (isVideoUrl(url)) return videoPosterUrl(url);
  return url.replace(/(\/image\/upload\/)/, `$1c_limit,w_${size},h_${size},f_auto,q_auto/`);
}

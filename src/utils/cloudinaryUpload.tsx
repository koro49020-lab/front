import axios from "axios";
import { compressForUpload, renameForBlob, type UploadKind } from "./imagePrep/compress";

const CLOUD_NAME = "dczgqqgdp";
const UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

/**
 * Unsigned upload presets. The *_hq presets keep the uploaded picture as-is;
 * uploadToCloudinary first shrinks it (lossy WebP, logo 512 / flag 256 /
 * photo 768 px — imagePrep/compress.ts). Overlays fetch a sized AVIF variant on
 * delivery (Themes/shared/cdnImage.ts). Override per deployment with
 * REACT_APP_LOGO_PRESET / REACT_APP_FLAG_PRESET / REACT_APP_PHOTO_PRESET.
 * Tournament logos use the logo preset.
 */
export const UPLOAD_PRESETS = {
  logo: process.env.REACT_APP_LOGO_PRESET || "logo_hq",
  flag: process.env.REACT_APP_FLAG_PRESET || "flag_hq",
  photo: process.env.REACT_APP_PHOTO_PRESET || "photo_hq",
} as const;

/** The presets every upload used before (lossy AVIF at 600×600). */
const LEGACY_PRESETS = {
  logo: "team_logo",
  flag: "team_flag",
  photo: "player_photo",
} as const;

type PresetKind = keyof typeof UPLOAD_PRESETS;

function kindOfPreset(preset: string): PresetKind | null {
  for (const k of Object.keys(UPLOAD_PRESETS) as PresetKind[]) {
    if (preset === UPLOAD_PRESETS[k] || preset === LEGACY_PRESETS[k]) return k;
  }
  return null;
}

/** Old preset names (team_logo / team_flag / player_photo) → the new ones. */
export function resolvePreset(preset: string): string {
  const k = kindOfPreset(preset);
  return k ? UPLOAD_PRESETS[k] : preset;
}

/** The legacy preset to retry with when `preset` doesn't exist on the account yet. */
export function legacyPresetFor(preset: string): string | null {
  const k = kindOfPreset(preset);
  if (!k || preset === LEGACY_PRESETS[k]) return null;
  return LEGACY_PRESETS[k];
}

/** Cloudinary's 400 for a preset the account doesn't have. */
export function isUnknownPresetError(err: unknown): boolean {
  const e = err as { response?: { status?: number; data?: { error?: { message?: string } } } };
  if (e?.response?.status !== 400) return false;
  const msg = String(e.response.data?.error?.message || "");
  return /upload preset/i.test(msg) && /(not found|unknown|invalid|does not exist|must be whitelisted)/i.test(msg);
}

/**
 * Posts one upload with the (resolved) preset; if Cloudinary says the preset
 * doesn't exist (new presets not created on the account yet), retries ONCE
 * with the legacy preset so uploads keep working.
 */
async function postWithPreset(build: (preset: string) => FormData, uploadPreset: string): Promise<string> {
  const preset = resolvePreset(uploadPreset);
  try {
    const res = await axios.post(UPLOAD_URL, build(preset));
    return res.data.secure_url;
  } catch (err) {
    const legacy = legacyPresetFor(preset);
    if (!legacy || !isUnknownPresetError(err)) throw err;
    console.warn(`[upload] preset "${preset}" missing on Cloudinary — using legacy "${legacy}"`);
    const res = await axios.post(UPLOAD_URL, build(legacy));
    return res.data.secure_url;
  }
}

export const uploadToCloudinary = async (
  file: Blob,
  folder: string,
  uploadPreset: string,
  filename?: string,
  /** Overrides the size/quality kind taken from the preset (e.g. 'group' = 1080 px on the photo preset). */
  kindOverride?: UploadKind
): Promise<string> => {

  // Store it small: resize + one lossy WebP pass (GIF / SVG pass through).
  const kind = kindOverride ?? kindOfPreset(resolvePreset(uploadPreset));
  if (kind) {
    const small = await compressForUpload(file, kind);
    if (small !== file) {
      filename = renameForBlob(filename, small);
      file = small;
    }
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Max file size is 5MB");
  }

  return postWithPreset((preset) => {
    const formData = new FormData();
    if (filename) formData.append("file", file, filename);
    else formData.append("file", file);
    formData.append("upload_preset", preset);
    formData.append("folder", folder);
    return formData;
  }, uploadPreset);
};

/** Lets Cloudinary fetch a remote picture itself (same preset rules). */
export const uploadRemoteToCloudinary = async (
  url: string,
  folder: string,
  uploadPreset: string
): Promise<string> =>
  postWithPreset((preset) => {
    const form = new FormData();
    form.append("file", url);
    form.append("upload_preset", preset);
    form.append("folder", folder);
    return form;
  }, uploadPreset);

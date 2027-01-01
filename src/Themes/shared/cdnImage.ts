// Sized Cloudinary variants for overlay images, optionally through the local
// relay's image disk cache.
//
// Uploads are stored small (lossy WebP: logo 512, flag 256, photo 768 px —
// utils/imagePrep/compress.ts). c_limit never upscales a smaller original.
// Overlays never draw a logo/photo bigger than its on-screen box, so each
// render site asks for a variant at that size as AVIF (2–15 KB each instead
// of the full original). On overlay routes (OBS Browser Sources) the variant
// goes through the desktop relay (`/img?u=`), which keeps a disk cache,
// prefetches a match's images and keeps serving them if the internet drops.
// When the relay can't serve one, the <img> onError falls back to the direct
// variant URL (directFromRelay) and then to the site's default picture.
//
// SHARED CONTRACT — desktop-app/relay mirrors these values exactly. Do not
// change them on one side only.

import { RELAY_ORIGIN, isOverlayRoute } from '../../login/api.tsx';

export const CDN_VARIANTS = {
  logo: 'f_avif,q_auto:good,c_limit,w_256',
  flag: 'f_avif,q_auto:good,c_limit,w_128',
  photo: 'f_avif,q_auto:good,c_limit,w_512',
  photoLarge: 'f_avif,q_auto:good,c_limit,w_768',
  torLogo: 'f_avif,q_auto:good,c_limit,w_512',
} as const;

export type CdnVariant = keyof typeof CDN_VARIANTS;

/** The backend's opt-in wire rewrite of Cloudinary URLs (stripped before adding a variant). */
export const WIRE_TRANSFORM = 'f_auto,q_auto,c_limit,w_1920,h_1080';

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;
const TRANSFORM_SEGMENT = /^(?:[a-z]{1,3}_[^/]+)$/;

function isTransformSegment(seg: string): boolean {
  if (/^v\d+$/.test(seg)) return false;
  return seg.includes(',') || TRANSFORM_SEGMENT.test(seg);
}

/**
 * `url` as the `kind` variant. Only Cloudinary upload URLs change; GIFs
 * (animated logos) and URLs that already carry their own transformation are
 * kept (minus the wire transform); everything else (local /def_*.png, data:,
 * blob:, other hosts) is returned untouched.
 */
export function cdnVariant<T extends string | null | undefined>(url: T, kind: CdnVariant): T | string {
  if (!url || typeof url !== 'string') return url;
  const m = CLOUDINARY_UPLOAD.exec(url.trim());
  if (!m) return url;
  const base = m[1];
  let rest = m[2];
  if (rest.startsWith(WIRE_TRANSFORM + '/')) rest = rest.slice(WIRE_TRANSFORM.length + 1);
  const first = rest.split('/')[0];
  if (isTransformSegment(first)) return base + rest;
  if (/\.gif$/i.test(rest.split(/[?#]/)[0])) return base + rest;
  return `${base}${CDN_VARIANTS[kind]}/${rest}`;
}

/** Relay origin for image fetches (honors `?relay=`). */
export function relayImageOrigin(): string {
  return RELAY_ORIGIN || 'http://127.0.0.1:8788';
}

const RELAY_IMG = '/img?u=';

// Set by enableRelayImages() (the desktop app, whose relay always runs).
let relayForced = false;

/** Whether this page's images go through the relay (overlay routes only). */
function viaRelay(): boolean {
  if (relayForced) return true;
  try {
    // typeof guard: test files that mock login/api.tsx without this export.
    return typeof isOverlayRoute === 'function' && isOverlayRoute();
  } catch {
    return false;
  }
}

/**
 * The image URL an overlay should render: the `kind` variant, wrapped in the
 * local relay's image cache on overlay routes (Cloudinary URLs only).
 */
export function cdnImg<T extends string | null | undefined>(url: T, kind: CdnVariant): T | string {
  const v = cdnVariant(url, kind);
  if (!v || typeof v !== 'string' || !CLOUDINARY_UPLOAD.test(v) || !viaRelay()) return v;
  return `${relayImageOrigin()}${RELAY_IMG}${encodeURIComponent(v)}`;
}

const CLOUDINARY_MEDIA = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/(?:image|video)\/upload\//;

/**
 * A stored Cloudinary picture or video (the tournament's overlay background),
 * as uploaded (no size variant), through the relay's disk cache on overlay
 * routes, so OBS refreshes / end-of-game remounts never download it again.
 */
export function relayMedia<T extends string | null | undefined>(url: T): T | string {
  if (!url || typeof url !== 'string' || !CLOUDINARY_MEDIA.test(url) || /(^|[,/])f_auto(?=[,/]|$)/.test(url) || !viaRelay()) return url;
  return `${relayImageOrigin()}${RELAY_IMG}${encodeURIComponent(url)}`;
}

// SHARED CONTRACT with desktop-app/relay/server.cjs (SITE_HOSTS / SITE_PATH_RE):
// the website's own static pictures the relay may cache.
const SITE_HOSTS = ['scoresync-v1.vercel.app', 'ramus-front12.vercel.app', 'scoresync-2131.vercel.app'];
const SITE_LOCAL_RE = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
const SITE_PATH_RE = /^\/(?:(?:theme\d*assets|schedulePic|maps?|mapPic)\/[A-Za-z0-9_./ %-]+|[A-Za-z0-9_-]+)\.(?:png|jpe?g|webp|avif|gif|svg)$/i;

/**
 * One of the website's own pictures (a theme's map picture: /theme4assets/…,
 * /schedulePic/…), through the relay's disk cache on overlay routes. Anything
 * else (other hosts, other paths, not an overlay page) is returned unchanged;
 * a relay failure falls back to the direct URL (installRelayImageFallback).
 */
export function siteImg<T extends string | null | undefined>(url: T): T | string {
  if (!url || typeof url !== 'string' || !viaRelay() || typeof window === 'undefined') return url;
  let abs: URL;
  try { abs = new URL(url, window.location.origin); } catch { return url; }
  const hostOk = (abs.protocol === 'https:' && SITE_HOSTS.includes(abs.host)) || (abs.protocol === 'http:' && SITE_LOCAL_RE.test(abs.host));
  if (!hostOk || abs.search || abs.hash || abs.pathname.includes('..') || !SITE_PATH_RE.test(abs.pathname)) return url;
  return `${relayImageOrigin()}${RELAY_IMG}${encodeURIComponent(abs.href)}`;
}

/** A relay-wrapped image URL → the direct URL inside it; null if `src` isn't one. */
export function directFromRelay(src: string | null | undefined): string | null {
  if (!src) return null;
  const at = src.indexOf(RELAY_IMG);
  if (at < 0) return null;
  const origin = src.slice(0, at);
  if (!/^https?:\/\/[^/]+$/.test(origin)) return null;
  const raw = src.slice(at + RELAY_IMG.length).split('&')[0];
  try {
    const direct = decodeURIComponent(raw);
    return direct || null;
  } catch {
    return null;
  }
}

/**
 * onError helper for plain <img>/<image>: relay → direct variant → `fallback`.
 * Use as `onError={cdnFallback('/def_char.avif')}`.
 */
export function cdnFallback(fallback?: string) {
  return (e: { currentTarget: Element }) => {
    const el = e.currentTarget as HTMLImageElement | SVGImageElement;
    const cur = el instanceof HTMLImageElement ? el.getAttribute('src') : (el.getAttribute('href') || el.getAttribute('xlink:href'));
    const direct = directFromRelay(cur);
    const next = direct || (fallback && cur !== fallback ? fallback : null);
    if (!next) return;
    if (el instanceof HTMLImageElement) el.src = next;
    else el.setAttribute('href', next);
  };
}

/**
 * Page-wide safety net: any <img>/<image> whose relay-wrapped URL fails (older
 * desktop relay without /img, relay restarting) is switched to the direct CDN
 * variant. Most overlay sites render `src={playerPhoto(x) || characterForPlayer(x)}`
 * with no onError, so this keeps them working without one per site. Load
 * errors don't bubble, hence the capture-phase window listener; it runs before
 * React's root listener and stops the event, so a site's own onError (which
 * usually swaps to a default picture) only runs if the direct URL fails too.
 */
export function installRelayImageFallback(target: Window = window): () => void {
  const onError = (ev: Event) => {
    const el = ev.target as Element | null;
    if (!el || typeof (el as Element).getAttribute !== 'function') return;
    const tag = el.tagName?.toLowerCase();
    if (tag === 'img') {
      const direct = directFromRelay(el.getAttribute('src'));
      if (direct) { ev.stopImmediatePropagation(); (el as HTMLImageElement).src = direct; }
    } else if (tag === 'image') {
      const direct = directFromRelay(el.getAttribute('href') || el.getAttribute('xlink:href'));
      if (direct) { ev.stopImmediatePropagation(); el.setAttribute('href', direct); }
    }
  };
  target.addEventListener('error', onError, true);
  return () => target.removeEventListener('error', onError, true);
}

let installed = false;
if (typeof window !== 'undefined' && !installed && viaRelay()) {
  installed = true;
  installRelayImageFallback();
}

/**
 * Send this page's CDN images through the local relay's disk cache even off
 * the overlay routes, with the same fall-back-to-the-CDN listener. For the
 * desktop app (designed tools drawn with the website's renderer), where the
 * relay is always running.
 */
export function enableRelayImages(): void {
  relayForced = true;
  if (typeof window !== 'undefined' && !installed) {
    installed = true;
    installRelayImageFallback();
  }
}

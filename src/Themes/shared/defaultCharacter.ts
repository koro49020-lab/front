// A player with no photo of their own shows one of several default
// characters instead of the same one for everybody.
//
// Put the pictures in front/public under the names in CHARACTER_FILES. Only
// pictures that really load are used, so a name with no file behind it is
// skipped and never shows as a broken image. The pick is stable for each
// player (worked out from their UID, else their name), so a player keeps the
// same character on every card and overlay, and different players get
// different ones.
//
// PublicThemeRenderer runs the overlay data through withDefaultCharacters()
// before any theme sees it: nothing changes on the wire or in the database.

import { useSyncExternalStore } from 'react';

/** The built-in character, used until (or unless) the others load. */
export const BASE_CHARACTER = '/def_char.avif';

/** The extra characters, in front/public. Add or rename here. */
export const CHARACTER_FILES = [
  '/def_char_1.avif',
  '/def_char_2.avif',
  '/def_char_3.avif',
  '/def_char_4.avif',
  '/def_char_5.avif',
];

let pool: string[] = [BASE_CHARACTER];
let version = 0;
let probed = false;
const subscribers = new Set<() => void>();

/** Checks once which characters exist; the pool grows as each one loads. */
function probe(): void {
  if (probed || typeof Image === 'undefined') return;
  probed = true;
  const found = new Set<string>();
  for (const src of CHARACTER_FILES) {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth) return;
      found.add(src);
      // Keep the list order, whatever order the pictures load in.
      pool = [BASE_CHARACTER, ...CHARACTER_FILES.filter((s) => found.has(s))];
      version++;
      subscribers.forEach((fn) => fn());
    };
    img.src = src;
  }
}

/** No photo of the player's own: empty, or any built-in character. */
export function isDefaultPhoto(url: unknown): boolean {
  if (typeof url !== 'string') return true;
  const u = url.trim();
  return !u || u.includes('def_char');
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The default character for this player key (UID or name). */
export function characterFor(key: string | number | null | undefined): string {
  probe();
  if (pool.length === 1 || key == null || key === '') return pool[0];
  return pool[hash(String(key)) % pool.length];
}

export const playerKey = (p: any): string =>
  String(p?.uId ?? p?.playerId ?? p?.playerUId ?? p?.playerName ?? p?.name ?? '');

/** The default character for a player object (UID, else name). */
export function characterForPlayer(p: any): string {
  return characterFor(playerKey(p));
}

/**
 * onError for a player photo: falls back to that player's character once,
 * then to the base character, and stops there (no error loop).
 */
export function characterOnError(p: any) {
  return (e: { currentTarget?: any; target?: any }) => {
    const img = (e.currentTarget || e.target) as HTMLImageElement | SVGImageElement | null;
    if (!img) return;
    const step = Number(img.getAttribute('data-char-fallback') || '0');
    if (step >= 2) return;
    const next = step === 0 ? characterForPlayer(p) : BASE_CHARACTER;
    img.setAttribute('data-char-fallback', String(step + 1));
    if (img instanceof HTMLImageElement) img.src = next;
    else img.setAttribute('href', next);
  };
}

function fixPlayers(players: any[]): any[] {
  let out: any[] | null = null;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p || typeof p !== 'object' || !('picUrl' in p || 'playerName' in p) || !isDefaultPhoto(p.picUrl)) continue;
    const key = playerKey(p);
    if (!key) continue;
    const pic = characterFor(key);
    if (p.picUrl === pic) continue;
    if (!out) out = players.slice();
    out[i] = { ...p, picUrl: pic };
  }
  return out ?? players;
}

/**
 * The same data with every player that has no photo given their default
 * character. Handles { teams: [{ players }] } and a bare players list;
 * unchanged parts keep their identity.
 */
export function withDefaultCharacters<T>(data: T): T {
  if (!data || typeof data !== 'object') return data;
  const d = data as any;
  let next: any = d;
  if (Array.isArray(d.teams)) {
    let teams: any[] | null = null;
    d.teams.forEach((t: any, i: number) => {
      if (!t || !Array.isArray(t.players)) return;
      const players = fixPlayers(t.players);
      if (players === t.players) return;
      if (!teams) teams = d.teams.slice();
      teams[i] = { ...t, players };
    });
    if (teams) next = { ...next, teams };
  }
  if (Array.isArray(d.players)) {
    const players = fixPlayers(d.players);
    if (players !== d.players) next = { ...next, players };
  }
  return next as T;
}

function subscribe(fn: () => void) {
  probe();
  subscribers.add(fn);
  return () => { subscribers.delete(fn); };
}

/** Changes when more characters have loaded, to re-run withDefaultCharacters. */
export function useDefaultCharactersVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

/** Test hook: forget what was loaded. */
export function __resetDefaultCharacters(list: string[] = [BASE_CHARACTER]): void {
  pool = list;
  version++;
  probed = true;
}

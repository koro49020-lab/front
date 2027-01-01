// Simple / Pro switch for the Designer (contract, frozen W0 — owner JARVIS).
//
//   useUiMode()       → { mode, setMode, isPro, isSimple }   remembered per browser
//   <ProOnly>         → renders its children only in Pro (else `fallback`)
//   useNewShell()     → the `ss.designer.newShell` flag: the 3-step shell, on unless turned off
//
// One module-level store, so every consumer (and every open panel) flips together;
// another tab changing the setting is picked up through the `storage` event.

import React, { useSyncExternalStore } from 'react';

export type UiMode = 'simple' | 'pro';

export const UI_MODE_KEY = 'ss.designer.uiMode';
export const NEW_SHELL_KEY = 'ss.designer.newShell';
/** W0: Pro, so nothing changes for anyone. W2 decides the default for new users. */
export const DEFAULT_UI_MODE: UiMode = 'pro';

const listeners = new Set<() => void>();
let current: UiMode | null = null;
let newShell: boolean | null = null;

function safeGet(key: string): string | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key); } catch { return null; }
}
function safeSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private window: just not remembered */ }
}

/**
 * The stored mode. With no stored choice: Simple when the new shell is on (new users
 * start simple there), else DEFAULT_UI_MODE (Pro), so the classic editor never changes.
 */
export function readUiMode(): UiMode {
  const v = safeGet(UI_MODE_KEY);
  if (v === 'simple' || v === 'pro') return v;
  return readNewShellFlag() ? 'simple' : DEFAULT_UI_MODE;
}

/**
 * The 3-step shell (Design → Link data → Animate) is the default since 2027-01-01.
 * `ss.designer.newShell` = '0' / 'false' / 'off' (▾ ▸ Use the classic layout) keeps the classic one.
 * Under jest nothing stored still means classic, so the classic-layout suites keep testing it;
 * the new-shell suites set the key to '1'.
 */
export const NEW_SHELL_DEFAULT = process.env.NODE_ENV !== 'test';

export function readNewShellFlag(): boolean {
  const v = (safeGet(NEW_SHELL_KEY) || '').toLowerCase();
  if (v === '1' || v === 'true' || v === 'on') return true;
  if (v === '0' || v === 'false' || v === 'off') return false;
  return NEW_SHELL_DEFAULT;
}

function emit() { listeners.forEach((l) => l()); }

export function setUiMode(mode: UiMode): void {
  if (mode !== 'simple' && mode !== 'pro') return;
  safeSet(UI_MODE_KEY, mode);
  if (current === mode) return;
  current = mode;
  emit();
}

export function setNewShellFlag(on: boolean): void {
  safeSet(NEW_SHELL_KEY, on ? '1' : '0');
  if (newShell === on) return;
  newShell = on;
  current = readUiMode(); // the default mode depends on the flag when nothing is stored
  emit();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (listeners.size === 1 && typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}
function onStorage(e: StorageEvent) {
  if (e.key !== null && e.key !== UI_MODE_KEY && e.key !== NEW_SHELL_KEY) return;
  current = readUiMode();
  newShell = readNewShellFlag();
  emit();
}

function getMode(): UiMode {
  if (current === null) current = readUiMode();
  return current;
}
function getNewShell(): boolean {
  if (newShell === null) newShell = readNewShellFlag();
  return newShell;
}

export interface UiModeApi {
  mode: UiMode;
  setMode(mode: UiMode): void;
  isPro: boolean;
  isSimple: boolean;
}

export function useUiMode(): UiModeApi {
  const mode = useSyncExternalStore(subscribe, getMode, getMode);
  return { mode, setMode: setUiMode, isPro: mode === 'pro', isSimple: mode === 'simple' };
}

export function useNewShell(): boolean {
  return useSyncExternalStore(subscribe, getNewShell, getNewShell);
}

/** Children only in Pro mode; `fallback` (default nothing) in Simple. */
export function ProOnly({ children, fallback = null }: { children?: React.ReactNode; fallback?: React.ReactNode }): React.ReactElement {
  const { isPro } = useUiMode();
  return React.createElement(React.Fragment, null, isPro ? children : fallback);
}

/** Tests only: forget the cached values so the next read goes to localStorage again. */
export function __resetUiModeForTests(): void {
  current = null;
  newShell = null;
}

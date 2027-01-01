// The game itself, for the Info link, from the local relay (desktop-app
// relay/server.cjs `showState`, posted by src-tauri/src/show_state.rs):
//   showState.inGame      a match is being played → the Info link is black
//                         (no theme, no data) when blackInfo is on
//   showState.resultStartAt  the post-game result started → the Info rotation
//                         restarts from its first item (overlayInfo.ts)
//   infoCtl               the result controller's pick (InfoControlStrip.tsx)
// On the cloud socket the event never comes: nothing changes for that page.

import { useSyncExternalStore } from 'react';
import SocketManager from './socketManager.tsx';

export interface ShowState { inGame: boolean; epoch: number; resultStartAt: number; blackInfo: boolean; rev: number }
/** The controller's pick: the rotation runs from `anchor` (Unix ms), or stands on `slot` while paused. */
export interface InfoCtl { anchor: number; paused: boolean; slot: number; setAt: number; rev: number }
export interface ShowStateMsg { showState: ShowState | null; infoCtl: InfoCtl | null }

let msg: ShowStateMsg = { showState: null, infoCtl: null };
let listening = false;
const subscribers = new Set<() => void>();

function onShowState(raw: unknown) {
  const m = raw as Partial<ShowStateMsg> | null;
  if (!m || typeof m !== 'object') return;
  msg = { showState: m.showState ?? null, infoCtl: m.infoCtl ?? null };
  subscribers.forEach((fn) => fn());
}

function listen() {
  if (listening) return;
  listening = true;
  SocketManager.getInstance().connect().on('showState', onShowState);
}

export function subscribeShowState(cb: () => void): () => void {
  listen();
  subscribers.add(cb);
  return () => { subscribers.delete(cb); };
}

export const getShowState = (): ShowStateMsg => msg;

export function useShowState(): ShowStateMsg {
  return useSyncExternalStore(subscribeShowState, getShowState, getShowState);
}

/**
 * Auto-result link only (overlayInfo.ts): how far its rotation got since the
 * current result started. The desktop Show Flow switches to the next match
 * once `done` (relay server.cjs infoLoop). The cloud socket ignores it.
 */
export function sendInfoLoop(loop: { resultStartAt: number; total: number; intervalSec: number; done: boolean }): void {
  SocketManager.getInstance().connect().emit('infoLoop', loop);
}

/** Sends the controller's pick to the relay, which pushes it to every Info source (null = clear). */
export function sendInfoCtl(ctl: { anchor: number; paused: boolean; slot: number } | null): void {
  SocketManager.getInstance().connect().emit('setInfoCtl', ctl);
}

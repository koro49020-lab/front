// React adapter over the overlay engine. Owns nothing protocol-related: it
// creates one engine per mount (per tournament/round identity survives option
// changes via engine.update), mirrors its published state into React, and
// tears it down on unmount.

import { useEffect, useRef, useState } from 'react';
import { createOverlayEngine, type EngineDeps } from './engine.ts';
import type {
  EngineEvent,
  EngineEventType,
  EngineOptions,
  EngineState,
  OverlayEngine,
} from './engineTypes.ts';
import type { EngineTransport } from './transport.ts';
import { isUnseen, subscribeUnseen } from '../dashboard/visibilityGate.ts';

export interface UseOverlayEngineResult {
  state: EngineState | null;
  engine: OverlayEngine | null;
}

/**
 * `makeTransport` is called once per engine instance. Options may change
 * freely between renders — they are applied with engine.update(), never by
 * recreating the engine (so the socket room, caches and live state carry over).
 * Pass `enabled: false` to hold off (e.g. until route params resolve).
 */
export function useOverlayEngine(
  options: EngineOptions | null,
  makeTransport: () => EngineTransport,
  deps: Omit<EngineDeps, 'transport'> = {},
  { dataOnly = false, holdWhileUnseen = false }: { dataOnly?: boolean; holdWhileUnseen?: boolean } = {}
): UseOverlayEngineResult {
  const [engine, setEngine] = useState<OverlayEngine | null>(null);
  const [state, setState] = useState<EngineState | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const makeTransportRef = useRef(makeTransport);
  makeTransportRef.current = makeTransport;
  const holdRef = useRef(holdWhileUnseen);
  holdRef.current = holdWhileUnseen;

  const enabled = !!(options && options.tournamentId && options.roundId);

  useEffect(() => {
    if (!enabled) return;
    const e = createOverlayEngine(optionsRef.current as EngineOptions, {
      ...deps,
      transport: makeTransportRef.current(),
    });
    // dataOnly: a publish that moved only status bookkeeping (lastUpdateAt,
    // phase, staleness…) keeps the previous state object, so a consumer that
    // reads data + loading/error only doesn't re-render its whole tree for it.
    const push = dataOnly ? (next: EngineState) => setState((prev) => (prev && sameData(prev, next) ? prev : next)) : setState;
    // holdWhileUnseen: while OBS (or the document) hides the page, the engine
    // keeps running but React is not re-rendered on every publish; the latest
    // state is rendered once when the page is seen again. Hidden Browser
    // Sources were re-rendering their whole view on every live update.
    let held: EngineState | null = null;
    const unsub = e.subscribe((next) => {
      if (holdRef.current && isUnseen()) {
        held = next;
        return;
      }
      held = null;
      push(next);
    });
    const unsubSeen = subscribeUnseen((unseen) => {
      if (unseen || !held) return;
      const latest = held;
      held = null;
      push(latest);
    });
    setEngine(e);
    return () => {
      unsubSeen();
      unsub();
      e.destroy();
      setEngine(null);
    };
    // One engine per mount (and per enabled flip). Option changes go through update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const o = options;
  useEffect(() => {
    if (!engine || !o) return;
    engine.update({
      tournamentId: o.tournamentId,
      roundId: o.roundId,
      matchId: o.matchId ?? null,
      followSelected: o.followSelected,
      view: o.view ?? null,
      tiers: o.tiers ?? null,
      tag: o.tag,
      verbose: o.verbose,
      debug: o.debug,
    });
  }, [engine, o?.tournamentId, o?.roundId, o?.matchId, o?.followSelected, o?.view, (o?.tiers || []).join(), o?.tag, o?.verbose, o?.debug]); // eslint-disable-line react-hooks/exhaustive-deps

  return { state, engine };
}

const DATA_KEYS = ['tournament', 'round', 'match', 'matches', 'matchData', 'deadTeamList', 'overallData', 'matchDatas'] as const;
function sameData(a: EngineState, b: EngineState): boolean {
  for (const k of DATA_KEYS) if ((a as any)[k] !== (b as any)[k]) return false;
  return a.status.loading === b.status.loading && a.status.error === b.status.error;
}

/** Subscribe to one engine event type (or '*') for the life of the component. */
export function useEngineEvent(
  engine: OverlayEngine | null,
  type: EngineEventType | '*',
  listener: (event: EngineEvent) => void
): void {
  const ref = useRef(listener);
  ref.current = listener;
  useEffect(() => {
    if (!engine) return;
    return engine.on(type, (ev) => ref.current(ev));
  }, [engine, type]);
}

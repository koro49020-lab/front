// HAWK (Designer Simplify) — "published output unchanged" gate.
//
// The Simplify program is UI-only: the layout schema, the renderer and the
// bindings must not change, so a published overlay (/o/<id> → OverlayRuntime →
// LayoutRenderer) must draw exactly the same DOM before and after. This renders
// three representative built-in templates the way OverlayRuntime does (runtime
// mode, live event source) against one fixed simulated match, and stores the DOM
// as jest snapshots taken on the W0 (pre-split) code.
//
//   lower-third     static layout + simple text bindings + theme refs
//   live-standings  repeater of teams, nested repeater (alive pips), logos, firing / zone parts
//   rb-live-stats   a rebuilt theme graphic with timeline clips (animated)
//
// If a snapshot changes, the published output changed: that is a hard-rule break,
// not something to update with `-u` without the user's sign-off.

import React from 'react';
import { act, render } from '@testing-library/react';
import { TEMPLATES } from '../../templates/index.ts';
import { LayoutRenderer, type EventSource } from '../../renderer/LayoutRenderer.tsx';
import { createEmptyLayout, validateLayout } from '../../schema/layoutSchema.js';
import { createOverlayEngine } from '../../../overlayClient/engine.ts';
import { createSimulation, SIM_ROUND_ID, SIM_TOURNAMENT_ID } from '../../editor/simulation.ts';

jest.setTimeout(60000);

/** One fixed simulated match: the seeded simulation plus three kills, then frozen. */
let state: any = null;
beforeAll(async () => {
  const sim = createSimulation();
  const engine = createOverlayEngine({ tournamentId: SIM_TOURNAMENT_ID, roundId: SIM_ROUND_ID, matchId: null, followSelected: true, view: null }, { transport: sim.transport });
  await new Promise<void>((resolve) => {
    const un = engine.subscribe((s: any) => { if (s.matchData?.teams?.length && s.overallData && !s.status.loading) { un(); resolve(); } });
  });
  sim.controls.kill(0);
  sim.controls.kill(0);
  sim.controls.kill(1);
  await new Promise((r) => setTimeout(r, 30));
  // Frozen copy: nothing that reads the clock or the socket can change it later.
  state = JSON.parse(JSON.stringify(engine.getState()));
  engine.destroy();
});

/** A live event source that never fires (what a quiet moment on air looks like). */
const quietEvents: EventSource = { on: () => () => {} };

const SAMPLES = ['lower-third', 'live-standings', 'rb-live-stats'];

describe.each(SAMPLES)('published output: %s', (id) => {
  test('renders the same DOM as on W0', () => {
    const tpl = TEMPLATES.find((t) => t.id === id);
    expect(tpl).toBeDefined();
    // Original ids, so the snapshot names elements the way the template does.
    const layout = { ...createEmptyLayout(), elements: tpl!.elements } as any;
    expect(validateLayout(layout).errors).toEqual([]);
    // Timeline clips sample the clock (useTimeline: performance.now + rAF). Frozen, every
    // run draws the same frame, so the snapshot compares layout, not timing.
    jest.spyOn(performance, 'now').mockReturnValue(10_000);
    let view: ReturnType<typeof render> | null = null;
    act(() => { view = render(<LayoutRenderer layout={layout} state={state} events={quietEvents} fit={1} />); });
    expect(view!.container.innerHTML.length).toBeGreaterThan(200);
    expect(view!.container).toMatchSnapshot();
    view!.unmount();
  });
});

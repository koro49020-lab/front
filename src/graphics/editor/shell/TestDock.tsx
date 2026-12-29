// Test dock (owner MARK).
//
//   SimControls  the classic status-bar simulation controls (moved as-is from DesignerEditor, W0).
//   TestDock     the new shell's one Test bar (W1): Sample | Live, teams, situation, Fire
//                (Kill · Knock · Eliminate · Recall + More ▾ with every control), On air, Reset,
//                ⚡ chips for the selected layer's rules, the "What just happened" log (click =
//                select that layer), ⚙ Autoplay / Popups, and a slot for the live source picker.
//                It reads DesignerContext + the MotionStore, never shell props, so an engine tick
//                re-renders it only when the phase text changes.

import React, { useEffect, useRef, useState } from 'react';
import type { LayoutElement } from '../../schema/layoutTypes.ts';
import {
  SIM_FIRE_GROUPS, SIM_MILESTONES, SIM_QUICK_FIRE, SIM_SCENARIOS, SIM_TEAM_COUNTS, type SimFireItem, type Simulation, type SimMilestone, type SimulationControls,
} from '../simulation.ts';
import { TRIGGERS, clipToRule, triggerLabel } from '../animationLibrary.ts';
import { clipsOf } from '../timelineOps.ts';
import { cx } from '../ui.tsx';
import { useMotionStore, useMotionValue } from '../motion/motionStore.ts';
import { readSimPref, writeSimPref, type SimLogEntry } from '../motion/simPrefs.ts';
import { elementById, shallowEqual, useDesigner, useDesignerActions, type DesignerSnapshot } from './DesignerContext.tsx';
import { useUiMode } from './uiMode.ts';

// ── simulation bar ──────────────────────────────────────────────────────────

export { SIM_LOG_MAX, readSimPref, writeSimPref, type SimLogEntry } from '../motion/simPrefs.ts';

export function SimControls({ sim, onAir, setOnAir, log, clearLog }: {
  sim: Simulation;
  onAir: boolean;
  setOnAir(v: boolean): void;
  log: SimLogEntry[];
  clearLog(): void;
}) {
  const c = sim.controls;
  const [scenario, setScenario] = useState('');
  const [teams, setTeams] = useState(() => c.teamCount());
  const [logOpen, setLogOpen] = useState(false);
  const b = (label: string, fn: () => void, title?: string) => (
    <button type="button" title={title} onClick={fn} className="shrink-0 whitespace-nowrap rounded border border-violet-400/30 px-1.5 py-[1px] text-[10px] text-violet-200 hover:bg-violet-500/20">{label}</button>
  );
  const latest = log[0];
  return (
    <div className="flex min-w-0 items-center gap-1">
      <select
        aria-label="Teams shown"
        title="How many teams the sample match has. A list you design once repeats for every one of them."
        className="rounded border border-violet-400/30 bg-transparent px-1 py-[1px] text-[10px] text-violet-200 outline-none"
        value={teams}
        onChange={(e) => { const n = Number(e.target.value); setTeams(n); c.setTeamCount(n); writeSimPref('teams', n); clearLog(); }}
      >
        {SIM_TEAM_COUNTS.map((n) => <option key={n} value={n} className="bg-neutral-900">{n === 1 ? '1 team' : `${n} teams`}</option>)}
      </select>
      <label className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-violet-400/30 px-1.5 py-[1px] text-[10px] text-violet-200" title="On: layers that wait for an event (ELIMINATED bar, recall sweep, alerts) stay hidden until it happens, exactly as OBS shows them. Off: they stay visible so you can select and edit them.">
        <input type="checkbox" className="h-3 w-3 accent-violet-400" checked={onAir} onChange={(e) => setOnAir(e.target.checked)} />
        On air
      </label>
      <select
        aria-label="Sample situation"
        title="Jump the sample match to a typical moment, to see the design on it"
        className="rounded border border-violet-400/30 bg-transparent px-1 py-[1px] text-[10px] text-violet-200 outline-none"
        value={scenario}
        onChange={(e) => { const s = SIM_SCENARIOS.find((x) => x.id === e.target.value); setScenario(e.target.value); if (s) s.run(c); }}
      >
        <option value="" className="bg-neutral-900">Sample situation…</option>
        {SIM_SCENARIOS.map((s) => <option key={s.id} value={s.id} title={s.hint} className="bg-neutral-900">{s.label}</option>)}
      </select>
      {b('+Kill', () => c.kill())}
      {b('+Elim', () => c.eliminate())}
      {b('+Knock', () => c.knock(), 'Knock one player down')}
      {b('Revive', () => c.revive(), 'Pick a knocked player back up')}
      {b('Recall', () => c.recall(), 'A dead player comes back (recalls only happen on Rondo; the sample match is on Rondo)')}
      <select
        aria-label="Milestone"
        title="Fire a milestone the theme Dom cards show (first blood, domination…)"
        className="rounded border border-violet-400/30 bg-transparent px-1 py-[1px] text-[10px] text-violet-200 outline-none"
        value=""
        onChange={(e) => { if (e.target.value) c.milestone(e.target.value as SimMilestone); }}
      >
        <option value="" className="bg-neutral-900">Milestone…</option>
        {SIM_MILESTONES.map((m) => <option key={m.id} value={m.id} className="bg-neutral-900">{m.label}</option>)}
      </select>
      {b('Firing', () => c.setFiring(true), 'One more team starts firing (stays on until Stop firing)')}
      {b('Stop firing', () => c.setFiring(false), 'Every team stops firing')}
      {b('Zone out', () => c.setOutsideZone(true), 'One team goes outside the safe zone')}
      {b('Zone in', () => c.setOutsideZone(false), 'Everyone back inside the zone')}
      {b('HP 30%', () => c.setHealth(30))}
      {b('HP 100%', () => c.setHealth(100))}
      {b('Shuffle', () => c.rankShuffle(), 'Change points / rank order')}
      {b('Match start', () => c.matchStart())}
      {b('Match end', () => c.matchEnd())}
      {b('Reset', () => { c.reset(); clearLog(); })}
      <div className="relative ml-1 shrink-0">
        <button
          type="button"
          data-testid="sim-log-button"
          onClick={() => setLogOpen((o) => !o)}
          title="What just happened: every animation a sample event played, and the row it played on"
          className={cx('block max-w-[240px] truncate whitespace-nowrap rounded border px-1.5 py-[1px] text-left text-[10px]', latest ? 'border-emerald-400/40 text-emerald-200' : 'border-white/10 text-slate-500')}
        >
          {latest ? `▶ ${latest.elementName}${latest.row ? ` · ${latest.row}` : ''}` : 'Nothing played yet'}
        </button>
        {logOpen && (
          <div data-testid="sim-log" className="absolute bottom-7 right-0 z-50 w-[420px] rounded-md border border-white/10 bg-neutral-900 p-2 text-[11px] text-slate-300 shadow-2xl">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-slate-100">What just happened</span>
              <button type="button" className="text-[10px] text-slate-500 hover:text-slate-300" onClick={clearLog}>Clear</button>
            </div>
            {log.length === 0 ? (
              <p className="text-slate-500">Press +Kill, +Elim, Recall… — each animation that plays is listed here with the row it played on, so you can check a bar built once works for every team.</p>
            ) : (
              <ul className="max-h-60 space-y-0.5 overflow-auto">
                {log.map((e) => (
                  <li key={e.key} className="flex gap-2">
                    <span className="shrink-0 text-emerald-300">▶</span>
                    <span className="min-w-0">
                      <span className="text-slate-100">{e.elementName}</span>
                      {e.row && <span className="text-violet-200"> · {e.row}</span>}
                      <span className="block truncate text-slate-500">{e.clipName}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── the new shell's Test bar ────────────────────────────────────────────────

const EMPTY_IDS: string[] = [];
const testIdsCache = new WeakMap<LayoutElement, string[]>();

/** Trigger ids of a layer's rules that the sample match can make happen (cached per layer object). */
export function testableTriggersOf(el: LayoutElement | null): string[] {
  if (!el) return EMPTY_IDS;
  let ids = testIdsCache.get(el);
  if (!ids) {
    const seen = new Set<string>();
    for (const c of clipsOf(el)) { const t = clipToRule(c).trigger; if (t?.test) seen.add(t.id); }
    ids = seen.size ? Array.from(seen) : EMPTY_IDS;
    testIdsCache.set(el, ids);
  }
  return ids;
}

const selectLayerTests = (s: DesignerSnapshot): string[] =>
  (s.selection.length === 1 ? testableTriggersOf(elementById(s.doc, s.selection[0])) : EMPTY_IDS);

const chipCls = 'shrink-0 whitespace-nowrap rounded border border-violet-400/30 px-1.5 py-[1px] text-[10px] text-violet-200 hover:bg-violet-500/20';
const selCls = 'rounded border border-violet-400/30 bg-transparent px-1 py-[1px] text-[10px] text-violet-200 outline-none';

/** A small popover that closes on Escape or a click outside. */
function Popover({ open, onClose, className, children, testId }: { open: boolean; onClose(): void; className?: string; children?: React.ReactNode; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    // Next tick, so the click that opened it does not close it.
    const t = setTimeout(() => { window.addEventListener('mousedown', down); window.addEventListener('keydown', key); }, 0);
    return () => { clearTimeout(t); window.removeEventListener('mousedown', down); window.removeEventListener('keydown', key); };
  }, [open, onClose]);
  if (!open) return null;
  return <div ref={ref} data-testid={testId} className={cx('absolute bottom-7 z-50 rounded-md border border-white/10 bg-neutral-900 p-2 text-[11px] text-slate-300 shadow-2xl', className)}>{children}</div>;
}

export interface TestDockProps {
  /** The live source picker (ULTRON's LiveSourcePicker), shown while on Live data. */
  liveSource?: React.ReactNode;
  /** Show the Sample | Live switch and the engine phase (default true; off when the host bar has them). */
  showMode?: boolean;
  /** Show ⚙ Autoplay / Popups (default true; they act on the MotionStore the canvas reads). */
  showSettings?: boolean;
}

export const TestDock = React.memo(function TestDock({ liveSource, showMode = true, showSettings = true }: TestDockProps) {
  const actions = useDesignerActions();
  const motion = useMotionStore();
  const mode = useDesigner((s) => s.mode);
  const sim = useDesigner((s) => s.sim);
  const phase = useDesigner((s) => s.phase);
  const liveReady = useDesigner((s) => s.liveReady);
  const layerTests = useDesigner(selectLayerTests, shallowEqual);
  const onAir = useMotionValue(motion.onAir);
  const log = useMotionValue(motion.log);
  const playTimelines = useMotionValue(motion.playTimelines);
  const previewEvents = useMotionValue(motion.previewEvents);
  const { mode: uiMode } = useUiMode();
  const [more, setMore] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const closeMore = React.useCallback(() => setMore(false), []);
  const closeLog = React.useCallback(() => setLogOpen(false), []);
  const closeSettings = React.useCallback(() => setSettings(false), []);
  const latest = log[0];

  return (
    <div className="flex h-9 min-w-0 items-center gap-2 overflow-x-auto border-t border-white/10 bg-neutral-900 px-3 text-[11px] text-slate-400 [&>*]:shrink-0" data-testid="test-dock">
      {showMode && (
        <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Test with" data-testid="test-dock-mode">
          {(['sim', 'live'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => actions.setMode(m)}
              className={cx('px-2.5 py-0.5 text-[11px] font-semibold', mode === m ? (m === 'live' ? 'bg-red-500/80 text-white' : 'bg-violet-500/70 text-white') : 'text-slate-400 hover:bg-white/5')}>
              {m === 'live' ? 'Live' : 'Sample'}
            </button>
          ))}
        </div>
      )}

      {mode === 'live' && <div className="min-w-0" data-testid="test-dock-live">{liveSource ?? <span className="text-slate-500">{liveReady ? 'Live data' : 'Pick a tournament and round to test with live data'}</span>}</div>}

      {mode === 'sim' && sim && <SampleControls c={sim} layerTests={layerTests} uiMode={uiMode} onAir={onAir} setOnAir={(v) => motion.onAir.set(v)} clearLog={motion.log.clear} more={more} setMore={setMore} closeMore={closeMore} />}

      {showMode && <span data-testid="engine-phase">{phase ? phase.replace(/_/g, ' ').toLowerCase() : mode === 'live' && !liveReady ? 'no round selected' : 'idle'}</span>}

      {mode === 'sim' && (
        <div className="relative ml-auto">
          <button type="button" data-testid="sim-log-button" onClick={() => setLogOpen((o) => !o)}
            title="What just happened: every animation a sample event played, and the row it played on"
            className={cx('block max-w-[240px] truncate whitespace-nowrap rounded border px-1.5 py-[1px] text-left text-[10px]', latest ? 'border-emerald-400/40 text-emerald-200' : 'border-white/10 text-slate-500')}>
            {latest ? `▶ ${latest.elementName}${latest.row ? ` · ${latest.row}` : ''}` : 'Nothing played yet'}
          </button>
          <Popover open={logOpen} onClose={closeLog} className="right-0 w-[420px]" testId="sim-log">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-slate-100">What just happened</span>
              <button type="button" className="text-[10px] text-slate-500 hover:text-slate-300" onClick={motion.log.clear}>Clear</button>
            </div>
            {log.length === 0 ? (
              <p className="text-slate-500">Press Kill, Eliminate, Recall… — each animation that plays is listed here with the row it played on. Click a line to select that layer.</p>
            ) : (
              <ul className="max-h-60 space-y-0.5 overflow-auto">
                {log.map((e: SimLogEntry) => (
                  <li key={e.key}>
                    <button type="button" className="flex w-full gap-2 rounded px-1 text-left hover:bg-white/5" data-log-element={e.elementId} title="Select this layer" onClick={() => actions.select([e.elementId])}>
                      <span className="shrink-0 text-emerald-300">▶</span>
                      <span className="min-w-0">
                        <span className="text-slate-100">{e.elementName}</span>
                        {e.row && <span className="text-violet-200"> · {e.row}</span>}
                        <span className="block truncate text-slate-500">{e.clipName}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Popover>
        </div>
      )}

      {showSettings && (
        <div className={cx('relative', mode !== 'sim' && 'ml-auto')}>
          <button type="button" aria-label="Test settings" title="Test settings" data-testid="test-settings-button" onClick={() => setSettings((o) => !o)} className="rounded px-1 text-slate-400 hover:text-slate-100">⚙</button>
          <Popover open={settings} onClose={closeSettings} className="right-0 w-64" testId="test-settings">
            <label className="flex items-center gap-2 py-0.5" title="Play animations live on the canvas while you design (turn off to work on a still layout)">
              <input type="checkbox" checked={playTimelines} onChange={(e) => motion.playTimelines.set(e.target.checked)} /> Autoplay animations
            </label>
            <label className="flex items-center gap-2 py-0.5" title="Show event popups with sample data while idle">
              <input type="checkbox" checked={previewEvents} onChange={(e) => motion.previewEvents.set(e.target.checked)} /> Event popups (sample data)
            </label>
          </Popover>
        </div>
      )}
    </div>
  );
});

/** Sample-match controls of the Test bar. `c` is stable for the editor's lifetime. */
function SampleControls({ c, layerTests, uiMode, onAir, setOnAir, clearLog, more, setMore, closeMore }: {
  c: SimulationControls; layerTests: string[]; uiMode: 'simple' | 'pro'; onAir: boolean; setOnAir(v: boolean): void; clearLog(): void;
  more: boolean; setMore(fn: (o: boolean) => boolean): void; closeMore(): void;
}) {
  const [scenario, setScenario] = useState('');
  const [teams, setTeams] = useState(() => c.teamCount());
  const fire = (item: SimFireItem) => (
    <button key={item.id} type="button" data-sim={item.id} title={item.hint} onClick={() => item.run(c)} className={chipCls}>{item.label}</button>
  );
  return (
    <>
      <select aria-label="Teams shown" title="How many teams the sample match has. A list you design once repeats for every one of them." className={selCls} value={teams}
        onChange={(e) => { const n = Number(e.target.value); setTeams(n); c.setTeamCount(n); writeSimPref('teams', n); clearLog(); }}>
        {SIM_TEAM_COUNTS.map((n) => <option key={n} value={n} className="bg-neutral-900">{n === 1 ? '1 team' : `${n} teams`}</option>)}
      </select>
      <select aria-label="Sample situation" title="Jump the sample match to a typical moment, to see the design on it" className={selCls} value={scenario}
        onChange={(e) => { const s = SIM_SCENARIOS.find((x) => x.id === e.target.value); setScenario(e.target.value); if (s) s.run(c); }}>
        <option value="" className="bg-neutral-900">Situation…</option>
        {SIM_SCENARIOS.map((s) => <option key={s.id} value={s.id} title={s.hint} className="bg-neutral-900">{s.label}</option>)}
      </select>
      <span className="text-slate-500">Fire</span>
      {SIM_QUICK_FIRE.map(fire)}
      <div className="relative">
        <button type="button" className={chipCls} aria-expanded={more} data-testid="test-more-button" onClick={() => setMore((o) => !o)}>More ▾</button>
        <Popover open={more} onClose={closeMore} className="left-0 w-[460px]" testId="test-more">
          <div className="grid grid-cols-2 gap-2">
            {SIM_FIRE_GROUPS.map((g) => (
              <div key={g.label}>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{g.label}</div>
                <div className="flex flex-wrap gap-1">{g.items.map(fire)}</div>
              </div>
            ))}
          </div>
        </Popover>
      </div>
      {layerTests.length > 0 && (
        <span className="flex items-center gap-1" data-testid="test-layer-chips">
          <span className="text-amber-200/80" title="Make the selected layer's rules happen in the sample match">⚡ this layer:</span>
          {layerTests.map((id) => <LayerTestChip key={id} id={id} c={c} uiMode={uiMode} />)}
        </span>
      )}
      <label className={cx(chipCls, 'flex cursor-pointer items-center gap-1')} title="On: layers that wait for an event (ELIMINATED bar, recall sweep, alerts) stay hidden until it happens, exactly as OBS shows them. Off: they stay visible so you can select and edit them.">
        <input type="checkbox" className="h-3 w-3 accent-violet-400" checked={onAir} onChange={(e) => setOnAir(e.target.checked)} />
        On air
      </label>
      <button type="button" className={chipCls} data-sim="reset" title="A fresh sample match" onClick={() => { c.reset(); clearLog(); }}>↺ Reset</button>
    </>
  );
}

function LayerTestChip({ id, c, uiMode }: { id: string; c: SimulationControls; uiMode: 'simple' | 'pro' }) {
  const t = TRIGGERS[id];
  if (!t?.test) return null;
  return <button type="button" data-test-trigger={id} className="shrink-0 whitespace-nowrap rounded border border-amber-400/40 px-1.5 py-[1px] text-[10px] text-amber-100 hover:bg-amber-400/10" onClick={() => t.test!(c)} title={`Make it happen: ${t.label}`}>{triggerLabel(t, uiMode)}</button>;
}

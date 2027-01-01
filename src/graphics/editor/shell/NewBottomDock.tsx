// New-shell bottom dock (W1).
//   Pro only, when open: the motion timeline — bottom-dock panels registered for step 'motion'
//   (MARK's motion.timeline), else the classic Animate dock (rules | keyframes).
//   Always, on every step: the Test bar — bottom-dock panels registered for step 'all'
//   (test.*), else ShellTestBar: MARK's TestDock + ULTRON's live source + the shell's chips.
// Test ids: test-bar (shell), test-dock / engine-phase / sim-log-* (MARK), data-indicator.

import React, { memo } from 'react';
import type { LayoutElement } from '../../schema/layoutTypes.ts';
import { Btn, cx } from '../ui.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';
import type { PreviewMode } from './PreviewOverlay.tsx';
import { TestDock } from './TestDock.tsx';
import { LiveSourcePicker } from '../data/LiveSourcePicker.tsx';
import { usePanels, type DesignerStep } from './slots.ts';
import type { UiMode } from './uiMode.ts';

/**
 * TestDock behind a memo boundary: the shell bar re-renders with the editor on every engine
 * tick, TestDock must not (it subscribes to what it shows through DesignerContext selectors).
 */
const TestDockSlot = memo(function TestDockSlot({ pro }: { pro: boolean }) {
  return <TestDock liveSource={<LiveSourcePicker showMatchMode={pro} />} />;
});

export interface ShellTestBarProps {
  uiMode: UiMode;
  dataLabel: string;
  boundCount: number;
  connected: boolean;
  liveReady: boolean;
  mode: PreviewMode;
  zoom: number;
  stepZoom(dir: 1 | -1): void;
  setFitMode(v: boolean): void;
  selEl: LayoutElement | null | undefined;
  selectedCount: number;
  elementCount: number;
  publishedRev: number | null | undefined;
  /** Design step: only the chips (selection, zoom); the test controls belong to Link data / Animate. */
  compact?: boolean;
}

/**
 * The new shell's Test bar: MARK's <TestDock> (Sample | Live, sample-match controls, the
 * "what just happened" log, ⚙ Autoplay / Popups, engine phase) with ULTRON's live source
 * picker inside it, plus the shell's own chips on the right: data, selection / counts, zoom.
 */
export function ShellTestBar(p: ShellTestBarProps) {
  const { mode, connected, liveReady } = p;
  return (
    <div className="flex shrink-0 items-stretch border-t border-white/10 bg-neutral-900" data-testid="test-bar">
      <div className="min-w-0 flex-1 [&>[data-testid=test-dock]]:border-t-0">
        {p.compact ? <div className="px-3 py-1.5 text-[11px] text-slate-500">Test with data and events in the next steps.</div> : <TestDockSlot pro={p.uiMode === 'pro'} />}
      </div>
      <div className="flex shrink-0 items-center gap-2 px-3 text-[11px] text-slate-400">
        <span
          className={cx('rounded px-1.5 py-0.5 text-[10px] font-semibold', mode === 'sim' ? 'bg-violet-500/15 text-violet-200' : connected && liveReady ? 'bg-red-500/15 text-red-200' : 'bg-amber-500/15 text-amber-200')}
          data-testid="data-indicator"
        >
          {p.dataLabel}{p.boundCount ? ` · ${p.boundCount} bound` : ''}
        </span>
        <span className="max-w-[220px] truncate">
          {p.selEl ? `${p.selEl.name || p.selEl.type} · ${Math.round(p.selEl.x)},${Math.round(p.selEl.y)} · ${Math.round(p.selEl.w)}×${Math.round(p.selEl.h)}` : p.selectedCount ? `${p.selectedCount} selected` : `${p.elementCount} elements`}
        </span>
        {!!p.publishedRev && p.publishedRev > 0 && <span className="text-emerald-300/80">rev {p.publishedRev} on air</span>}
        <div className="flex items-center gap-0.5" data-testid="test-zoom">
          <Btn small onClick={() => p.stepZoom(-1)} title="Zoom out (−)">−</Btn>
          <Btn small onClick={() => p.setFitMode(true)} title="Fit to screen (Shift+1)">{Math.round(p.zoom * 100)}%</Btn>
          <Btn small onClick={() => p.stepZoom(1)} title="Zoom in (+)">+</Btn>
        </div>
      </div>
    </div>
  );
}

export interface NewBottomDockProps {
  uiMode: UiMode;
  step: DesignerStep;
  /** The Pro timeline is open (▾ ▸ Keyframe timeline, or Motion ▸ keyframes). */
  timelineOpen: boolean;
  /** Classic Animate dock, used while MARK has no 'motion' bottom panel registered. */
  timelineFallback: React.ReactNode;
  testFallback: React.ReactNode;
}

export function NewBottomDock({ uiMode, step, timelineOpen, timelineFallback, testFallback }: NewBottomDockProps) {
  const timeline = usePanels({ dock: 'bottom', step: 'motion', uiMode }).filter((s) => s.step === 'motion');
  const test = usePanels({ dock: 'bottom', uiMode }).filter((s) => s.step === 'all');
  const render = (list: typeof test) => list.map((slot) => (
    <PanelBoundary key={slot.id} name={slot.title}><div data-panel={slot.id}>{slot.render()}</div></PanelBoundary>
  ));
  return (
    <>
      {uiMode === 'pro' && timelineOpen && (timeline.length ? <div className="shrink-0 border-t border-white/10">{render(timeline)}</div> : timelineFallback)}
      {test.length && step !== 'design' ? <div className="shrink-0" data-testid="test-bar-slots">{render(test)}</div> : testFallback}
    </>
  );
}

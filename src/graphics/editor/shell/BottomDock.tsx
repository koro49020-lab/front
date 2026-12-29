// Bottom of the Designer: the Animate dock (Simple rules | Keyframes) and the status bar
// (mode · engine phase · sim controls from TestDock · zoom · selection · element count).
// W0: moved as-is out of DesignerEditor.tsx — same DOM, classes and test ids.

import React from 'react';
import type { LayoutElement } from '../../schema/layoutTypes.ts';
import { AnimatePanel } from '../AnimatePanel.tsx';
import { TimelinePanel } from '../TimelinePanel.tsx';
import { InfoButton } from '../Help.tsx';
import type { CssImportTab } from '../CssImportDialog.tsx';
import type { Simulation } from '../simulation.ts';
import { Btn, cx } from '../ui.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';
import type { PreviewMode } from './PreviewOverlay.tsx';
import { SimControls, type SimLogEntry } from './TestDock.tsx';

export type DockView = 'animate' | 'keyframes';

export interface AnimateDockProps {
  dockView: DockView;
  setDockView(v: DockView): void;
  /** Clears the scrub/preview frame when switching views (previewStore.set(null)). */
  clearPreview(): void;
  readOnly: boolean;
  openCssImport(tab?: CssImportTab): void;
  onClose(): void;
  animate: React.ComponentProps<typeof AnimatePanel>;
  timeline: React.ComponentProps<typeof TimelinePanel>;
}

/** The Animate dock. The caller decides whether it is open. */
export function AnimateDock({ dockView, setDockView, clearPreview, readOnly, openCssImport, onClose, animate, timeline }: AnimateDockProps) {
  return (
        <div className="flex h-64 shrink-0 flex-col border-t border-white/10 bg-neutral-900/80" data-testid="animate-dock">
          <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3 py-1 text-[11px]">
            <span className="font-semibold uppercase tracking-[0.14em] text-slate-500">Animate</span>
            <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Animation editor">
              {([['animate', 'Simple rules'], ['keyframes', 'Keyframes']] as const).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={dockView === v} onClick={() => { clearPreview(); setDockView(v); }}
                  className={cx('px-2.5 py-0.5', dockView === v ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400 hover:bg-white/5')}>{label}</button>
              ))}
            </div>
            {dockView === 'keyframes' && <InfoButton topic="keyframes" label="How keyframes work" />}
            <Btn small disabled={readOnly} onClick={() => openCssImport('animation')} title="Paste CSS @keyframes and use them on a layer, or build a whole layer from HTML + CSS" data-testid="css-import-button">Import CSS…</Btn>
            <button type="button" className="ml-auto text-slate-500 hover:text-slate-200" title="Hide the Animate panel" onClick={onClose}>✕</button>
          </div>
          <div className="min-h-0 flex-1">
          <PanelBoundary name="Animate">
            {dockView === 'animate' ? (
              <AnimatePanel {...animate} />
            ) : (
            <TimelinePanel {...timeline} />
            )}
          </PanelBoundary>
          </div>
        </div>
  );
}

export interface StatusBarProps {
  mode: PreviewMode;
  phase: string | null | undefined;
  liveReady: boolean;
  sim: Simulation | null;
  onAir: boolean;
  setOnAir(v: boolean): void;
  simLog: SimLogEntry[];
  clearSimLog(): void;
  zoom: number;
  selEl: LayoutElement | null | undefined;
  selectedCount: number;
  elementCount: number;
  publishedRev: number | null | undefined;
}

export function StatusBar({ mode, phase, liveReady, sim, onAir, setOnAir, simLog, clearSimLog, zoom, selEl, selectedCount, elementCount, publishedRev }: StatusBarProps) {
  return (
      <div className="flex h-8 shrink-0 items-center gap-3 border-t border-white/10 bg-neutral-900 px-3 text-[11px] text-slate-400">
        <span className={cx('font-semibold', mode === 'live' ? 'text-red-300' : 'text-violet-300')}>{mode === 'live' ? 'LIVE' : 'SIMULATION'}</span>
        <span data-testid="engine-phase">{phase ? phase.replace(/_/g, ' ').toLowerCase() : mode === 'live' && !liveReady ? 'no round selected' : 'idle'}</span>
        {mode === 'sim' && sim && <SimControls sim={sim} onAir={onAir} setOnAir={setOnAir} log={simLog} clearLog={clearSimLog} />}
        {/* The sample-match controls need the room: zoom and the selection are in the toolbar / inspector anyway. */}
        {mode !== 'sim' && <span className="ml-auto shrink-0">{Math.round(zoom * 100)}%</span>}
        {mode !== 'sim' && (
          <span className="min-w-0 truncate">
            {selEl ?`${selEl.name || selEl.type} · ${Math.round(selEl.x)},${Math.round(selEl.y)} · ${Math.round(selEl.w)}×${Math.round(selEl.h)}` : selectedCount ? `${selectedCount} selected` : 'nothing selected'}
          </span>
        )}
        <span className={cx('shrink-0', mode === 'sim' && 'ml-auto')}>{elementCount} elements</span>
        {!!publishedRev && publishedRev > 0 && <span className="text-emerald-300/80">published rev {publishedRev}</span>}
      </div>
  );
}

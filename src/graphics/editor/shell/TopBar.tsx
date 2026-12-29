// Designer top bar: back · name · save status · undo/redo · LIVE|SIMULATION · data chip ·
// guide · zoom · View ▾ · Animate · Save · Preview · account lock · More ▾ · Publish.
// W0: moved as-is out of DesignerEditor.tsx — same DOM, classes, titles and test ids.

import React from 'react';
import { Link } from 'react-router-dom';
import type { LayoutDocument } from '../../schema/layoutTypes.ts';
import type { findThemeSlot, LayoutSummary } from '../../api.ts';
import { viewLabel } from '../../../dashboard/overlayViews.ts';
import { SAVE_LABEL, saveStatusColor, type AutosaveController, type SaveStatus } from '../autosave.ts';
import { AccountLockBar } from '../AccountLockBar.tsx';
import { ToolbarMenu } from '../CanvasMenu.tsx';
import { Btn, cx } from '../ui.tsx';
import type { PreviewMode } from './PreviewOverlay.tsx';

export interface TopBarProps {
  ctl: AutosaveController | null | undefined;
  meta: LayoutSummary | null;
  loading: boolean;
  locked: boolean;
  accountLocked: boolean;
  readOnly: boolean;
  themeSlot: ReturnType<typeof findThemeSlot> | null;
  status: SaveStatus;
  unsaved: boolean;
  conflictOpen: boolean;
  onResolveConflict(): void;
  autosaveOn: boolean;
  setAutosave(on: boolean): void;
  // name
  nameEdit: string | null;
  setNameEdit(v: string | null): void;
  commitName(): void;
  // history
  canUndo: boolean;
  canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  // data source
  mode: PreviewMode;
  setMode(m: PreviewMode): void;
  connected: boolean;
  liveReady: boolean;
  dataLabel: string;
  boundCount: number;
  animatedCount: number;
  // view
  zoom: number;
  fitMode: boolean;
  setFitMode(v: boolean): void;
  setZoom(z: number): void;
  stepZoom(dir: 1 | -1): void;
  fitWidth(): void;
  centerCanvas(): void;
  editor: LayoutDocument['editor'];
  setEditorMeta(patch: Partial<NonNullable<LayoutDocument['editor']>>, label: string): void;
  safeZones: boolean;
  setSafeZones(v: boolean): void;
  previewEvents: boolean;
  setPreviewEvents(v: boolean): void;
  playTimelines: boolean;
  setPlayTimelines(v: boolean): void;
  timelineOpen: boolean;
  setTimelineOpen(v: boolean): void;
  // dialogs / actions
  onLeave(): void;
  onGuide(): void;
  onShortcuts(): void;
  onPreview(): void;
  onPublish(): void;
  rightTab: 'inspect' | 'history';
  setRightTab(t: 'inspect' | 'history'): void;
  toggleLock(): void;
  exportFile(): void;
}

export function TopBar(p: TopBarProps) {
  const {
    ctl, meta, locked, accountLocked, readOnly, themeSlot, status, unsaved, conflictOpen, nameEdit, setNameEdit, commitName,
    mode, setMode, connected, liveReady, dataLabel, boundCount, animatedCount, zoom, fitMode, setFitMode, setZoom, stepZoom,
    fitWidth, centerCanvas, editor, setEditorMeta, safeZones, setSafeZones, previewEvents, setPreviewEvents, playTimelines,
    setPlayTimelines, timelineOpen, setTimelineOpen, rightTab, setRightTab, toggleLock, exportFile,
  } = p;
  return (
      /* One line, never wraps: on a narrow window it scrolls sideways instead of spilling over the canvas. */
      <div className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-white/10 bg-neutral-900 px-3 [&>*]:shrink-0">
        <Link
          to="/designer"
          className="text-xs text-slate-400 hover:text-slate-100"
          onClick={(e) => { if (ctl?.dirty && !locked) { e.preventDefault(); p.onLeave(); } }}
        >← Layouts</Link>
        <div className="mx-1 h-5 w-px bg-white/10" />
        {nameEdit !== null ? (
          <input
            autoFocus
            aria-label="Design name"
            className="w-[240px] rounded border border-amber-400/50 bg-black/40 px-1.5 py-0.5 text-sm font-semibold text-slate-100 outline-none"
            value={nameEdit}
            maxLength={120}
            onChange={(e) => setNameEdit(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commitName(); if (e.key === 'Escape') setNameEdit(null); }}
          />
        ) : (
          <button
            type="button"
            disabled={readOnly || !meta}
            onClick={() => setNameEdit(meta?.name || '')}
            className="max-w-[170px] truncate rounded px-1 text-left 2xl:max-w-[260px] text-sm font-semibold text-slate-100 hover:bg-white/5 disabled:hover:bg-transparent"
            title={meta ? `${meta.name} (click to rename)` : undefined}
            data-testid="design-name"
          >
            {meta?.name || '…'}
          </button>
        )}
        {locked && <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">🔒 Production Locked</span>}
        {themeSlot && (
          <span className="hidden max-w-[160px] truncate rounded bg-emerald-500/15 2xl:inline px-2 py-0.5 text-[11px] font-semibold text-emerald-200" data-testid="theme-chip" title={themeSlot.theme.name}>
            {themeSlot.theme.label} · {viewLabel(themeSlot.slot.viewKey)}
          </span>
        )}
        <span className={cx('text-[11px]', saveStatusColor(status))} data-testid="save-status">
          {p.loading ? 'Loading…' : locked ? 'Read-only' : SAVE_LABEL[status]}
        </span>
        {status === 'conflict' && !conflictOpen && <Btn small danger onClick={p.onResolveConflict}>Resolve</Btn>}
        {!readOnly && (
          <label className="flex items-center gap-1 text-[11px] text-slate-400" title="Save automatically 2 s after you stop editing; failed saves are retried. Off = save with the Save button or Ctrl+S.">
            <input type="checkbox" checked={p.autosaveOn} onChange={(e) => p.setAutosave(e.target.checked)} data-testid="autosave-toggle" />
            Autosave
          </label>
        )}

        <div className="ml-3 flex items-center gap-1">
          <Btn small disabled={readOnly || !p.canUndo} onClick={p.onUndo} title="Undo (Ctrl+Z)">↶</Btn>
          <Btn small disabled={readOnly || !p.canRedo} onClick={p.onRedo} title="Redo (Ctrl+Shift+Z)">↷</Btn>
        </div>

        <div className="ml-3 flex overflow-hidden rounded border border-white/10" role="group" aria-label="Preview data source">
          {(['live', 'sim'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cx('px-3 py-1 text-[11px] font-semibold tracking-wide', mode === m ? (m === 'live' ? 'bg-red-500/80 text-white' : 'bg-violet-500/70 text-white') : 'text-slate-400 hover:bg-white/5')}
            >
              {m === 'live' ? 'LIVE' : 'SIMULATION'}
            </button>
          ))}
        </div>

        <span
          className={cx('ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold', mode === 'sim' ? 'bg-violet-500/15 text-violet-200' : connected && liveReady ? 'bg-red-500/15 text-red-200' : 'bg-amber-500/15 text-amber-200')}
          title={mode === 'sim' ? 'The canvas shows made-up sample data, not a real match' : connected && liveReady ? 'The canvas follows the live match' : liveReady ? 'The live connection dropped: the canvas may show old values until it is back' : 'Choose a tournament and round under Live data (click the empty canvas)'}
          data-testid="data-indicator"
        >
          {dataLabel}{boundCount ? ` · ${boundCount} bound` : ''}
        </span>
        <span className="hidden rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400 2xl:inline" title="Layers that have an animation" data-testid="animation-indicator">{animatedCount} animated</span>

        <div className="ml-auto flex items-center gap-1">
          <Btn small onClick={p.onGuide} title="How to build an overlay, step by step" data-testid="guide-button" aria-label="Guide">?<span className="hidden 2xl:inline"> Guide</span></Btn>
          <div className="mx-1 h-5 w-px bg-white/10" />
          <Btn small onClick={() => stepZoom(-1)} title="Zoom out (or scroll down over the canvas)">−</Btn>
          <Btn small active={fitMode} onClick={() => setFitMode(true)} title="Fit to screen">{Math.round(zoom * 100)}%</Btn>
          <Btn small onClick={() => stepZoom(1)} title="Zoom in (or scroll up over the canvas)">+</Btn>
          <ToolbarMenu
            label="View"
            testId="view-menu-button"
            title="Zoom, guides, grid and canvas preview options"
            items={[
              { label: 'Fit to screen', keys: 'Shift+1', onClick: () => setFitMode(true) },
              { label: 'Fit width', onClick: fitWidth },
              { label: 'Actual size (100 %)', keys: 'Ctrl+0', onClick: () => { setFitMode(false); setZoom(1); } },
              { label: 'Centre canvas', onClick: centerCanvas },
              null,
              { label: 'Grid', keys: "Ctrl+'", checked: !!editor?.grid?.show, disabled: readOnly, onClick: () => setEditorMeta({ grid: { size: 20, ...(editor?.grid || {}), show: !editor?.grid?.show } }, 'Grid') },
              { label: 'Snap to grid', checked: !!editor?.grid?.snap, disabled: readOnly, onClick: () => setEditorMeta({ grid: { size: 20, ...(editor?.grid || {}), snap: !editor?.grid?.snap } }, 'Grid snap') },
              { label: 'Safe zones', title: 'Title-safe and action-safe guides', checked: safeZones || !!editor?.safeArea, onClick: () => setSafeZones(!safeZones) },
              null,
              { label: 'Event popups (sample data)', title: 'Show event popups with sample data while idle', checked: previewEvents, onClick: () => setPreviewEvents(!previewEvents) },
              { label: 'Autoplay animations', title: 'Play animations live on the canvas while you design (turn off to work on a still layout)', checked: playTimelines, onClick: () => setPlayTimelines(!playTimelines) },
              null,
              { label: 'Keyboard shortcuts', keys: '?', testId: 'shortcuts-button', onClick: p.onShortcuts },
            ]}
          />
          <Btn small active={timelineOpen} onClick={() => setTimelineOpen(!timelineOpen)} title="Show the Animate panel (rules and keyframes)">Animate</Btn>
          <div className="mx-1 h-5 w-px bg-white/10" />
          <Btn small active={unsaved} disabled={readOnly || status === 'saving'} onClick={() => void ctl?.flush()} title="Save (Ctrl+S). Nothing is saved until you do." data-testid="save-button">
            {status === 'saving' ? 'Saving…' : status === 'error' ? '● Retry save' : unsaved ? '● Save' : 'Save'}
          </Btn>
          <Btn small onClick={p.onPreview} title="Full-screen preview of the draft">Preview</Btn>
          {!accountLocked && <AccountLockBar compact />}
          <ToolbarMenu
            label="More"
            testId="more-menu-button"
            active={rightTab === 'history' || locked}
            items={[
              { label: 'Version history', checked: rightTab === 'history', onClick: () => setRightTab(rightTab === 'history' ? 'inspect' : 'history') },
              { label: locked ? 'Unlock for editing' : 'Lock for production', title: locked ? 'Unlock for editing' : 'Blocks edits, publish and delete', disabled: !meta, onClick: toggleLock },
              { label: 'Export theme file (.sstheme)', title: 'Download this layout as a theme file another account can import', testId: 'export-button', disabled: !meta || status === 'saving', onClick: () => void exportFile() },
            ]}
          />
          <Btn active disabled={readOnly} onClick={p.onPublish}>Publish</Btn>
        </div>
      </div>
  );
}

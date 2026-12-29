// New-shell top bar (W1, behind ss.designer.newShell):
//   ← Layouts · name · save status · Save · ↶ ↷ · [Simple|Pro] · Preview · ▾ · Publish
// Everything rarer sits in the ▾ menu: guide, autosave, view/zoom/grid, Animate panel,
// version history, lock, export, shortcuts, back to the classic layout.
// The LIVE/SIMULATION switch lives in the Test bar (MARK C8), not here.

import React from 'react';
import { Link } from 'react-router-dom';
import type { LayoutDocument } from '../../schema/layoutTypes.ts';
import type { LayoutSummary } from '../../api.ts';
import { SAVE_LABEL, saveStatusColor, type AutosaveController, type SaveStatus } from '../autosave.ts';
import { AccountLockBar } from '../AccountLockBar.tsx';
import { ToolbarMenu, type MenuEntry } from '../CanvasMenu.tsx';
import { Btn, cx } from '../ui.tsx';
import type { UiMode } from './uiMode.ts';

export interface NewTopBarProps {
  ctl: AutosaveController | null | undefined;
  meta: LayoutSummary | null;
  loading: boolean;
  locked: boolean;
  accountLocked: boolean;
  readOnly: boolean;
  status: SaveStatus;
  unsaved: boolean;
  conflictOpen: boolean;
  onResolveConflict(): void;
  autosaveOn: boolean;
  setAutosave(on: boolean): void;
  nameEdit: string | null;
  setNameEdit(v: string | null): void;
  commitName(): void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  uiMode: UiMode;
  setUiMode(m: UiMode): void;
  // ▾ menu
  zoom: number;
  setFitMode(v: boolean): void;
  setZoom(z: number): void;
  stepZoom(dir: 1 | -1): void;
  fitWidth(): void;
  centerCanvas(): void;
  editor: LayoutDocument['editor'];
  setEditorMeta(patch: Partial<NonNullable<LayoutDocument['editor']>>, label: string): void;
  safeZones: boolean;
  setSafeZones(v: boolean): void;
  timelineOpen: boolean;
  setTimelineOpen(v: boolean): void;
  rightTab: 'inspect' | 'history';
  setRightTab(t: 'inspect' | 'history'): void;
  toggleLock(): void;
  exportFile(): void;
  onClassic(): void;
  // dialogs
  onLeave(): void;
  onGuide(): void;
  onShortcuts(): void;
  onPreview(): void;
  onPublish(): void;
}

export function NewTopBar(p: NewTopBarProps) {
  const { ctl, meta, locked, readOnly, status, unsaved, nameEdit, setNameEdit, commitName, editor, uiMode } = p;
  const items: MenuEntry[] = [
    { label: 'Guide: build an overlay step by step', testId: 'guide-button', onClick: p.onGuide },
    ...(!readOnly ? [{ label: 'Autosave', title: 'Save automatically 2 s after you stop editing. Off = save with Save or Ctrl+S.', checked: p.autosaveOn, testId: 'autosave-toggle', onClick: () => p.setAutosave(!p.autosaveOn) }] : []),
    null,
    { label: `Zoom in (${Math.round(p.zoom * 100)} %)`, keys: '+', onClick: () => p.stepZoom(1) },
    { label: 'Zoom out', keys: '−', onClick: () => p.stepZoom(-1) },
    { label: 'Fit to screen', keys: 'Shift+1', onClick: () => p.setFitMode(true) },
    { label: 'Fit width', onClick: p.fitWidth },
    { label: 'Actual size (100 %)', keys: 'Ctrl+0', onClick: () => { p.setFitMode(false); p.setZoom(1); } },
    { label: 'Centre canvas', onClick: p.centerCanvas },
    { label: 'Grid', keys: "Ctrl+'", checked: !!editor?.grid?.show, disabled: readOnly, onClick: () => p.setEditorMeta({ grid: { size: 20, ...(editor?.grid || {}), show: !editor?.grid?.show } }, 'Grid') },
    { label: 'Snap to grid', checked: !!editor?.grid?.snap, disabled: readOnly, onClick: () => p.setEditorMeta({ grid: { size: 20, ...(editor?.grid || {}), snap: !editor?.grid?.snap } }, 'Grid snap') },
    { label: 'Safe zones', title: 'Title-safe and action-safe guides', checked: p.safeZones || !!editor?.safeArea, onClick: () => p.setSafeZones(!p.safeZones) },
    null,
    ...(uiMode === 'pro' ? [{ label: 'Keyframe timeline', title: 'The Animate dock with rules and keyframes', checked: p.timelineOpen, onClick: () => p.setTimelineOpen(!p.timelineOpen) }] : []),
    { label: 'Version history', checked: p.rightTab === 'history', onClick: () => p.setRightTab(p.rightTab === 'history' ? 'inspect' : 'history') },
    { label: locked ? 'Unlock for editing' : 'Lock for production', title: locked ? 'Unlock for editing' : 'Blocks edits, publish and delete', disabled: !meta, onClick: p.toggleLock },
    { label: 'Export theme file (.sstheme)', testId: 'export-button', disabled: !meta || status === 'saving', onClick: () => void p.exportFile() },
    { label: 'Keyboard shortcuts', keys: '?', testId: 'shortcuts-button', onClick: p.onShortcuts },
    null,
    { label: 'Use the classic layout', title: 'Back to the previous Designer layout (remembered in this browser)', testId: 'classic-shell', onClick: p.onClassic },
  ];
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-white/10 bg-neutral-900 px-3 [&>*]:shrink-0" data-testid="new-topbar">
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
          className="max-w-[220px] truncate rounded px-1 text-left text-sm font-semibold text-slate-100 hover:bg-white/5 disabled:hover:bg-transparent"
          title={meta ? `${meta.name} (click to rename)` : undefined}
          data-testid="design-name"
        >
          {meta?.name || '…'}
        </button>
      )}
      {locked && <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200">🔒 Locked</span>}
      <span className={cx('text-[11px]', saveStatusColor(status))} data-testid="save-status">
        {p.loading ? 'Loading…' : locked ? 'Read-only' : SAVE_LABEL[status]}
      </span>
      {status === 'conflict' && !p.conflictOpen && <Btn small danger onClick={p.onResolveConflict}>Resolve</Btn>}

      <Btn small active={unsaved} disabled={readOnly || status === 'saving'} onClick={() => void ctl?.flush()} title="Save (Ctrl+S). Nothing is saved until you do." data-testid="save-button">
        {status === 'saving' ? 'Saving…' : status === 'error' ? '● Retry save' : unsaved ? '● Save' : 'Save'}
      </Btn>
      <div className="flex items-center gap-1">
        <Btn small disabled={readOnly || !p.canUndo} onClick={p.onUndo} title="Undo (Ctrl+Z)">↶</Btn>
        <Btn small disabled={readOnly || !p.canRedo} onClick={p.onRedo} title="Redo (Ctrl+Shift+Z)">↷</Btn>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Simple or Pro" data-testid="ui-mode-switch">
          {(['simple', 'pro'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={uiMode === m}
              onClick={() => p.setUiMode(m)}
              title={m === 'simple' ? 'Only the settings most designs need' : 'Every setting: keyframes, code layers, custom CSS, expressions…'}
              className={cx('px-3 py-1 text-[11px] font-semibold', uiMode === m ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400 hover:bg-white/5')}
            >
              {m === 'simple' ? 'Simple' : 'Pro'}
            </button>
          ))}
        </div>
        <div className="mx-1 h-5 w-px bg-white/10" />
        <Btn small onClick={p.onPreview} title="Full-screen preview of the draft">Preview</Btn>
        {!p.accountLocked && <AccountLockBar compact />}
        <ToolbarMenu label="▾" testId="more-menu-button" title="More: guide, view, history, lock, export…" active={p.rightTab === 'history' || locked} items={items} />
        <Btn active disabled={readOnly} onClick={p.onPublish} data-testid="publish-button">Publish</Btn>
      </div>
    </div>
  );
}

// Left dock: today's 5 tabs — Layers · Insert · Assets · Data · Graphics.
// W0: moved as-is out of DesignerEditor.tsx — same DOM, classes and tab order.
// W1 merges Insert / Graphics / Assets / templates into "Add" (JARVIS).

import React from 'react';
import type { BindableProp, LayoutDocument, LayoutElement } from '../../schema/layoutTypes.ts';
import type { BindingScope, FeedState } from '../../bindings/index.ts';
import type { EngineEvent, EngineState } from '../../../overlayClient/engineTypes.ts';
import { assetIdOf } from '../../renderer/assets.ts';
import { BuiltinBrowser } from '../BuiltinBrowser.tsx';
import { DataPanel } from '../DataPanel.tsx';
import { AssetGrid } from '../AssetLibrary.tsx';
import { InsertPanel } from '../InsertPanel.tsx';
import { LayersPanel } from '../LayersPanel.tsx';
import { InfoButton } from '../Help.tsx';
import { acceptsImage, type AssetLike } from '../imageOps.ts';
import type { AssetLibraryApi } from '../useAssets.ts';
import type { CssImportTab } from '../CssImportDialog.tsx';
import { Tabs, cx } from '../ui.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';
import type { PreviewMode } from './PreviewOverlay.tsx';

export type LeftTab = 'insert' | 'layers' | 'graphics' | 'assets' | 'dataPanel';

export interface LeftDockProps {
  hidden: boolean;
  leftTab: LeftTab;
  setLeftTab(t: LeftTab): void;
  doc: LayoutDocument;
  selected: string[];
  selEl: LayoutElement | null | undefined;
  readOnly: boolean;
  engineState: EngineState | null;
  // Data tab
  scope: BindingScope;
  lastEvents: Partial<Record<string, EngineEvent>>;
  feed: FeedState;
  dataStatus: { mode: PreviewMode; ready: boolean; connected: boolean; phase?: string; staleForMs?: number };
  onBind(eid: string, prop: BindableProp, path: string): void;
  setMode(m: PreviewMode): void;
  // Assets tab
  assets: AssetLibraryApi;
  applyAsset(asset: AssetLike, target: { id: string | null; point?: { x: number; y: number } }): void;
  // Insert / Graphics tabs
  insert(els: LayoutElement[], parentId: string | null, index?: number | null): void;
  insertBuiltin(el: LayoutElement): void;
  openCssImport(tab?: CssImportTab): void;
  onNote(text: string | null): void;
  // Layers tab
  select(ids: string[]): void;
  onLayerToggle(eid: string, key: 'hidden' | 'locked' | 'clipToBelow'): void;
  onLayerRename(eid: string, name: string): void;
  onLayerDelete(ids: string[]): void;
  onLayerReorder(eid: string, move: 1 | -1): void;
  onLayerMoveToParent(lid: string, pid: string | null, index: number | null): void;
  group(): void;
  ungroup(): void;
  canGroup: boolean;
  canUngroup: boolean;
  renameRequest: { id: string; n: number } | null;
}

export function LeftDock(p: LeftDockProps) {
  const { leftTab, setLeftTab, selEl, readOnly, assets, applyAsset } = p;
  return (
        <div className={cx('w-64 shrink-0 flex-col border-r border-white/10 bg-neutral-900/60', p.hidden ? 'hidden' : 'flex')}>
          <div className="flex items-stretch">
            <div className="min-w-0 flex-1"><Tabs tabs={[{ id: 'layers', label: 'Layers' }, { id: 'insert', label: 'Insert' }, { id: 'assets', label: 'Assets' }, { id: 'dataPanel', label: 'Data' }, { id: 'graphics', label: 'Graphics' }] as const} value={leftTab} onChange={setLeftTab} /></div>
            <div className="flex items-center border-b border-white/5 pr-2 pt-2"><InfoButton topic={leftTab} /></div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <PanelBoundary name="Left panel">
              {leftTab === 'graphics' ? (
                <BuiltinBrowser doc={p.doc} state={p.engineState} disabled={readOnly} onInsert={p.insertBuiltin} />
              ) : leftTab === 'dataPanel' ? (
                <DataPanel
                  doc={p.doc}
                  selected={selEl ?? null}
                  scope={p.scope}
                  state={p.engineState}
                  lastEvents={p.lastEvents}
                  feed={p.feed}
                  status={p.dataStatus}
                  disabled={readOnly}
                  onBind={p.onBind}
                  onSelect={p.select}
                  onMode={p.setMode}
                />
              ) : leftTab === 'assets' ? (
                <>
                  {selEl && acceptsImage(selEl) && (
                    <div className="border-b border-white/5 px-3 py-2 text-[10px] text-emerald-200/90">Click an image to put it in “{selEl.name || selEl.type}”.</div>
                  )}
                  <AssetGrid
                    library={assets}
                    manage
                    disabled={readOnly}
                    currentId={assetIdOf(selEl?.imageFill?.src) || assetIdOf(selEl?.src)}
                    onPick={(a) => applyAsset(a, { id: selEl && acceptsImage(selEl) ? selEl.id : null })}
                  />
                </>
              ) : leftTab === 'insert' ? (
                <InsertPanel doc={p.doc} selected={p.selected} disabled={readOnly} onInsert={p.insert} onImportCss={() => p.openCssImport('layer')} onImportCode={() => p.openCssImport('code')} onNote={p.onNote} />
              ) : (
                <LayersPanel
                  elements={p.doc.elements}
                  selected={p.selected}
                  disabled={readOnly}
                  onSelect={p.select}
                  onToggle={p.onLayerToggle}
                  onRename={p.onLayerRename}
                  onDelete={p.onLayerDelete}
                  onReorder={p.onLayerReorder}
                  onMoveToParent={p.onLayerMoveToParent}
                  onGroup={p.group}
                  onUngroup={p.ungroup}
                  canGroup={p.canGroup}
                  canUngroup={p.canUngroup}
                  renameRequest={p.renameRequest}
                />
              )}
            </PanelBoundary>
          </div>
        </div>
  );
}

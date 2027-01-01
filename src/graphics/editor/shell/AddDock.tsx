// New-shell left dock. It follows the step (StepRail):
//   Design     Add | Layers
//   Link data  Live data (registered left panels for step 'data': drag a field onto a box) | Layers
//   Animate    Layers only (pick the box to animate)
// Originally (W1) two tabs, Add and Layers:
//   Add = one place for everything you put on the canvas: templates and live parts
//   (first in Simple), shapes and text, built-in graphics, your pictures.
//   HTML / Code inserts are Pro only (F4). Registered left-dock panels (slots.ts,
//   dock 'left') are listed after the built-in sections.
// The tab state is the editor's existing `leftTab` (so drops, inserts and Ctrl+R keep
// jumping to the right place): layers → Layers; insert / graphics / assets → Add.

import React from 'react';
import type { LayoutElement } from '../../schema/layoutTypes.ts';
import { assetIdOf } from '../../renderer/assets.ts';
import { BuiltinBrowser } from '../BuiltinBrowser.tsx';
import { AssetGrid } from '../AssetLibrary.tsx';
import { InsertPanel } from '../InsertPanel.tsx';
import { LayersPanel } from '../LayersPanel.tsx';
import { InfoButton } from '../Help.tsx';
import { acceptsImage } from '../imageOps.ts';
import { Tabs, cx } from '../ui.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';
import type { LeftDockProps, LeftTab } from './LeftDock.tsx';
import { usePanels } from './slots.ts';
import type { UiMode } from './uiMode.ts';
import { railOf, type RailStep } from './StepRail.tsx';

type AddSection = 'insert' | 'graphics' | 'assets';
const SECTIONS: ReadonlyArray<{ id: AddSection; label: string; title: string }> = [
  { id: 'insert', label: 'Parts & shapes', title: 'Templates, live parts, shapes and text' },
  { id: 'graphics', label: 'Graphics', title: 'Built-in theme graphics' },
  { id: 'assets', label: 'Pictures', title: 'Your uploaded pictures (drop files on the canvas to upload)' },
];

export interface AddDockProps extends LeftDockProps {
  uiMode: UiMode;
  /** The StepRail step (default Design). */
  step?: RailStep;
}

export function AddDock(p: AddDockProps) {
  const { leftTab, setLeftTab, selEl, readOnly, uiMode } = p;
  const step = p.step || 'design';
  const tab: 'add' | 'live' | 'layers' = step === 'motion' || leftTab === 'layers' ? 'layers' : step === 'data' ? 'live' : 'add';
  const section: AddSection = leftTab === 'graphics' || leftTab === 'assets' ? leftTab : 'insert';
  const extra = usePanels({ dock: 'left', uiMode }).filter((s) => s.step === 'all' || railOf(s.step) === step);
  const simple = uiMode === 'simple';
  const tabs = step === 'design'
    ? [{ id: 'add', label: 'Add' }, { id: 'layers', label: 'Layers' }]
    : step === 'data' ? [{ id: 'live', label: 'Live data' }, { id: 'layers', label: 'Layers' }] : null;
  return (
    <div className={cx('w-64 shrink-0 flex-col border-r border-white/10 bg-neutral-900/60', p.hidden ? 'hidden' : 'flex')} data-testid="add-dock">
      <div className="flex items-stretch">
        <div className="min-w-0 flex-1">
          {tabs ? (
            <Tabs
              tabs={tabs as Array<{ id: 'add' | 'live' | 'layers'; label: string }>}
              value={tab}
              onChange={(t) => setLeftTab(t === 'layers' ? 'layers' : t === 'live' ? 'dataPanel' : section)}
            />
          ) : (
            <div className="border-b border-white/5 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">Layers</div>
          )}
        </div>
        <div className="flex items-center border-b border-white/5 pr-2 pt-2"><InfoButton topic={tab === 'layers' ? 'layers' : tab === 'live' ? 'dataPanel' : section} /></div>
      </div>
      {tab === 'add' && (
        <div className="flex gap-1 border-b border-white/5 px-2 py-1.5" role="group" aria-label="What to add" data-testid="add-sections">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.title}
              aria-pressed={section === s.id}
              onClick={() => setLeftTab(s.id as LeftTab)}
              className={cx('rounded px-2 py-0.5 text-[10px]', section === s.id ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400 hover:bg-white/5')}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <PanelBoundary name="Left panel">
          {tab !== 'layers' && step !== 'design' && (
            <div className="border-b border-white/5 px-3 py-2 text-[10px] text-slate-400">
              {step === 'data' ? 'Drag a field onto a box on the canvas, or click a box and use “Show data” on the right.' : 'Click a layer (or a box on the canvas) to animate it.'}
            </div>
          )}
          {tab === 'layers' && step === 'motion' && (
            <div className="border-b border-white/5 px-3 py-2 text-[10px] text-slate-400">Click a layer (or a box on the canvas) to animate it.</div>
          )}
          {tab === 'live' ? (
            extra.length ? null : <div className="px-3 py-3 text-[11px] text-slate-500">No live fields to show yet.</div>
          ) : tab === 'layers' ? (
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
          ) : section === 'graphics' ? (
            <BuiltinBrowser doc={p.doc} state={p.engineState} disabled={readOnly} onInsert={p.insertBuiltin} />
          ) : section === 'assets' ? (
            <>
              {selEl && acceptsImage(selEl) && (
                <div className="border-b border-white/5 px-3 py-2 text-[10px] text-emerald-200/90">Click an image to put it in “{selEl.name || selEl.type}”.</div>
              )}
              <AssetGrid
                library={p.assets}
                manage
                disabled={readOnly}
                currentId={assetIdOf(selEl?.imageFill?.src) || assetIdOf(selEl?.src)}
                onPick={(a) => p.applyAsset(a, { id: selEl && acceptsImage(selEl) ? selEl.id : null })}
              />
            </>
          ) : (
            <InsertPanel
              doc={p.doc}
              selected={p.selected}
              disabled={readOnly}
              onInsert={p.insert as (els: LayoutElement[], parentId: string | null, index?: number | null) => void}
              onImportCss={simple ? undefined : () => p.openCssImport('layer')}
              onImportCode={simple ? undefined : () => p.openCssImport('code')}
              onNote={p.onNote}
              templatesFirst={simple}
            />
          )}
          {(tab === 'add' || tab === 'live') && extra.map((slot) => (
            <PanelBoundary key={slot.id} name={slot.title}>
              <div data-panel={slot.id}>{slot.render()}</div>
            </PanelBoundary>
          ))}
        </PanelBoundary>
      </div>
    </div>
  );
}

// New-shell left dock (W1): two tabs, Add and Layers.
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

type AddSection = 'insert' | 'graphics' | 'assets';
const SECTIONS: ReadonlyArray<{ id: AddSection; label: string; title: string }> = [
  { id: 'insert', label: 'Parts & shapes', title: 'Templates, live parts, shapes and text' },
  { id: 'graphics', label: 'Graphics', title: 'Built-in theme graphics' },
  { id: 'assets', label: 'Pictures', title: 'Your uploaded pictures (drop files on the canvas to upload)' },
];

export interface AddDockProps extends LeftDockProps {
  uiMode: UiMode;
}

export function AddDock(p: AddDockProps) {
  const { leftTab, setLeftTab, selEl, readOnly, uiMode } = p;
  const tab: 'add' | 'layers' = leftTab === 'layers' ? 'layers' : 'add';
  const section: AddSection = leftTab === 'graphics' || leftTab === 'assets' ? leftTab : 'insert';
  const extra = usePanels({ dock: 'left', uiMode });
  const simple = uiMode === 'simple';
  return (
    <div className={cx('w-64 shrink-0 flex-col border-r border-white/10 bg-neutral-900/60', p.hidden ? 'hidden' : 'flex')} data-testid="add-dock">
      <div className="flex items-stretch">
        <div className="min-w-0 flex-1">
          <Tabs
            tabs={[{ id: 'add', label: 'Add' }, { id: 'layers', label: 'Layers' }] as const}
            value={tab}
            onChange={(t) => setLeftTab(t === 'layers' ? 'layers' : section)}
          />
        </div>
        <div className="flex items-center border-b border-white/5 pr-2 pt-2"><InfoButton topic={tab === 'layers' ? 'layers' : section} /></div>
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
          {tab === 'layers' ? (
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
          {tab === 'add' && extra.map((slot) => (
            <PanelBoundary key={slot.id} name={slot.title}>
              <div data-panel={slot.id}>{slot.render()}</div>
            </PanelBoundary>
          ))}
        </PanelBoundary>
      </div>
    </div>
  );
}

// Canvas tool palette (V, K, R, U, O, Y, L, T, M, A, P, Shift+P, H, I).
// Moved as-is out of DesignerEditor.tsx (W0 shell split).

import React from 'react';
import type { DrawTool } from '../ToolLayer.tsx';
import { SHAPE_PRESETS } from '../shapes.ts';
import { cx } from '../ui.tsx';

const TOOLS: Array<{ id: DrawTool; label: string; title: string }> = [
  { id: 'select', label: '↖', title: 'Select / move (V)' },
  { id: 'frame', label: '⌗', title: 'Frame: a box that clips whatever is put inside it. Drag to draw (K)' },
  { id: 'rect', label: '▭', title: 'Rectangle — drag to draw (R)' },
  { id: 'roundRect', label: '▢', title: 'Rounded rectangle — drag to draw (U)' },
  { id: 'ellipse', label: '◯', title: 'Ellipse — drag to draw (O)' },
  { id: 'polygon', label: '⬡', title: 'Polygon — drag to draw (Y). Click it again to choose the shape' },
  { id: 'line', label: '╱', title: 'Line — drag to draw (L)' },
  { id: 'text', label: 'T', title: 'Text — click or drag (T)' },
  { id: 'image', label: '▣', title: 'Image from your library: click, or drag a box for it (M). You can also drop a file on the canvas' },
  { id: 'direct', label: '⌖', title: 'Direct select — edit path points (A)' },
  { id: 'pen', label: '✒', title: 'Pen — click for corners, drag for curves (P)' },
  { id: 'pencil', label: '✎', title: 'Pencil — freehand (Shift+P)' },
  { id: 'hand', label: '✋', title: 'Hand — pan the canvas (H, or hold Space)' },
  { id: 'eyedropper', label: '💧', title: 'Eyedropper — click a layer to copy its color onto the selection (I)' },
];

export function ToolPalette({ tool, setTool, disabled, polygonShape, setPolygonShape }: {
  tool: DrawTool; setTool(t: DrawTool): void; disabled?: boolean; polygonShape: string; setPolygonShape(id: string): void;
}) {
  return (
    <div className="relative flex w-10 shrink-0 flex-col items-center gap-1 overflow-visible border-r border-white/10 bg-neutral-900/80 py-2" data-testid="tool-palette">
      {tool === 'polygon' && !disabled && (
        <div className="absolute left-full top-2 z-30 ml-1 w-40 rounded border border-white/10 bg-neutral-950 p-1 shadow-2xl" role="listbox" aria-label="Polygon shape" data-testid="polygon-shapes">
          <div className="px-1.5 pb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Shape to draw</div>
          {SHAPE_PRESETS.map((p) => (
            <button key={p.id} type="button" role="option" aria-selected={polygonShape === p.id} onClick={() => setPolygonShape(p.id)}
              className={cx('block w-full rounded px-1.5 py-1 text-left text-[11px]', polygonShape === p.id ? 'bg-amber-400/20 text-amber-100' : 'text-slate-300 hover:bg-white/10')}>
              {p.label}
            </button>
          ))}
        </div>
      )}
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          title={t.title}
          aria-pressed={tool === t.id}
          data-tool={t.id}
          disabled={disabled && t.id !== 'select' && t.id !== 'hand'}
          onClick={() => setTool(t.id)}
          className={cx('flex h-8 w-8 items-center justify-center rounded text-sm disabled:opacity-30', tool === t.id ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

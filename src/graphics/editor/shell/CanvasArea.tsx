// Centre of the Designer: the tool palette and the scrolling canvas viewport.
// W0: moved as-is out of DesignerEditor.tsx — same DOM, classes and test ids.
// Renders two siblings (palette + viewport) into the editor's middle row.

import React from 'react';
import { Canvas } from '../Canvas.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';
import { ToolPalette } from './ToolPalette.tsx';

export interface CanvasAreaProps {
  /** The scrolling viewport (zoom-to-cursor, hand tool and fit read it). */
  viewportRef: React.RefObject<HTMLDivElement | null>;
  loading: boolean;
  handActive: boolean;
  onViewportPointerDown(e: React.PointerEvent): void;
  palette: React.ComponentProps<typeof ToolPalette>;
  /** New shell: the drawing tools show only in the Design step. */
  hidePalette?: boolean;
  /** Everything the Canvas gets, passed through unchanged. */
  canvas: React.ComponentProps<typeof Canvas>;
}

export function CanvasArea({ viewportRef, loading, handActive, onViewportPointerDown, palette, hidePalette, canvas }: CanvasAreaProps) {
  return (
    <>
        {!hidePalette && <ToolPalette {...palette} />}
        <div
          ref={viewportRef as React.RefObject<HTMLDivElement>}
          className="relative min-w-0 flex-1 overflow-auto bg-[#0d0d11]"
          style={{ cursor: handActive ? 'grab' : undefined }}
          onPointerDownCapture={onViewportPointerDown}
        >
          <div className="flex min-h-full min-w-full items-center justify-center p-8" style={{ width: 'max-content', height: 'max-content' }}>
            <PanelBoundary name="Canvas">
              {loading ? (
                <div className="text-xs text-slate-500">Loading layout…</div>
              ) : (
                <Canvas {...canvas} />
              )}
            </PanelBoundary>
          </div>
        </div>
    </>
  );
}

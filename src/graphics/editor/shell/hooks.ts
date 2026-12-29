// Hook points other areas plug into without editing shell files (contract, W1 additive — owner JARVIS).
//
//   MARK   provideMotionStore(createMotionStore)   — from editor/motion/register.ts. The editor creates
//          ONE store per editor mount from it; panels get it with actions.getMotionStore<MotionStore>().
//   ULTRON setFieldDropHandler(dropFieldOnLayer)   — from editor/data/register.ts. In the NEW shell a data
//          field dropped on the canvas goes to the handler first; return true when handled. The classic
//          shell keeps its built-in drop (same banners) and never calls the handler.

import type { LayoutDocument } from '../../schema/layoutTypes.ts';
import type { BindingScope } from '../../bindings/index.ts';
import type { Command } from '../store.ts';
import type { CanvasDropTarget } from '../Canvas.tsx';

// ── MotionStore (MARK C2) ───────────────────────────────────────────────────
let motionFactory: (() => unknown) | null = null;

/** Register the factory. Call once, at module load. */
export function provideMotionStore(factory: () => unknown): void {
  motionFactory = factory;
}
/** The editor calls this once per mount; null until MARK provides a factory. */
export function createProvidedMotionStore(): unknown | null {
  return motionFactory ? motionFactory() : null;
}

// ── field drop (ULTRON 5a.4) ────────────────────────────────────────────────
export interface FieldDropContext {
  path: string;
  target: CanvasDropTarget;
  doc: LayoutDocument;
  /** Scope for one layer from the latest engine data. */
  scopeFor(id: string | null): BindingScope;
  exec(cmd: Command | null): void;
  select(ids: string[]): void;
  setBanner(text: string | null): void;
}
export type FieldDropHandler = (ctx: FieldDropContext) => boolean;

let fieldDrop: FieldDropHandler | null = null;
export function setFieldDropHandler(handler: FieldDropHandler | null): void {
  fieldDrop = handler;
}
export function getFieldDropHandler(): FieldDropHandler | null {
  return fieldDrop;
}

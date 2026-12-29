// The canvas right-click menu: what it lists for a layer, and for the empty canvas.
// W0: moved as-is out of DesignerEditor.tsx (same labels, keys, order, test ids).

import type { LayoutDocument, LayoutElement } from '../../schema/layoutTypes.ts';
import type { MenuEntry } from '../CanvasMenu.tsx';
import type { DrawnShape } from '../ToolLayer.tsx';
import { type Command, type EditorState, editElements } from '../store.ts';
import { regroupTargets, reorderCmd } from '../ops.ts';
import { locate } from '../tree.ts';
import { copyLayers, pasteLayersCmd } from '../clipboard.ts';
import { acceptsImage, isFrame, removeFrameImageCmd } from '../imageOps.ts';
import { addShapeText, canHoldText, hasShapeText, isTextEditable, removeShapeText } from '../shapeText.ts';

export interface CanvasMenuTarget { id: string | null; clientX: number; clientY: number; point: { x: number; y: number } }

export interface CanvasMenuDeps {
  doc: LayoutDocument;
  /** The latest editor state (stRef.current), read when an item is clicked. */
  current(): EditorState;
  readOnly: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  exec(cmd: Command | null): void;
  select(ids: string[]): void;
  deleteSel(): void;
  duplicate(): void;
  group(): void;
  ungroup(): void;
  moveLayers(ids: string[], parentId: string | null, index: number | null): void;
  onLayerToggle(eid: string, key: 'hidden' | 'locked' | 'clipToBelow'): void;
  startAdjust(eid: string): void;
  startTextEdit(eid: string): void;
  setReplaceFor(id: string): void;
  setRightTab(t: 'inspect'): void;
  setBanner(text: string): void;
  setAttachMenu(m: { id: string; clientX: number; clientY: number }): void;
  /** Rename from the menu: Layers tab open, panels shown, rename that row. */
  requestRename(id: string): void;
  setImageBox(box: DrawnShape): void;
  setFitMode(v: boolean): void;
  setZoom(z: number): void;
}

export function canvasMenuItems(ctxMenu: CanvasMenuTarget | null, d: CanvasMenuDeps): MenuEntry[] {
  if (!ctxMenu) return [];
  const { doc, readOnly, exec, select, deleteSel } = d;
  const ctxEl: LayoutElement | null = ctxMenu.id ? locate(doc.elements, ctxMenu.id)?.el ?? null : null;
  const ctxRegroup = ctxEl ? regroupTargets(doc, ctxEl.id) : null;
  const cur = () => d.current();
  return ctxEl ? [
    { label: 'Copy', keys: 'Ctrl+C', onClick: () => { copyLayers(doc, cur().selected); } },
    { label: 'Cut', keys: 'Ctrl+X', disabled: readOnly, onClick: () => { if (copyLayers(doc, cur().selected)) deleteSel(); } },
    { label: 'Paste', keys: 'Ctrl+V', disabled: readOnly, onClick: () => { const r = pasteLayersCmd(cur().doc, cur().selected); if (r) { exec(r.cmd); select(r.newIds); } } },
    { label: 'Duplicate', keys: 'Ctrl+D / Ctrl+Alt+D', disabled: readOnly, onClick: d.duplicate },
    null,
    ...(acceptsImage(ctxEl) ? [
      { label: (ctxEl.imageFill?.src || ctxEl.src) ? 'Replace image…' : 'Put an image in this shape…', disabled: readOnly, onClick: () => d.setReplaceFor(ctxEl.id) },
      ...(isFrame(ctxEl) && ctxEl.imageFill?.src ? [
        { label: 'Reposition image', keys: 'C', disabled: readOnly, onClick: () => { d.startAdjust(ctxEl.id); } },
        { label: 'Remove image from frame', disabled: readOnly, onClick: () => exec(removeFrameImageCmd(cur().doc, ctxEl.id)) },
      ] : []),
      null,
    ] as MenuEntry[] : []),
    ...(isTextEditable(ctxEl) ? [
      { label: ctxEl.type === 'text' || hasShapeText(ctxEl) ? 'Edit text' : 'Add text inside', keys: 'Double-click', disabled: readOnly || !!ctxEl.locked, onClick: () => { d.startTextEdit(ctxEl.id); } },
      ...(canHoldText(ctxEl) && !hasShapeText(ctxEl) ? [{ label: 'Add text connected to data…', disabled: readOnly, onClick: () => { exec(editElements(cur().doc, [ctxEl.id], (el) => addShapeText(el), 'Add text')); select([ctxEl.id]); d.setRightTab('inspect'); d.setBanner('Text added. Under “Text inside” on the right, press “Connect to live data” to connect it, or drag a field from the Data tab onto the shape.'); } }] : []),
      ...(hasShapeText(ctxEl) ? [{ label: 'Remove text', disabled: readOnly, onClick: () => exec(editElements(cur().doc, [ctxEl.id], removeShapeText, 'Remove text')) }] : []),
      null,
    ] as MenuEntry[] : []),
    { label: 'Attach text…', title: 'Put ready-made text on this layer: its player or team, the event’s player, “DEAD”, “RECALLED”…', disabled: readOnly || !!ctxEl.locked, testId: 'ctx-attach-text', onClick: () => d.setAttachMenu({ id: ctxEl.id, clientX: ctxMenu.clientX, clientY: ctxMenu.clientY }) },
    null,
    { label: 'Bring to front', keys: ']', disabled: readOnly, onClick: () => exec(reorderCmd(cur().doc, ctxEl.id, 'front')) },
    { label: 'Bring forward', keys: 'Ctrl+]', disabled: readOnly, onClick: () => exec(reorderCmd(cur().doc, ctxEl.id, 1)) },
    { label: 'Send backward', keys: 'Ctrl+[', disabled: readOnly, onClick: () => exec(reorderCmd(cur().doc, ctxEl.id, -1)) },
    { label: 'Send to back', keys: '[', disabled: readOnly, onClick: () => exec(reorderCmd(cur().doc, ctxEl.id, 'back')) },
    null,
    { label: 'Group', keys: 'Ctrl+G', disabled: readOnly || !d.canGroup, onClick: d.group },
    { label: 'Ungroup', keys: 'Ctrl+Shift+G', disabled: readOnly || !d.canUngroup, onClick: d.ungroup },
    ...(ctxRegroup?.into ? [{ label: `Move into “${ctxRegroup.into.name}”`, disabled: readOnly, onClick: () => d.moveLayers(cur().selected.includes(ctxEl.id) ? cur().selected : [ctxEl.id], ctxRegroup.into!.id, null) }] : []),
    ...(ctxRegroup?.out ? [{ label: 'Move out of group', disabled: readOnly, onClick: () => d.moveLayers([ctxEl.id], ctxRegroup.out!.parentId, ctxRegroup.out!.index) }] : []),
    null,
    { label: ctxEl.locked ? 'Unlock' : 'Lock', keys: 'Ctrl+Shift+L', disabled: readOnly, onClick: () => d.onLayerToggle(ctxEl.id, 'locked') },
    { label: ctxEl.hidden ? 'Show' : 'Hide', keys: 'Ctrl+Shift+H', disabled: readOnly, onClick: () => d.onLayerToggle(ctxEl.id, 'hidden') },
    { label: 'Rename', keys: 'Ctrl+R', disabled: readOnly, onClick: () => { d.requestRename(ctxEl.id); } },
    null,
    { label: 'Delete', keys: 'Del', danger: true, disabled: readOnly, onClick: deleteSel },
  ] : [
    { label: 'Paste', keys: 'Ctrl+V', disabled: readOnly, onClick: () => { const r = pasteLayersCmd(cur().doc, cur().selected); if (r) { exec(r.cmd); select(r.newIds); } } },
    { label: 'Add an image here…', disabled: readOnly, onClick: () => d.setImageBox({ tool: 'image', x: ctxMenu.point.x, y: ctxMenu.point.y, w: 0, h: 0, clicked: true }) },
    null,
    { label: 'Select all', keys: 'Ctrl+A', onClick: () => select(cur().doc.elements.filter((e) => !e.locked && !e.hidden).map((e) => e.id)) },
    { label: 'Zoom to fit', keys: 'Shift+1', onClick: () => d.setFitMode(true) },
    { label: 'Zoom to 100 %', keys: 'Ctrl+0', onClick: () => { d.setFitMode(false); d.setZoom(1); } },
  ];
}

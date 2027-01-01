// /designer/:id — the Designer editor: the orchestrator.
//
// This file keeps the editor's STATE (document reducer, preview engines, zoom, dialogs,
// every handler) and composes the shell pieces in ./shell/:
//
//   TopBar      back · name · save status · undo/redo · LIVE|SIMULATION · zoom · preview · history · lock · publish
//   StepsBar    the guided steps (progress.ts)
//   LeftDock    Layers / Insert / Assets / Data / Graphics       CanvasArea: tool palette + canvas
//   RightDock   Inspector (or History)
//   BottomDock  Animate dock (rules | keyframes) + status bar (TestDock's sim controls)
//
//   Saving is manual: nothing is written until Save / Ctrl+S (or Publish / Lock, which save first).
//
// State: the document, selection and history live in ONE reducer
// (store.ts). The preview engines are separate: switching LIVE <-> SIMULATION
// only swaps which engine feeds the canvas; it never touches the document.
// LIVE uses the app's shared SocketManager socket (createAppTransport) — no
// extra realtime connection; SIMULATION is the real engine on scripted frames.
//
// Panels can read the editor through shell/DesignerContext.tsx (selector hooks) instead
// of props; the snapshot is published once per render, after it commits.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { LayoutDocument, LayoutElement, TimelineProp } from '../schema/layoutTypes.ts';
import { countElements, createEmptyLayout } from '../schema/layoutSchema.js';
import { layoutsApi, overlayUrl, apiErrorMessage, findThemeSlot, ConflictError, LockedError, type LayoutDefaults, type LayoutFull, type LayoutSummary } from '../api.ts';
import { useCustomThemes } from './ThemeAssign.tsx';
import { useOverlayEngine, useEngineEvent } from '../../overlayClient/react.ts';
import { createAppTransport } from '../../overlayClient/appTransport.ts';
import { createDirectTransport } from '../../overlayClient/transport.ts';
import { probeRelay, RELAY_ORIGIN } from '../../login/api.tsx';
import { layoutLiveTiers } from '../runtime/layoutTiers.ts';
import type { EngineEvent, EngineOptions } from '../../overlayClient/engineTypes.ts';
import { type Command, addElementsCmd, editElements, editorReducer, initEditor, removeElementsCmd, setDocFieldCmd } from './store.ts';
import { newId } from './ids.ts';
import { isTypingTarget } from './useEditorHotkeys.ts';
import { addAtCanvasCmd, duplicateCmd, groupCmd, insertionTarget, moveToParentCmd, nudgeCmd, patchCmd, reorderCmd, ungroupCmd } from './ops.ts';
import { absoluteOrigin, allIds, childrenOf, locate } from './tree.ts';
import { createSimulation, SIM_DEFAULT_TEAMS, SIM_ROUND_ID, SIM_TOURNAMENT_ID, type Simulation } from './simulation.ts';
import type { ClipPlayInfo } from '../renderer/LayoutRenderer.tsx';
import { canvasSampleEvent } from './scope.ts';
import { EMPTY_FEED, feedReducer, type FeedState } from '../bindings/index.ts';
import { checkPublish } from './publishChecks.ts';
import { designProgress, type StepId } from './progress.ts';
import { StepsBar } from './StepsBar.tsx';
import type { DrawTool, DrawnShape } from './ToolLayer.tsx';
import { createElement, type InsertKind } from './elementFactory.ts';
import { copyLayers, pasteLayersCmd } from './clipboard.ts';
import { ShortcutsPanel } from './ShortcutsPanel.tsx';
import { alignCmd, distributeCmd } from './align.ts';
import { cloneWithNewIds } from './ids.ts';
import { createPreviewStore } from '../renderer/useTimeline.ts';
import { toElementPath, type Anchor } from './pathTools.ts';
import { copyStyle, pasteStyle, hasCopiedStyle } from './StylePanels.tsx';
import { buildScope, resolveStyleValue } from '../bindings/index.ts';
import type { TimelineUiState } from './TimelinePanel.tsx';
import { QuickStart, guideSeen, markGuideSeen } from './Help.tsx';
import { anchorScrollDelta, clampZoom, wheelZoom } from './zoom.ts';
import { CACHE_KEYS, cached, invalidate } from '../requestCache.ts';
import { clipsOf, upsertKeyframe } from './timelineOps.ts';
import { scopeForElement } from './scope.ts';
import { useAccountLock } from './useAccountLock.ts';
import { AccountLockBar } from './AccountLockBar.tsx';
import { useFontLibrary } from './FontPicker.tsx';
import { ConflictDialog, PublishDialog, elementIdAtPath } from './dialogs.tsx';
import { exportLayoutFile } from './ImportThemeDialog.tsx';
import { useAutosave, type SavePatch } from './autosave.ts';
import { useEditorHotkeys } from './useEditorHotkeys.ts';
import { Btn } from './ui.tsx';
import { useAssetLibrary } from './useAssets.ts';
import { AssetPickerDialog } from './AssetLibrary.tsx';
import { SwatchContext } from './ColorPicker.tsx';
import { CanvasMenu } from './CanvasMenu.tsx';
import { LiveSourceBar } from './LiveSourceBar.tsx';
import { acceptsImage, createImageElement, isFrame, setLayerImageCmd, type AssetLike } from './imageOps.ts';
import { SHAPE_PRESETS, polygonFields, shapePreset } from './shapes.ts';
import { assetIdOf, assetRef } from '../renderer/assets.ts';
import type { CanvasDropTarget } from './Canvas.tsx';
import type { BindableProp, ImageFill } from '../schema/layoutTypes.ts';
import { CssImportDialog, type CssImportTab } from './CssImportDialog.tsx';
import { bindablePropsFor } from './Inspector.tsx';
import { InlineTextEditor } from './InlineTextEditor.tsx';
import { attachTextCmd, presetMenu, presetsFor } from './textPresets.ts';
import { disconnectText, hasShapeText, isTextEditable, setTypedText } from './shapeText.ts';
import { defaultPropFor, propLabel, valueKind } from '../bindings/compat.ts';
import { resolvePathDetailed } from '../bindings/index.ts';
// shell pieces (W0 split) and the shared contracts
import { TopBar } from './shell/TopBar.tsx';
import { LeftDock, type LeftTab } from './shell/LeftDock.tsx';
import { CanvasArea } from './shell/CanvasArea.tsx';
import { RightDock } from './shell/RightDock.tsx';
import { AnimateDock, StatusBar, type DockView } from './shell/BottomDock.tsx';
import { readSimPref, writeSimPref, SIM_LOG_MAX, type SimLogEntry } from './shell/TestDock.tsx';
import { PreviewOverlay, type PreviewMode } from './shell/PreviewOverlay.tsx';
import { ThemeSection } from './shell/ThemeSection.tsx';
import { FullMessage } from './shell/PanelBoundary.tsx';
import { LeaveDialog } from './shell/LeaveDialog.tsx';
import { canvasMenuItems } from './shell/canvasMenuItems.ts';
import { DesignerProvider, createDesignerStore, type DesignerActions, type DesignerSnapshot, type DesignerTab } from './shell/DesignerContext.tsx';
import { setNewShellFlag, useNewShell, useUiMode } from './shell/uiMode.ts';
// W1 new shell (only rendered when ss.designer.newShell is on)
import { NewTopBar } from './shell/NewTopBar.tsx';
import { StepRail, railOf } from './shell/StepRail.tsx';
import { AddDock } from './shell/AddDock.tsx';
import { ContextDock } from './shell/ContextDock.tsx';
import { NewBottomDock, ShellTestBar } from './shell/NewBottomDock.tsx';
import { MotionProvider, createMotionStore, useMotionValue, type MotionStore } from './motion/motionStore.ts';
import type { DesignerStep, SelectionInfo } from './shell/slots.ts';
import { createProvidedMotionStore, getFieldDropHandler } from './shell/hooks.ts';
import './shell/registerPanels.ts';
import { HistoryPanel } from './HistoryPanel.tsx';
import { Inspector } from './Inspector.tsx';
import { DataPanel } from './DataPanel.tsx';
import { AnimatePanel } from './AnimatePanel.tsx';

const EVENT_TYPES = new Set(['kill', 'elimination', 'milestone', 'recall', 'matchStart', 'matchEnd', 'rankChange', 'killsChange', 'knock', 'revive', 'playerDeath']);
const ZOOM_STEPS = [0.1, 0.15, 0.2, 0.25, 0.33, 0.4, 0.5, 0.6, 0.75, 1, 1.25, 1.5, 2, 3, 4];

/** Route entry: re-mount per layout id so /designer/a -> /designer/b starts clean. */
/** How long the document must stay still before the publish checks re-run. */
const CHECK_SETTLE_MS = 250;
/** `value`, but only after it has stopped changing for `ms` (the first value is used at once). */
function useSettledValue<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(settled, value)) return undefined;
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]); // eslint-disable-line react-hooks/exhaustive-deps
  return settled;
}

export default function DesignerEditorPage() {
  const { id = '' } = useParams<{ id: string }>();
  return <DesignerEditor key={id} id={id} />;
}

type LoadState = { kind: 'loading' } | { kind: 'ready' } | { kind: 'notFound' } | { kind: 'error'; message: string };

function DesignerEditor({ id }: { id: string }) {
  const navigate = useNavigate();
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [mode, setMode] = useState<PreviewMode>('sim');
  const [meta, setMeta] = useState<LayoutSummary | null>(null);
  const [st, dispatch] = useReducer(editorReducer, undefined, () => initEditor(createEmptyLayout() as LayoutDocument));
  const stRef = useRef(st);
  stRef.current = st;
  const [conflictRev, setConflictRev] = useState<number | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'inspect' | 'history'>('inspect');
  const [leftTab, setLeftTab] = useState<LeftTab>('layers');
  // W1: the new shell (ss.designer.newShell). Off = the classic layout, exactly as before.
  const newShell = useNewShell();
  const newShellRef = useRef(newShell);
  newShellRef.current = newShell;
  const [ctxTab, setCtxTab] = useState<DesignerTab>('style');
  const [activeStep, setActiveStep] = useState<DesignerStep>('design');
  // MARK's MotionStore (shell/hooks.ts), created once per editor; null until provided.
  // MARK's MotionStore (C2): one per editor, from his factory (shell/hooks.ts), else his createMotionStore.
  // The new shell's canvas, TestDock, Motion tab and timeline all read it; the classic shell keeps its own state.
  const [motion] = useState<MotionStore>(() => (createProvidedMotionStore() as MotionStore | null) ?? createMotionStore());
  const mOnAir = useMotionValue(motion.onAir);
  const mPlayTimelines = useMotionValue(motion.playTimelines);
  const mPreviewEvents = useMotionValue(motion.previewEvents);
  const mTlPreviewing = useMotionValue(motion.tlPreviewing);
  /** New shell: the keyframe timeline (Pro) is open, so record mode applies to canvas drags. */
  const newKeyframesOpenRef = useRef(false);
  const [cssOpen, setCssOpen] = useState(false);
  const [cssTab, setCssTab] = useState<CssImportTab | undefined>(undefined);
  const openCssImport = useCallback((tab?: CssImportTab) => { setCssTab(tab); setCssOpen(true); }, []);
  const assets = useAssetLibrary();
  // The frame whose picture is being repositioned on the canvas.
  const [adjustId, setAdjustId] = useState<string | null>(null);
  // The layer whose text is being typed on the canvas.
  const [textEditId, setTextEditId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ id: string | null; clientX: number; clientY: number; point: { x: number; y: number } } | null>(null);
  // "Attach text…" opens a second menu of ready-made labels for that layer, where the right-click menu was.
  const [attachMenu, setAttachMenu] = useState<{ id: string; clientX: number; clientY: number } | null>(null);
  // The Image tool drew a box and is waiting for a picture; "Replace image…" waits the same way for a layer.
  const [imageBox, setImageBox] = useState<DrawnShape | null>(null);
  const [replaceFor, setReplaceFor] = useState<string | null>(null);
  const [polygonShape, setPolygonShape] = useState('hexagon');
  const [nameEdit, setNameEdit] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const customThemes = useCustomThemes();
  const fontLibrary = useFontLibrary();
  // A failed theme load must never look like "no themes yet": every publish would then add a new theme.
  const knownThemes = customThemes.error ? null : customThemes.themes;
  const themeSlot = knownThemes ? findThemeSlot(knownThemes, id) : null;

  const locked = !!meta?.productionLocked;
  // The account lock (Auto Switcher + Designer): view-only while it covers the Designer.
  const accountLocked = useAccountLock().designerLocked;
  const readOnly = locked || accountLocked || load.kind !== 'ready';
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  // ── persistence ──────────────────────────────────────────────────────────
  const save = useCallback(async (expectedRev: number, patch: SavePatch) => {
    const res = await layoutsApi.save(id, expectedRev, patch);
    setMeta((m) => (m ? { ...m, ...summaryOf(res) } : m));
    invalidate(CACHE_KEYS.layouts); // the list page's cached copy is now out of date
    return res;
  }, [id]);

  const autosave = useAutosave({
    layoutId: load.kind === 'ready' ? id : null,
    initialRev: meta?.draftRev ?? null,
    doc: st.doc,
    version: st.version,
    save,
    onConflict: (rev) => { setConflictRev(rev); setConflictOpen(true); },
  });
  const ctl = autosave.controller;

  const applyServer = useCallback((full: LayoutFull) => {
    autosave.ignoreVersion(stRef.current.version + 1);
    dispatch({ type: 'load', doc: full.draft });
    setMeta(summaryOf(full));
  }, [autosave]);

  useEffect(() => {
    let alive = true;
    // ttl 0 = never served from cache, but two mounts in the same tick (dev StrictMode) share one request.
    cached(`layout:${id}`, () => layoutsApi.get(id), { ttlMs: 0 })
      .then((full) => {
        if (!alive) return;
        autosave.ignoreVersion(stRef.current.version + 1);
        dispatch({ type: 'load', doc: full.draft });
        setMeta(summaryOf(full));
        setMode(full.defaults?.tournamentId && full.defaults?.roundId ? 'live' : 'sim');
        setLoad({ kind: 'ready' });
      })
      .catch((err) => {
        if (!alive) return;
        const status = err?.response?.status;
        if (status === 404 || status === 403 || status === 400) setLoad({ kind: 'notFound' });
        else setLoad({ kind: 'error', message: apiErrorMessage(err, 'Could not load the layout') });
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // A 423 from autosave means someone locked it: reflect the server's truth.
  useEffect(() => {
    if (autosave.status !== 'locked') return;
    layoutsApi.get(id).then((full) => setMeta(summaryOf(full))).catch(() => {});
  }, [autosave.status, id]);

  // ── preview engines ──────────────────────────────────────────────────────
  const simRef = useRef<Simulation | null>(null);
  if (!simRef.current) simRef.current = createSimulation(undefined, { teamCount: readSimPref('teams', SIM_DEFAULT_TEAMS) });
  // Simulation: layers waiting for an event rest hidden (as OBS shows them), and every
  // animation a sample event starts is listed, with the row it played on.
  const [onAir, setOnAirState] = useState(() => readSimPref('onAir', 1) === 1);
  const setOnAir = useCallback((v: boolean) => { setOnAirState(v); writeSimPref('onAir', v ? 1 : 0); }, []);
  const [simLog, setSimLog] = useState<SimLogEntry[]>([]);
  const logSeq = useRef(0);
  const onClipPlay = useCallback((info: ClipPlayInfo) => {
    const at = Date.now();
    const why = info.clipName.split(' → ')[0];
    setSimLog((prev) => {
      // One line per moment: a part's pieces (a sweep's bar and its label) answer the same event
      // together — keep the part itself (the shortest name: "Eliminated sweep", not "… label").
      const same = prev.findIndex((p) => at - p.at < 400 && p.row === info.row && p.clipName.split(' → ')[0] === why);
      if (same >= 0) {
        if (info.elementName.length >= prev[same].elementName.length) return prev;
        const next = prev.slice();
        next[same] = { ...next[same], elementName: info.elementName, elementId: info.elementId, clipName: info.clipName };
        return next;
      }
      return [{ ...info, key: ++logSeq.current, at }, ...prev].slice(0, SIM_LOG_MAX);
    });
  }, []);
  const defaults = meta?.defaults;
  const liveReady = !!(defaults?.tournamentId && defaults?.roundId);
  // Preview-only: one pinned match, or null = follow the operator's selection (what a published overlay does).
  const [previewMatchId, setPreviewMatchId] = useState<string | null>(null);
  // LIVE preview goes through the local relay when it answers (one shared upstream
  // per round instead of a cloud socket per editor tab); the cloud is used only
  // when no desktop app is running. Probed once, before the engine is created.
  const [liveVia, setLiveVia] = useState<'probing' | 'relay' | 'cloud'>('probing');
  useEffect(() => {
    if (mode !== 'live' || liveVia !== 'probing') return;
    let alive = true;
    Promise.resolve()
      .then(() => probeRelay())
      .then((up) => up, () => false)
      .then((up) => { if (alive) setLiveVia(up ? 'relay' : 'cloud'); });
    return () => { alive = false; };
  }, [mode, liveVia]);
  // A hidden editor tab leaves the room: nobody is looking at the preview.
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const onVis = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  // Only the tiers the layout needs: positions only when it has a map / reads `location`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const liveTiersKey = useMemo(() => layoutLiveTiers(st.doc).join('+'), [st.doc.elements, st.doc.components]);
  const liveOptions = useMemo<EngineOptions | null>(() => (
    mode === 'live' && liveReady && pageVisible && liveVia !== 'probing'
      ? { tournamentId: defaults!.tournamentId!, roundId: defaults!.roundId!, matchId: previewMatchId, followSelected: !previewMatchId, view: null, tiers: liveTiersKey.split('+') as EngineOptions['tiers'] }
      : null
  ), [mode, liveReady, pageVisible, liveVia, defaults, previewMatchId, liveTiersKey]);
  const simOptions = useMemo<EngineOptions | null>(() => (
    mode === 'sim' ? { tournamentId: SIM_TOURNAMENT_ID, roundId: SIM_ROUND_ID, matchId: null, followSelected: true, view: null } : null
  ), [mode]);
  const makeLive = useCallback(
    () => (liveVia === 'relay' ? createDirectTransport(RELAY_ORIGIN, { client: 'designer' }) : createAppTransport()),
    [liveVia]
  );
  const makeSim = useCallback(() => simRef.current!.transport, []);
  const live = useOverlayEngine(liveOptions, makeLive);
  const sim = useOverlayEngine(simOptions, makeSim);
  const engineState = mode === 'live' ? live.state : sim.state;
  const engine = mode === 'live' ? live.engine : sim.engine;

  const [lastEvents, setLastEvents] = useState<Partial<Record<string, EngineEvent>>>({});
  const [feed, setFeed] = useState<FeedState>(EMPTY_FEED);
  useEngineEvent(engine, '*', (ev) => {
    if (EVENT_TYPES.has(ev.type)) setLastEvents((prev) => ({ ...prev, [ev.type]: ev }));
    setFeed((f) => feedReducer(f, ev));
  });
  useEffect(() => { setLastEvents({}); setFeed(EMPTY_FEED); }, [mode]);
  // The data a drop / a check resolves against, readable from stable callbacks.
  const dataRef = useRef({ state: engineState, lastEvents, feed });
  dataRef.current = { state: engineState, lastEvents, feed };
  const [previewEvents, setPreviewEvents] = useState(true);
  // Canvas tools (V select, A direct, P pen, N pencil, H hand, I eyedropper); Space = temporary hand.
  const [tool, setTool] = useState<DrawTool>('select');
  const [spaceHand, setSpaceHand] = useState(false);
  // Timeline dock: which clip is open, the playhead, record mode.
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [playTimelines, setPlayTimelines] = useState(true);
  const [tlUi, setTlUiState] = useState<TimelineUiState>({ clipId: null, playhead: 0, recording: false });
  const setTlUi = useCallback((patch: Partial<TimelineUiState>) => setTlUiState((s) => ({ ...s, ...patch })), []);
  const [tlPreviewing, setTlPreviewing] = useState(false);
  // The dock shows the same clips two ways: plain rules (Animate) or keyframes.
  const [dockView, setDockView] = useState<DockView>('animate');
  // Scrub / preview frames go straight to the previewed layer's DOM node: no React render per frame.
  const previewStore = useMemo(() => createPreviewStore(), []);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [panelsHidden, setPanelsHidden] = useState(false);
  const [rulersHidden, setRulersHidden] = useState(false);
  const [renameRequest, setRenameRequest] = useState<{ id: string; n: number } | null>(null);
  const keyframesOpen = timelineOpen && dockView === 'keyframes';
  const [guideOpen, setGuideOpen] = useState(() => !guideSeen());
  const closeGuide = useCallback(() => { markGuideSeen(); setGuideOpen(false); }, []);
  const tlRef = useRef({ tlUi, timelineOpen: keyframesOpen });
  tlRef.current = { tlUi, timelineOpen: keyframesOpen };
  const tlElementId = st.selected.length === 1 ? st.selected[0] : null;
  // Nothing is being previewed once the dock is closed.
  useEffect(() => { if (!timelineOpen) previewStore.set(null); }, [timelineOpen, previewStore]);
  const timelineScope = useMemo(
    () => scopeForElement(st.doc, tlElementId, engineState, lastEvents, feed),
    [st.doc, tlElementId, engineState, lastEvents, feed]
  );
  const sampleTeamId = engineState?.derived?.teams?.[0]?.teamId;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sample = useMemo(() => canvasSampleEvent(engineState), [sampleTeamId, mode]);

  // ── document commands ────────────────────────────────────────────────────
  const exec = useCallback((cmd: Command | null) => {
    if (!cmd || readOnlyRef.current) return;
    dispatch({ type: 'exec', cmd });
  }, []);
  const select = useCallback((ids: string[]) => dispatch({ type: 'select', ids }), []);
  const selectOne = useCallback((id: string) => dispatch({ type: 'select', ids: [id] }), []);

  const onGeometry = useCallback((changes: Array<{ id: string; patch: Partial<LayoutElement> }>, key: string) => {
    if (readOnlyRef.current) return;
    ctl?.hold(true);
    const byId = new Map(changes.map((c) => [c.id, c.patch]));
    const { tlUi: t, timelineOpen: open } = newShellRef.current
      ? { tlUi: motion.tlUi.get(), timelineOpen: newKeyframesOpenRef.current }
      : tlRef.current;
    const one = changes.length === 1 ? locate(stRef.current.doc.elements, changes[0].id)?.el : null;
    if (open && t.recording && t.clipId && one && clipsOf(one).some((c) => c.id === t.clipId)) {
      // Record mode: the gesture writes keyframes at the playhead instead of moving the base.
      const patch = changes[0].patch;
      exec(editElements(stRef.current.doc, [one.id], (el) => (Object.keys(patch) as Array<keyof LayoutElement>).reduce((acc, k) => {
        const prop = ({ x: 'x', y: 'y', w: 'w', h: 'h', rotation: 'rotation' } as Record<string, TimelineProp>)[k as string];
        return prop ? upsertKeyframe(acc, t.clipId!, prop, t.playhead, Number(patch[k])) : acc;
      }, el), 'Record keyframe', key));
      return;
    }
    exec(editElements(stRef.current.doc, Array.from(byId.keys()), (el) => ({ ...el, ...byId.get(el.id) }), 'Transform', key));
  }, [ctl, exec]);
  const onGestureEnd = useCallback(() => {
    dispatch({ type: 'endGesture' });
    ctl?.hold(false);
  }, [ctl]);
  /** Esc mid-drag: stop, and take back what the drag had already changed (it is one history step). */
  const onGestureCancel = useCallback((changed: boolean) => {
    dispatch({ type: 'endGesture' });
    ctl?.hold(false);
    if (changed) dispatch({ type: 'undo' });
  }, [ctl]);

  // ── images ───────────────────────────────────────────────────────────────
  /** Use an image: into the target layer when it can hold one (a frame, an image layer), else as a new layer. */
  const applyAsset = useCallback((asset: AssetLike, target: { id: string | null; point?: { x: number; y: number } }) => {
    if (readOnlyRef.current) return;
    const d = stRef.current.doc;
    const el = target.id ? locate(d.elements, target.id)?.el : null;
    if (el && acceptsImage(el) && !el.locked) {
      exec(setLayerImageCmd(d, el.id, assetRef(asset._id)));
      select([el.id]);
      return;
    }
    const img = createImageElement(d, asset, target.point);
    // Dropped at a point: into the group under it. Picked from the library: next to the selection.
    exec(addAtCanvasCmd(d, [img], target.point ? undefined : insertionTarget(d, stRef.current.selected)).cmd);
    select([img.id]);
  }, [exec, select]);

  const onDropFiles = useCallback(async (files: File[], target: CanvasDropTarget) => {
    if (readOnlyRef.current) return;
    if (!files.length) { setBanner('Only PNG, JPEG, WebP and SVG images can be dropped on the canvas.'); return; }
    setLeftTab('assets'); // upload progress and any error show there
    setPanelsHidden(false);
    const made = await assets.upload(files);
    made.forEach((a, i) => applyAsset(a, i === 0 ? target : { id: null, point: { x: target.point.x + i * 40, y: target.point.y + i * 40 } }));
    if (made.length < files.length) setBanner(`${files.length - made.length} of ${files.length} image${files.length === 1 ? '' : 's'} could not be uploaded. The reason is in the Assets tab.`);
  }, [assets, applyAsset]);

  // ── data ─────────────────────────────────────────────────────────────────
  /** Connect one property of a layer to a data field (formatter / fallback of an existing binding are kept). */
  const bindField = useCallback((eid: string, prop: BindableProp, path: string) => {
    if (readOnlyRef.current) return;
    exec(editElements(stRef.current.doc, [eid], (el) => ({ ...el, bind: { ...(el.bind || {}), [prop]: { ...(el.bind?.[prop] || {}), path } } }), `Bind ${prop}`));
    select([eid]);
  }, [exec, select]);

  /** A field dragged from the Data tab onto a layer: bind the property that fits what the field holds. */
  const onDropField = useCallback((path: string, target: CanvasDropTarget) => {
    if (readOnlyRef.current) return;
    const d = stRef.current.doc;
    // New shell: ULTRON's drop handler goes first (shell/hooks.ts); the classic shell never calls it.
    const hook = newShellRef.current ? getFieldDropHandler() : null;
    if (hook && hook({
      path, target, doc: d, exec, select, setBanner,
      scopeFor: (sid) => scopeForElement(stRef.current.doc, sid, dataRef.current.state, dataRef.current.lastEvents, dataRef.current.feed),
    })) return;
    const el = target.id ? locate(d.elements, target.id)?.el : null;
    if (!el) { setBanner('Drop the field on a layer to connect that layer to it.'); return; }
    const found = resolvePathDetailed(scopeForElement(d, el.id, dataRef.current.state, dataRef.current.lastEvents, dataRef.current.feed), path);
    const kind = valueKind(found.found ? found.value : undefined);
    const prop = defaultPropFor(bindablePropsFor(el.type), kind);
    if (!prop) { setBanner(`“${el.name || el.type}” has no property that ${path} can drive. Select the layer and use the Data section on the right to choose one.`); return; }
    bindField(el.id, prop, path);
    setBanner(`Connected ${propLabel(prop)} of “${el.name || el.type}” to ${path}.`);
  }, [bindField]);

  const onDropAsset = useCallback((assetId: string, target: CanvasDropTarget) => {
    const a = assets.assets?.find((x) => x._id === assetId);
    if (a) applyAsset(a, target);
  }, [assets.assets, applyAsset]);

  const onAdjustImage = useCallback((eid: string, fill: ImageFill, key: string) => {
    if (readOnlyRef.current) return;
    ctl?.hold(true);
    exec(editElements(stRef.current.doc, [eid], (el) => ({ ...el, imageFill: fill }), 'Reposition image', key));
  }, [ctl, exec]);
  const endAdjust = useCallback(() => { setAdjustId(null); dispatch({ type: 'endGesture' }); ctl?.hold(false); }, [ctl]);
  /** Start repositioning, if that layer is a frame with a picture in it. */
  const startAdjust = useCallback((eid: string | null | undefined) => {
    const el = eid ? locate(stRef.current.doc.elements, eid)?.el : null;
    if (el && isFrame(el) && el.imageFill?.src && !el.locked && !readOnlyRef.current) { select([el.id]); setTool('select'); setAdjustId(el.id); return true; }
    return false;
  }, [select]);

  // ── text on the canvas ────────────────────────────────────────────────────
  /** Open the on-canvas text editor on a text layer or a shape (a shape without text gets some). */
  const startTextEdit = useCallback((eid: string | null | undefined) => {
    const el = eid ? locate(stRef.current.doc.elements, eid)?.el : null;
    if (!el || el.locked || readOnlyRef.current || !isTextEditable(el)) return false;
    select([el.id]);
    setTool('select');
    setAdjustId(null);
    setTextEditId(el.id);
    return true;
  }, [select]);
  const endTextEdit = useCallback(() => setTextEditId(null), []);
  const commitText = useCallback((text: string) => {
    const eid = textEditId;
    setTextEditId(null);
    if (eid) exec(editElements(stRef.current.doc, [eid], (el) => setTypedText(el, text), 'Edit text'));
  }, [textEditId, exec]);
  // Another layer selected (or none): the editor closes (it keeps what was typed).
  useEffect(() => {
    if (textEditId && !(st.selected.length === 1 && st.selected[0] === textEditId)) setTextEditId(null);
  }, [st.selected, textEditId]);
  const textEditScope = useMemo(
    () => (textEditId ? scopeForElement(st.doc, textEditId, engineState, lastEvents, feed) : null),
    [st.doc, textEditId, engineState, lastEvents, feed]
  );

  const insert = useCallback((els: LayoutElement[], parentId: string | null, index: number | null = null) => {
    if (readOnlyRef.current || !els.length) return;
    exec(addElementsCmd(els, parentId, index));
    select(els.map((e) => e.id));
    setLeftTab('layers');
  }, [exec, select]);

  const insertBuiltin = useCallback((el: LayoutElement) => insert([el], null), [insert]);
  const onLayerToggle = useCallback((eid: string, key: 'hidden' | 'locked' | 'clipToBelow') => {
    const el = locate(stRef.current.doc.elements, eid)?.el;
    if (el) exec(patchCmd(stRef.current.doc, [eid], { [key]: el[key] ? undefined : true }, key === 'hidden' ? 'Toggle visibility' : key === 'locked' ? 'Toggle lock' : 'Clipping mask'));
  }, [exec]);
  const onLayerRename = useCallback((eid: string, name: string) => exec(patchCmd(stRef.current.doc, [eid], { name: name || undefined }, 'Rename')), [exec]);
  const onLayerDelete = useCallback((ids: string[]) => exec(removeElementsCmd(stRef.current.doc, ids)), [exec]);
  const onLayerReorder = useCallback((eid: string, move: 1 | -1) => exec(reorderCmd(stRef.current.doc, eid, move)), [exec]);

  const selected = st.selected;
  // Corner-pin handles on the canvas (Inspector → Transform); off again when the selection changes.
  const [distort, setDistort] = useState(false);
  const selectedKey = selected.join(',');
  useEffect(() => { setDistort(false); }, [selectedKey]);
  const deleteSel = useCallback(() => exec(removeElementsCmd(stRef.current.doc, stRef.current.selected)), [exec]);
  /** Move layers into / out of a group (Layers drag, right-click menu), keeping them where they are on screen. */
  const moveLayers = useCallback((ids: string[], parentId: string | null, index: number | null) => {
    if (readOnlyRef.current) return;
    const cmd = moveToParentCmd(stRef.current.doc, ids, parentId, index);
    if (cmd) { exec(cmd); select(ids); }
  }, [exec, select]);
  const duplicate = useCallback(() => {
    if (readOnlyRef.current) return;
    const r = duplicateCmd(stRef.current.doc, stRef.current.selected);
    if (r) { exec(r.cmd); select(r.newIds); }
  }, [exec, select]);
  const onLayerMoveToParent = useCallback((lid: string, pid: string | null, index: number | null) => moveLayers([lid], pid, index), [moveLayers]);
  const group = useCallback(() => {
    if (readOnlyRef.current) return;
    const r = groupCmd(stRef.current.doc, stRef.current.selected);
    if (r) { exec(r.cmd); select([r.groupId]); }
  }, [exec, select]);
  const ungroup = useCallback(() => {
    if (readOnlyRef.current || stRef.current.selected.length !== 1) return;
    const r = ungroupCmd(stRef.current.doc, stRef.current.selected[0]);
    if (r) { exec(r.cmd); select(r.childIds); }
  }, [exec, select]);

  const canGroup = useMemo(() => {
    if (selected.length < 2) return false;
    const parents = new Set(selected.map((sid) => locate(st.doc.elements, sid)?.parentId ?? '∅'));
    return parents.size === 1;
  }, [selected, st.doc.elements]);
  const canUngroup = selected.length === 1 && locate(st.doc.elements, selected[0])?.el.type === 'group';

  // ── zoom ─────────────────────────────────────────────────────────────────
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  const [fitMode, setFitMode] = useState(true);
  const [safeZones, setSafeZones] = useState(false);
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !fitMode) return;
    const fit = () => {
      const r = vp.getBoundingClientRect();
      const z = Math.min((r.width - 64) / st.doc.stage.width, (r.height - 64) / st.doc.stage.height);
      if (z > 0) setZoom(Math.max(0.05, Math.round(z * 1000) / 1000));
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(vp);
    return () => ro?.disconnect();
  }, [fitMode, st.doc.stage.width, st.doc.stage.height, load.kind]);
  // Wheel over the canvas zooms the CANVAS (toward the cursor) and nothing else:
  // the page neither scrolls nor browser-zooms (Ctrl+wheel / pinch). Shift+wheel pans sideways.
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const zoomAnchor = useRef<{ pointer: { x: number; y: number }; before: { left: number; top: number; zoom: number } } | null>(null);
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) { vp.scrollLeft += e.deltaY || e.deltaX; return; }
      const cur = zoomRef.current;
      const next = wheelZoom(cur, e.deltaY, { deltaMode: e.deltaMode, pinch: e.ctrlKey || e.metaKey });
      if (next === cur) return;
      const stage = vp.querySelector('[data-stage]')?.getBoundingClientRect();
      zoomAnchor.current = stage ? { pointer: { x: e.clientX, y: e.clientY }, before: { left: stage.left, top: stage.top, zoom: cur } } : null;
      zoomRef.current = next;
      setFitMode(false);
      setZoom(next);
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);
  // After the zoom has been laid out: scroll so the point under the cursor has not moved.
  useLayoutEffect(() => {
    const a = zoomAnchor.current;
    const vp = viewportRef.current;
    zoomAnchor.current = null;
    if (!a || !vp) return;
    const stage = vp.querySelector('[data-stage]')?.getBoundingClientRect();
    if (!stage) return;
    const { dx, dy } = anchorScrollDelta({ pointer: a.pointer, before: a.before, after: { left: stage.left, top: stage.top, zoom } });
    vp.scrollLeft += dx;
    vp.scrollTop += dy;
  }, [zoom]);
  /** Shift+2: fill the viewport with the selected layers (the whole stage when nothing is selected). */
  function zoomToSelection() {
    const vp = viewportRef.current;
    const d = stRef.current.doc;
    const boxes = stRef.current.selected
      .map((id) => { const loc = locate(d.elements, id); const o = absoluteOrigin(d.elements, id); return loc && o ? { x: o.x, y: o.y, w: loc.el.w, h: loc.el.h } : null; })
      .filter(Boolean) as Array<{ x: number; y: number; w: number; h: number }>;
    if (!vp || !boxes.length) { setFitMode(true); return; }
    const x0 = Math.min(...boxes.map((b) => b.x));
    const y0 = Math.min(...boxes.map((b) => b.y));
    const x1 = Math.max(...boxes.map((b) => b.x + b.w));
    const y1 = Math.max(...boxes.map((b) => b.y + b.h));
    const r = vp.getBoundingClientRect();
    const next = clampZoom(Math.min((r.width - 120) / Math.max(1, x1 - x0), (r.height - 120) / Math.max(1, y1 - y0)));
    setFitMode(false);
    setZoom(Math.round(next * 1000) / 1000);
    // once laid out at the new zoom, centre the selection
    requestAnimationFrame(() => {
      const stage = vp.querySelector('[data-stage]')?.getBoundingClientRect();
      if (!stage) return;
      vp.scrollLeft += stage.left + ((x0 + x1) / 2) * next - (r.left + r.width / 2);
      vp.scrollTop += stage.top + ((y0 + y1) / 2) * next - (r.top + r.height / 2);
    });
  }
  const stepZoom = (dir: 1 | -1) => {
    setFitMode(false);
    setZoom((z) => {
      const next = dir > 0 ? ZOOM_STEPS.find((s) => s > z + 0.001) : [...ZOOM_STEPS].reverse().find((s) => s < z - 0.001);
      return next ?? z;
    });
  };

  // ── hotkeys ──────────────────────────────────────────────────────────────
  useEditorHotkeys({
    deleteSelection: deleteSel,
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    save: () => { void ctl?.flush(); },
    duplicate,
    clearSelection: () => select([]),
    nudge: (dx, dy) => exec(nudgeCmd(stRef.current.doc, stRef.current.selected, dx, dy)),
    group,
    ungroup,
    selectAll: () => select(stRef.current.doc.elements.filter((e) => !e.locked && !e.hidden).map((e) => e.id)),
    setTool,
    setOpacity: (pct) => exec(editElements(stRef.current.doc, stRef.current.selected, (el) => { const next = { ...el }; if (pct >= 100) delete next.opacity; else next.opacity = pct / 100; return next; }, 'Opacity', `opacity:${stRef.current.selected.join(',')}`)),
    copy: () => { const n = copyLayers(stRef.current.doc, stRef.current.selected); if (n) setBanner(`Copied ${n} layer${n > 1 ? 's' : ''} — Ctrl+V pastes.`); },
    cut: () => { if (copyLayers(stRef.current.doc, stRef.current.selected)) deleteSel(); },
    paste: () => { const r = pasteLayersCmd(stRef.current.doc, stRef.current.selected); if (r) { exec(r.cmd); select(r.newIds); } },
    rename: () => { const id = stRef.current.selected[0]; if (id) { setLeftTab('layers'); setPanelsHidden(false); setRenameRequest((r) => ({ id, n: (r?.n ?? 0) + 1 })); } },
    reorder: (move) => { for (const id of stRef.current.selected) exec(reorderCmd(stRef.current.doc, id, move)); },
    align: (mode) => exec(alignCmd(stRef.current.doc, stRef.current.selected, mode, stRef.current.selected.length < 2)),
    distribute: (axis) => exec(distributeCmd(stRef.current.doc, stRef.current.selected, axis)),
    selectChildren: () => { const el = stRef.current.selected.length === 1 ? locate(stRef.current.doc.elements, stRef.current.selected[0])?.el : null; if (el?.children?.length) select(el.children.map((c) => c.id)); },
    selectParent: () => { const loc = stRef.current.selected.length ? locate(stRef.current.doc.elements, stRef.current.selected[0]) : null; if (loc?.parentId) select([loc.parentId]); },
    selectSibling: (dir) => {
      const d = stRef.current.doc;
      const loc = stRef.current.selected.length ? locate(d.elements, stRef.current.selected[0]) : null;
      const sibs = loc ? childrenOf(d.elements, loc.parentId) : d.elements;
      if (!sibs.length) return;
      // the list reads top-most first, so "next" walks down the stack
      const i = loc ? sibs.findIndex((e) => e.id === loc.el.id) : dir > 0 ? sibs.length : -1;
      select([sibs[(i - dir + sibs.length) % sibs.length].id]);
    },
    zoomFit: () => setFitMode(true),
    zoom100: () => { setFitMode(false); setZoom(1); },
    zoomStep: (dir) => stepZoom(dir),
    zoomSelection: () => zoomToSelection(),
    toggleRulers: () => setRulersHidden((v) => !v),
    togglePanels: () => setPanelsHidden((v) => !v),
    toggleHidden: () => { const ids = stRef.current.selected; const any = ids.some((id) => !locate(stRef.current.doc.elements, id)?.el.hidden); exec(patchCmd(stRef.current.doc, ids, { hidden: any ? true : undefined }, 'Toggle visibility')); },
    toggleLocked: () => { const ids = stRef.current.selected; const any = ids.some((id) => !locate(stRef.current.doc.elements, id)?.el.locked); exec(patchCmd(stRef.current.doc, ids, { locked: any ? true : undefined }, 'Toggle lock')); },
    showShortcuts: () => setShortcutsOpen(true),
    adjustImage: () => { if (stRef.current.selected.length === 1) startAdjust(stRef.current.selected[0]); },
    copyStyle: () => { const el = stRef.current.selected.length === 1 ? locate(stRef.current.doc.elements, stRef.current.selected[0])?.el : null; if (el) { copyStyle(el); setBanner('Style copied — Ctrl+Alt+V pastes it onto other layers.'); } },
    pasteStyle: () => { if (hasCopiedStyle()) exec(editElements(stRef.current.doc, stRef.current.selected, pasteStyle, 'Paste style')); },
    toggleGrid: () => setEditorMeta({ grid: { ...(stRef.current.doc.editor?.grid || { size: 20 }), show: !stRef.current.doc.editor?.grid?.show } }, 'Grid'),
  }, readOnly, load.kind === 'ready' && !publishOpen && !conflictOpen && !previewOpen && !shortcutsOpen && !guideOpen && !adjustId && !imageBox && !replaceFor && !cssOpen);

  // ── freeform tools ───────────────────────────────────────────────────────
  /** Guides / grid live in doc.editor (undoable, saved with the layout, ignored by OBS). */
  function setEditorMeta(patch: Partial<NonNullable<LayoutDocument['editor']>>, label: string) {
    const d = stRef.current.doc;
    exec(setDocFieldCmd(d, 'editor', { ...(d.editor || {}), ...patch }, label));
  }

  const onCreatePath = useCallback((anchors: Anchor[], closed: boolean) => {
    if (readOnlyRef.current) return;
    const d = stRef.current.doc;
    const fields = toElementPath(anchors, closed);
    const el: LayoutElement = {
      id: newId('path', allIds(d.elements)),
      type: 'path',
      name: closed ? 'Shape' : 'Path',
      ...fields,
      style: closed ? { fill: { ref: 'theme.colors.primary' }, stroke: '#ffffff', strokeWidth: 2 } : { stroke: '#ffffff', strokeWidth: 4 },
    };
    exec(addAtCanvasCmd(d, [el]).cmd);
    select([el.id]);
  }, [exec, select]);

  /** R / O / L / T: a shape tool finished a drag (or a click). */
  const onCreateShape = useCallback((shape: DrawnShape) => {
    if (readOnlyRef.current) return;
    const d = stRef.current.doc;
    // The Image tool only marks where the picture goes: the library opens next.
    if (shape.tool === 'image') { setImageBox(shape); return; }
    let el: LayoutElement;
    if (shape.tool === 'polygon') {
      const preset = shapePreset(polygonShape) || SHAPE_PRESETS[0];
      el = {
        id: newId('polygon', allIds(d.elements)), name: preset.label, x: shape.x, y: shape.y, w: shape.w, h: shape.h,
        ...polygonFields(preset.points(shape.w, shape.h), shape.w, shape.h),
        style: { fill: { ref: 'theme.colors.primary' } },
      } as LayoutElement;
    } else if (shape.tool === 'frame') {
      // A frame is a group that clips: what is put inside never shows past its edge.
      el = { id: newId('frame', allIds(d.elements)), type: 'group', name: 'Frame', x: shape.x, y: shape.y, w: shape.w, h: shape.h, mask: { shape: 'rect' }, children: [] };
    } else {
      const kind: InsertKind = shape.tool === 'ellipse' ? 'circle' : shape.tool === 'roundRect' ? 'rect' : shape.tool;
      el = createElement(kind, d);
      el.x = shape.x; el.y = shape.y; el.w = shape.w; el.h = shape.h;
      if (shape.tool === 'roundRect') { el.name = 'Rounded rectangle'; el.style = { ...(el.style || {}), radius: Math.max(4, Math.round(Math.min(shape.w, shape.h) * 0.18)) }; }
    }
    if (shape.rotation) el.rotation = shape.rotation;
    // Drawn over a template (any group): the new layer goes inside it.
    exec(addAtCanvasCmd(d, [el]).cmd);
    select([el.id]);
  }, [exec, select, polygonShape]);

  /** The Image tool's box got its picture: fitted inside a drawn box, or at its own size where the canvas was clicked. */
  const placeImageInBox = useCallback((asset: AssetLike, box: DrawnShape) => {
    const d = stRef.current.doc;
    const img = createImageElement(d, asset, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
    if (!box.clicked) {
      const k = Math.min(box.w / Math.max(1, asset.width || img.w), box.h / Math.max(1, asset.height || img.h));
      img.w = Math.max(1, Math.round((asset.width || img.w) * k));
      img.h = Math.max(1, Math.round((asset.height || img.h) * k));
      img.x = Math.round(box.x + (box.w - img.w) / 2);
      img.y = Math.round(box.y + (box.h - img.h) / 2);
    }
    exec(addAtCanvasCmd(d, [img]).cmd);
    select([img.id]);
  }, [exec, select]);

  /** Alt+drag: a copy stays behind (same place, just below in the stack); the drag moves the originals. */
  const onAltDuplicate = useCallback((ids: string[]) => {
    if (readOnlyRef.current) return;
    let d = stRef.current.doc;
    const cmds: Command[] = [];
    for (const id of ids) {
      const loc = locate(d.elements, id);
      if (!loc) continue;
      const [copy] = cloneWithNewIds([loc.el], d.elements);
      const index = childrenOf(d.elements, loc.parentId).findIndex((e) => e.id === id);
      const c = addElementsCmd([copy], loc.parentId, Math.max(0, index));
      d = c.apply(d);
      cmds.push(c);
    }
    if (cmds.length) exec({ label: 'Duplicate (Alt+drag)', apply: (x) => cmds.reduce((a, c) => c.apply(a), x), revert: (x) => cmds.reduceRight((a, c) => c.revert(a), x) });
  }, [exec]);

  const onPathEdit = useCallback((id: string, patch: Partial<LayoutElement>, key: string) => {
    if (readOnlyRef.current) return;
    ctl?.hold(true);
    exec(editElements(stRef.current.doc, [id], (el) => ({ ...el, ...patch }), 'Edit points', key));
  }, [ctl, exec]);

  /** Eyedropper: take the clicked layer's color (fill, or text color) onto the selection. */
  const onEyedrop = useCallback((sourceId: string) => {
    const d = stRef.current.doc;
    const src = locate(d.elements, sourceId)?.el;
    if (!src) return;
    const scope = buildScope(engineState, d, null, { sampleLocal: true });
    const pick = (v: unknown) => { const r = resolveStyleValue(v as any, scope); return typeof r === 'string' && r ? r : null; };
    const color = pick(src.type === 'text' ? src.style?.color : src.style?.fill) || pick(src.style?.color) || pick(src.style?.stroke);
    const targets = stRef.current.selected.filter((id) => id !== sourceId);
    if (!color) { setBanner('That layer has no solid color to pick.'); return; }
    if (!targets.length) { setBanner(`Picked ${color} — select the layer(s) to color first, then click with the eyedropper.`); return; }
    exec(editElements(d, targets, (el) => ({ ...el, style: { ...(el.style || {}), [el.type === 'text' ? 'color' : 'fill']: color } }), 'Eyedropper'));
    setBanner(`Applied ${color}.`);
  }, [engineState, exec]);

  // Space held = temporary hand tool; the hand drags the canvas viewport.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target) && !e.repeat) { setSpaceHand(true); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpaceHand(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);
  const handActive = tool === 'hand' || spaceHand;
  const onViewportPointerDown = (e: React.PointerEvent) => {
    if (!handActive || !viewportRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const vp = viewportRef.current;
    const start = { x: e.clientX, y: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop };
    const move = (ev: PointerEvent) => { vp.scrollLeft = start.sl - (ev.clientX - start.x); vp.scrollTop = start.st - (ev.clientY - start.y); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  };

  // ── layout-record actions ────────────────────────────────────────────────
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const rename = useCallback((name: string) => {
    setMeta((m) => (m ? { ...m, name } : m));
    ctl?.changeMeta({ name });
  }, [ctl]);
  const setDefaults = useCallback((patch: Partial<LayoutDefaults>) => {
    const m = metaRef.current;
    if (!m) return;
    const next = { ...m.defaults, ...patch };
    setMeta({ ...m, defaults: next });
    ctl?.changeMeta({ defaults: next });
  }, [ctl]);
  const openAnimate = useCallback(() => { setTimelineOpen(true); setDockView('animate'); }, []);
  const editKeyframes = useCallback((clipId: string) => { setTlUi({ clipId, playhead: 0 }); setDockView('keyframes'); }, [setTlUi]);

  const toggleLock = async () => {
    if (!meta) return;
    try {
      if (meta.productionLocked) {
        const s = await layoutsApi.unlock(id);
        invalidate(CACHE_KEYS.layouts);
        setMeta((m) => (m ? { ...m, ...s } : s));
        ctl?.resume(s.draftRev);
        setBanner(null);
      } else {
        await ctl?.flush();
        const s = await layoutsApi.lock(id);
        invalidate(CACHE_KEYS.layouts);
        setMeta((m) => (m ? { ...m, ...s } : s));
        ctl?.pause('locked');
      }
    } catch (err: any) {
      setBanner(apiErrorMessage(err, 'Lock change failed'));
    }
  };
  // Keep autosave paused while locked (e.g. locked on load).
  useEffect(() => { if (locked) ctl?.pause('locked'); }, [locked, ctl]);
  // Same for the account lock; once it is lifted (and the layout itself is not locked), saving works again.
  const accountPausedRef = useRef(false);
  useEffect(() => {
    if (!ctl) return;
    if (accountLocked) {
      ctl.pause('locked');
      accountPausedRef.current = true;
    } else if (accountPausedRef.current) {
      accountPausedRef.current = false;
      if (!locked && ctl.isPaused && ctl.status === 'locked') ctl.resume(ctl.rev);
    }
  }, [accountLocked, locked, ctl]);

  const createNewDraft = async () => {
    try {
      const copy = await layoutsApi.duplicate(id);
      invalidate(CACHE_KEYS.layouts);
      navigate(`/designer/${copy._id}`);
    } catch (err: any) {
      setBanner(apiErrorMessage(err, 'Could not create a draft copy'));
    }
  };

  const restore = async (rev: number) => {
    if (!ctl) return;
    // Restoring replaces the draft, so unsaved local edits are dropped, not saved first.
    const full = await layoutsApi.restore(id, rev, ctl.rev);
    applyServer(full);
    ctl.resume(full.draftRev, false);
    setBanner(`Revision ${rev} restored into the draft.`);
  };

  // ── conflict resolution ──────────────────────────────────────────────────
  const reloadServer = async () => {
    try {
      const full = await layoutsApi.get(id);
      applyServer(full);
      ctl?.resume(full.draftRev, false);
      setConflictOpen(false);
      setConflictRev(null);
    } catch (err: any) {
      setBanner(apiErrorMessage(err, 'Could not load the server version'));
    }
  };
  const keepMine = () => {
    ctl?.resume(conflictRev ?? ctl.rev, true);
    ctl?.change(stRef.current.doc); // make sure the whole current document is what gets written
    void ctl?.flush(); // the user chose to overwrite the other version: that is a save
    setConflictOpen(false);
    setConflictRev(null);
  };

  /** Download the layout as a theme file. The file is built from the SAVED draft, so unsaved edits are saved first. */
  const exportFile = async () => {
    if (!ctl || !meta) return;
    try {
      if (ctl.dirty && !readOnly) {
        await ctl.flush();
        if (ctl.dirty || ctl.status !== 'saved') { setBanner('Export needs the layout saved first — the save did not go through.'); return; }
      }
      setBanner(await exportLayoutFile({ _id: id, name: meta.name }));
    } catch (err: any) {
      setBanner(apiErrorMessage(err, 'Export failed'));
    }
  };

  const publish = async () => {
    if (!ctl) throw new Error('Not ready');
    const s = await layoutsApi.publish(id, ctl.rev);
    invalidate(CACHE_KEYS.layouts);
    invalidate(CACHE_KEYS.revisions(id));
    setMeta((m) => (m ? { ...m, ...s } : s));
    setHistoryKey((k) => k + 1);
    return { publishedRev: s.publishedRev };
  };
  const publishFlush = async () => {
    if (!ctl) return;
    await ctl.flush();
    if (ctl.status === 'conflict') throw new ConflictError(ctl.rev);
    if (ctl.status === 'locked') throw new LockedError();
    if (ctl.status === 'error') throw new Error('Save failed — check your connection and retry');
  };

  // The design's own colours, and the tournament's, offered as swatches in every colour picker.
  const themeColors = st.doc.theme?.colors;
  const tournamentPrimary = (engineState?.tournament as { primaryColor?: unknown } | null | undefined)?.primaryColor;
  const tournamentSecondary = (engineState?.tournament as { secondaryColor?: unknown } | null | undefined)?.secondaryColor;
  const swatches = useMemo(() => {
    const out = Object.entries((themeColors || {}) as Record<string, unknown>).filter(([, c]) => typeof c === 'string').map(([label, color]) => ({ label, color: color as string }));
    if (typeof tournamentPrimary === 'string' && tournamentPrimary) out.push({ label: 'Tournament primary', color: tournamentPrimary });
    if (typeof tournamentSecondary === 'string' && tournamentSecondary) out.push({ label: 'Tournament secondary', color: tournamentSecondary });
    // F1, new shell only: theme swatches carry their ref so a pick can write { ref } instead of the hex.
    if (newShell) return out.map((sw) => (themeColors && sw.label in (themeColors as object) ? { ...sw, ref: `theme.colors.${sw.label}` } : sw));
    return out;
  }, [themeColors, tournamentPrimary, tournamentSecondary, newShell]);
  // Browser Back with unsaved changes: one extra history entry absorbs it and the "unsaved changes" dialog opens instead.
  const guardDirty = (autosave.status === 'dirty' || autosave.status === 'error' || autosave.status === 'saving') && !locked;
  useEffect(() => {
    if (!guardDirty || typeof window === 'undefined' || typeof window.history?.pushState !== 'function') return;
    window.history.pushState({ ...(window.history.state || {}), designerGuard: true }, '');
    const onPop = () => {
      window.history.pushState({ ...(window.history.state || {}), designerGuard: true }, '');
      setLeaveOpen(true);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Saved (or leaving through the dialog): drop the extra entry if it is still the current one.
      if (window.history.state?.designerGuard) window.history.back();
    };
  }, [guardDirty]);

  // What the publish checks compare the design against (stable while nothing relevant changed).
  const assetList = assets.assets;
  const publishCheck = useMemo(
    () => ({ state: engineState, lastEvents, feed, assetIds: assetList ? new Set(assetList.map((a) => a._id)) : null }),
    [engineState, lastEvents, feed, assetList]
  );

  const reloadThemes = customThemes.reload;
  const documentExtra = useMemo(() => (knownThemes && meta ? (
    <ThemeSection
      key={themeSlot ? `${themeSlot.theme._id}:${themeSlot.slot.viewKey}` : 'none'}
      themes={knownThemes}
      layoutId={id}
      layoutName={meta.name}
      published={meta.publishedRev > 0}
      disabled={readOnly}
      onChanged={() => void reloadThemes()}
    />
  ) : null), [knownThemes, themeSlot, id, meta?.name, meta?.publishedRev, readOnly, reloadThemes]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── render ───────────────────────────────────────────────────────────────
  // Guided steps (progress.ts). The checks read the latest data through dataRef, so a
  // live tick does not re-run them; a document edit, a mode switch or the images list does.
  // The checks walk the whole tree, so they follow the document once it settles — not on every
  // drag frame or keystroke (a full check per frame made big designs feel heavy).
  const checkDoc = useSettledValue(st.doc, CHECK_SETTLE_MS);
  const stepReport = useMemo(
    () => checkPublish(checkDoc, { name: meta?.name || '', state: dataRef.current.state, lastEvents: dataRef.current.lastEvents, feed: dataRef.current.feed, assetIds: publishCheck.assetIds }),
    [checkDoc, meta?.name, mode, !!engineState, publishCheck.assetIds] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const steps = useMemo(() => designProgress({
    report: stepReport,
    stage: st.doc.stage,
    previewing: mode === 'sim' || liveReady,
    unsaved: autosave.status === 'dirty' || autosave.status === 'error',
    draftRev: ctl?.rev ?? meta?.draftRev ?? null,
    publishedRev: meta?.publishedRev ?? 0,
    publishedDraftRev: meta?.publishedDraftRev,
  }), [stepReport, st.doc.stage, mode, liveReady, autosave.status, ctl?.rev, meta?.draftRev, meta?.publishedRev, meta?.publishedDraftRev]);
  // One walk per document change, not two per render (engine ticks re-render the shell).
  const layerCounts = useMemo(() => {
    const all = flattenAll(st.doc.elements);
    return {
      animatedCount: all.filter((e) => (e.timeline?.clips.length || 0) > 0 || !!e.anim).length,
      boundCount: all.filter((e) => e.bind && Object.keys(e.bind).length > 0).length,
    };
  }, [st.doc.elements]);
  // ── shared context (shell/DesignerContext.tsx) ───────────────────────────
  // One snapshot per render; published after commit, so a panel reading it with a
  // selector re-renders only when its own slice changed (not on every engine tick).
  const ui = useUiMode();
  const newKeyframesOpen = ui.mode === 'pro' && timelineOpen && !panelsHidden;
  newKeyframesOpenRef.current = newKeyframesOpen;
  // New shell: nothing is being scrubbed once the timeline is closed (classic: the effect on timelineOpen above).
  useEffect(() => { if (!newKeyframesOpen) motion.previewStore.set(null); }, [newKeyframesOpen, motion]);
  const simControls = mode === 'sim' ? simRef.current?.controls ?? null : null;
  const ctxConnected = !!engineState?.status && engineState.status.socketConnected !== false && !engineState.status.error;
  const ctxPhase = engineState?.status?.phase || undefined;
  const ctxStale = engineState?.status?.staleForMs;
  const assetBase = meta?.assetBase || undefined;
  const snapshot = useMemo<DesignerSnapshot>(() => ({
    doc: st.doc, selection: st.selected, scope: timelineScope, engine, engineState, lastEvents, feed,
    sim: simControls, mode, readOnly, assets, assetBase, fontLibrary, uiMode: ui.mode,
    defaults: defaults ?? null, liveReady, connected: ctxConnected, phase: ctxPhase, staleForMs: ctxStale, previewMatchId,
    distort, documentExtra, newShell, activeStep, contextTab: ctxTab,
  }), [st.doc, st.selected, timelineScope, engine, engineState, lastEvents, feed, simControls, mode, readOnly, assets, assetBase, fontLibrary, ui.mode,
    defaults, liveReady, ctxConnected, ctxPhase, ctxStale, previewMatchId, distort, documentExtra, newShell, activeStep, ctxTab]);
  const [designerStore] = useState(() => createDesignerStore(snapshot));
  useLayoutEffect(() => { designerStore.set(snapshot); }, [designerStore, snapshot]);
  // Stable callbacks for the Inspector (request F2: inline arrows broke its memo every render).
  const editCssLayer = useCallback(() => openCssImport('layer'), [openCssImport]);
  const editCodeLayer = useCallback(() => openCssImport('code'), [openCssImport]);
  // Stable actions: one object for the editor's lifetime, calling the latest handlers.
  // Set after the early returns below (goToRailStep's enterStep); actions call it later.
  const enterStepRef = useRef<(step: DesignerStep) => void>(() => {});
  const actionImpl = {
    setMode, setDefaults, setPreviewMatchId, openCssImport, setDistort, setBanner,
    // New shell: Motion = the right dock's Motion tab; keyframes = the Pro timeline (switches to Pro).
    openMotion: () => { if (newShell) actionRef.current.openTab('motion'); else openAnimate(); },
    openKeyframes: (clipId: string) => {
      if (newShell) {
        // K6(c): the new shell's timeline (MARK's motion.timeline) runs on the MotionStore's tlUi.
        ui.setMode('pro'); setTimelineOpen(true); setPanelsHidden(false);
        motion.tlUi.set((t) => ({ ...t, clipId, playhead: 0 }));
        motion.dockView.set('keyframes');
        return;
      }
      setTimelineOpen(true); editKeyframes(clipId);
    },
    adjustImage: startAdjust, renameLayout: rename,
    openTab: (tab: DesignerTab) => {
      if (newShell) { enterStepRef.current(tab === 'style' ? 'design' : tab); return; }
      if (tab === 'style') setRightTab('inspect');
      else if (tab === 'data') { setLeftTab('dataPanel'); setPanelsHidden(false); }
      else openAnimate();
    },
  };
  const actionRef = useRef(actionImpl);
  actionRef.current = actionImpl;
  const [designerActions] = useState<DesignerActions>(() => ({
    dispatch,
    exec,
    select,
    getSnapshot: () => designerStore.get(),
    getDoc: () => stRef.current.doc,
    getScope: (eid) => { const d = dataRef.current; return scopeForElement(stRef.current.doc, eid, d.state, d.lastEvents, d.feed); },
    setMode: (m) => actionRef.current.setMode(m),
    setDefaults: (p) => actionRef.current.setDefaults(p),
    setPreviewMatchId: (m) => actionRef.current.setPreviewMatchId(m),
    openTab: (t) => actionRef.current.openTab(t),
    openMotion: () => actionRef.current.openMotion(),
    openKeyframes: (c) => actionRef.current.openKeyframes(c),
    openCssImport: (t) => actionRef.current.openCssImport(t),
    adjustImage: (eid) => actionRef.current.adjustImage(eid),
    setDistort: (v) => actionRef.current.setDistort(v),
    renameLayout: (n) => actionRef.current.renameLayout(n),
    setBanner: (t) => actionRef.current.setBanner(t),
    getMotionStore: <T,>() => motion as unknown as T,
    isNewShell: () => newShellRef.current,
  }));

  if (load.kind === 'notFound') {
    return <FullMessage title="Layout not found" body="It may have been deleted, or it belongs to another account." />;
  }
  if (load.kind === 'error') {
    return <FullMessage title="Could not load the layout" body={load.message} retry={() => window.location.reload()} />;
  }

  const phase = engineState?.status?.phase;
  const selEl = selected.length === 1 ? locate(st.doc.elements, selected[0])?.el : null;
  // Rename from a menu / Ctrl+R: the Layers tab opens and that row goes into rename.
  const requestRename = (rid: string) => { setLeftTab('layers'); setPanelsHidden(false); setRenameRequest((r) => ({ id: rid, n: (r?.n ?? 0) + 1 })); };
  const menuItems = canvasMenuItems(ctxMenu, {
    doc: st.doc, current: () => stRef.current, readOnly, canGroup, canUngroup,
    exec, select, deleteSel, duplicate, group, ungroup, moveLayers, onLayerToggle,
    startAdjust: (eid) => { startAdjust(eid); }, startTextEdit: (eid) => { startTextEdit(eid); },
    setReplaceFor, setRightTab, setBanner, setAttachMenu, requestRename, setImageBox, setFitMode, setZoom,
  });
  const { animatedCount, boundCount } = layerCounts;
  // Live = the socket is up and no error is being reported; anything else may be showing old values.
  const connected = !!engineState?.status && engineState.status.socketConnected !== false && !engineState.status.error;
  const dataLabel = mode === 'sim' ? 'Sample data' : !liveReady ? 'No round chosen' : connected ? 'Live' : 'Live data lost';
  const fitWidth = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    setFitMode(false);
    setZoom(clampZoom(Math.round(((vp.getBoundingClientRect().width - 64) / st.doc.stage.width) * 1000) / 1000));
  };
  const centerCanvas = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    vp.scrollLeft = (vp.scrollWidth - vp.clientWidth) / 2;
    vp.scrollTop = (vp.scrollHeight - vp.clientHeight) / 2;
  };
  const commitName = () => {
    const next = (nameEdit || '').trim().slice(0, 120);
    setNameEdit(null);
    if (next && meta && next !== meta.name) rename(next);
  };
  const elementCount = countElements(st.doc) as number;
  const status = autosave.status;
  const unsaved = status === 'dirty' || status === 'error';
  // Left dock props: the classic 5-tab dock and the new Add | Layers dock take the same ones.
  const leftDockProps: React.ComponentProps<typeof LeftDock> = {
    hidden: panelsHidden,
    leftTab: leftTab,
    setLeftTab: setLeftTab,
    doc: st.doc,
    selected: selected,
    selEl: selEl,
    readOnly: readOnly,
    engineState: engineState,
    scope: timelineScope,
    lastEvents: lastEvents,
    feed: feed,
    dataStatus: { mode, ready: liveReady, connected, phase: phase || undefined, staleForMs: engineState?.status?.staleForMs },
    onBind: bindField,
    setMode: setMode,
    assets: assets,
    applyAsset: applyAsset,
    insert: insert,
    insertBuiltin: insertBuiltin,
    openCssImport: openCssImport,
    onNote: setBanner,
    select: select,
    onLayerToggle: onLayerToggle,
    onLayerRename: onLayerRename,
    onLayerDelete: onLayerDelete,
    onLayerReorder: onLayerReorder,
    onLayerMoveToParent: onLayerMoveToParent,
    group: group,
    ungroup: ungroup,
    canGroup: canGroup,
    canUngroup: canUngroup,
    renameRequest: renameRequest,
  };
  // Right dock props: the classic Inspector / History, and the new context dock's fallbacks.
  const historyProps: React.ComponentProps<typeof RightDock>['history'] = {
    layoutId: id,
    draftRev: (ctl?.rev ?? meta?.draftRev) as number,
    disabled: readOnly,
    refreshKey: historyKey,
    onRestore: restore,
  };
  const inspectorProps: React.ComponentProps<typeof RightDock>['inspector'] = {
    doc: st.doc,
    selected,
    distort,
    onDistort: setDistort,
    state: engineState,
    lastEvents,
    feed,
    disabled: readOnly,
    exec,
    onSelect: select,
    onRename: rename,
    onDefaults: setDefaults,
    fontLibrary,
    onOpenAnimate: openAnimate,
    documentExtra,
    assets,
    onAdjustImage: startAdjust,
    onEditCssLayer: editCssLayer,
    onEditCodeLayer: editCodeLayer,
  };
  const animateProps: React.ComponentProps<typeof AnimatePanel> = {
    doc: st.doc,
    selectedId: selected.length === 1 ? selected[0] : null,
    disabled: readOnly,
    exec,
    scope: timelineScope,
    sim: mode === 'sim' ? simRef.current?.controls ?? null : null,
    onPreview: previewStore.set,
    onEditKeyframes: newShell ? designerActions.openKeyframes : editKeyframes,
  };
  // The classic Animate dock (rules | keyframes): the classic shell's bottom dock, and the new shell's Pro timeline until MARK registers one.
  const classicAnimateDock = (
  <AnimateDock
    dockView={dockView}
    setDockView={setDockView}
    clearPreview={() => previewStore.set(null)}
    readOnly={readOnly}
    openCssImport={openCssImport}
    onClose={() => setTimelineOpen(false)}
    animate={animateProps}
    timeline={{
      doc: st.doc,
      selectedId: selected.length === 1 ? selected[0] : null,
      disabled: readOnly,
      exec,
      scope: timelineScope,
      sim: mode === 'sim' ? simRef.current?.controls ?? null : null,
      ui: tlUi,
      setUi: setTlUi,
      onPreviewChange: setTlPreviewing,
      previewStore,
      onSelectLayer: selectOne,
    }}
  />
  );
  // The Data tab's panel: the classic left Data tab, and the new Data tab's fallback.
  const leftDockDataProps: React.ComponentProps<typeof DataPanel> = {
    doc: st.doc,
    selected: selEl ?? null,
    scope: timelineScope,
    state: engineState,
    lastEvents,
    feed,
    status: { mode, ready: liveReady, connected, phase: phase || undefined, staleForMs: engineState?.status?.staleForMs },
    disabled: readOnly,
    onBind: bindField,
    onSelect: select,
    onMode: setMode,
  };
  const openMotionTab = () => designerActions.openTab('motion');
  // What the context dock's appliesTo() sees.
  const selectionInfo: SelectionInfo = {
    kind: selected.length === 0 ? 'none' : selected.length === 1 ? 'single' : 'multi',
    types: new Set(selected.map((sid) => locate(st.doc.elements, sid)?.el.type).filter(Boolean) as string[]),
  };
  // New shell: 3 steps (Design → Link data → Animate). Each step shows only its own panels:
  // the left dock, the right dock's tab and the bottom bar all follow activeStep.
  const enterStep = (raw: DesignerStep) => {
    const step = railOf(raw);
    setActiveStep(step);
    setPanelsHidden(false);
    setRightTab('inspect');
    setCtxTab(step === 'design' ? 'style' : step);
    if (step === 'design') {
      if (raw === 'template' || !['insert', 'graphics', 'assets', 'layers'].includes(leftTab)) setLeftTab('insert');
    } else {
      // Drawing tools belong to Design; the other steps only pick boxes.
      setTool('select');
      setLeftTab(step === 'data' ? 'dataPanel' : 'layers');
    }
  };
  enterStepRef.current = enterStep;
  // After the last step: fix what blocks going on air first (save), else the Publish dialog.
  const finishSteps = () => {
    const open = steps.find((x) => x.id === 'save' && !x.done);
    if (open) goToStep(open.id);
    else if (!readOnly) setPublishOpen(true);
  };
  const goToRailStep = (step: DesignerStep) => {
    if (step === 'publish') { finishSteps(); return; }
    enterStep(step);
  };
  const goToStep = (id: StepId) => {
    if (id === 'start') setLeftTab('insert');
    else if (id === 'size') { select([]); setRightTab('inspect'); }
    else if (id === 'data') setLeftTab('dataPanel');
    else if (id === 'animate') setTimelineOpen(true);
    else if (id === 'preview') { if (mode === 'live' && !liveReady) setMode('sim'); else setPreviewOpen(true); }
    else if (id === 'save') void ctl?.flush();
    else if (!readOnly) setPublishOpen(true);
  };


  return (
    <DesignerProvider store={designerStore} actions={designerActions}>
    <MotionProvider store={motion}>
    <SwatchContext.Provider value={swatches}>
    <div className="flex h-screen flex-col overflow-hidden bg-neutral-950 text-slate-200" data-testid="designer-editor" data-shell={newShell ? 'new' : undefined}>
      {newShell ? (
        <NewTopBar
          ctl={ctl}
          meta={meta}
          loading={load.kind === 'loading'}
          locked={locked}
          accountLocked={accountLocked}
          readOnly={readOnly}
          status={status}
          unsaved={unsaved}
          conflictOpen={conflictOpen}
          onResolveConflict={() => setConflictOpen(true)}
          autosaveOn={autosave.auto}
          setAutosave={autosave.setAuto}
          nameEdit={nameEdit}
          setNameEdit={setNameEdit}
          commitName={commitName}
          canUndo={!!st.past.length}
          canRedo={!!st.future.length}
          onUndo={() => dispatch({ type: 'undo' })}
          onRedo={() => dispatch({ type: 'redo' })}
          uiMode={ui.mode}
          setUiMode={ui.setMode}
          zoom={zoom}
          setFitMode={setFitMode}
          setZoom={setZoom}
          stepZoom={stepZoom}
          fitWidth={fitWidth}
          centerCanvas={centerCanvas}
          editor={st.doc.editor}
          setEditorMeta={setEditorMeta}
          safeZones={safeZones}
          setSafeZones={setSafeZones}
          timelineOpen={timelineOpen}
          setTimelineOpen={setTimelineOpen}
          rightTab={rightTab}
          setRightTab={setRightTab}
          toggleLock={toggleLock}
          exportFile={exportFile}
          onClassic={() => setNewShellFlag(false)}
          onLeave={() => setLeaveOpen(true)}
          onGuide={() => setGuideOpen(true)}
          onShortcuts={() => setShortcutsOpen(true)}
          onPreview={() => setPreviewOpen(true)}
          onPublish={() => setPublishOpen(true)}
        />
      ) : (
      <TopBar
        ctl={ctl}
        meta={meta}
        loading={load.kind === 'loading'}
        locked={locked}
        accountLocked={accountLocked}
        readOnly={readOnly}
        themeSlot={themeSlot}
        status={status}
        unsaved={unsaved}
        conflictOpen={conflictOpen}
        onResolveConflict={() => setConflictOpen(true)}
        autosaveOn={autosave.auto}
        setAutosave={autosave.setAuto}
        nameEdit={nameEdit}
        setNameEdit={setNameEdit}
        commitName={commitName}
        canUndo={!!st.past.length}
        canRedo={!!st.future.length}
        onUndo={() => dispatch({ type: 'undo' })}
        onRedo={() => dispatch({ type: 'redo' })}
        mode={mode}
        setMode={setMode}
        connected={connected}
        liveReady={liveReady}
        dataLabel={dataLabel}
        boundCount={boundCount}
        animatedCount={animatedCount}
        zoom={zoom}
        fitMode={fitMode}
        setFitMode={setFitMode}
        setZoom={setZoom}
        stepZoom={stepZoom}
        fitWidth={fitWidth}
        centerCanvas={centerCanvas}
        editor={st.doc.editor}
        setEditorMeta={setEditorMeta}
        safeZones={safeZones}
        setSafeZones={setSafeZones}
        previewEvents={previewEvents}
        setPreviewEvents={setPreviewEvents}
        playTimelines={playTimelines}
        setPlayTimelines={setPlayTimelines}
        timelineOpen={timelineOpen}
        setTimelineOpen={setTimelineOpen}
        onLeave={() => setLeaveOpen(true)}
        onGuide={() => setGuideOpen(true)}
        onShortcuts={() => setShortcutsOpen(true)}
        onPreview={() => setPreviewOpen(true)}
        onPublish={() => setPublishOpen(true)}
        rightTab={rightTab}
        setRightTab={setRightTab}
        toggleLock={toggleLock}
        exportFile={exportFile}
      />
      )}

      {locked && (
        <div className="flex shrink-0 items-center gap-3 border-b border-sky-500/20 bg-sky-500/10 px-4 py-2 text-xs text-sky-100">
          <span>This layout is locked for production. Editing, publishing and deleting are blocked.</span>
          <Btn small onClick={createNewDraft}>Create new draft</Btn>
          <Btn small onClick={toggleLock}>Unlock</Btn>
        </div>
      )}
      {accountLocked && <AccountLockBar />}
      {newShell
        ? load.kind === 'ready' && meta && <StepRail steps={steps} active={activeStep} onStep={goToRailStep} onFinish={finishSteps} />
        : load.kind === 'ready' && meta && <StepsBar steps={steps} onStep={goToStep} />}
      {banner && (
        <div className="flex shrink-0 items-center gap-3 border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-100">
          <span>{banner}</span>
          <button type="button" className="ml-auto text-amber-200/70 hover:text-amber-100" onClick={() => setBanner(null)}>✕</button>
        </div>
      )}
      {!newShell && mode === 'live' && load.kind === 'ready' && meta && (
        <LiveSourceBar
          defaults={meta.defaults}
          onDefaults={setDefaults}
          matchId={previewMatchId}
          onMatch={setPreviewMatchId}
          phase={live.state?.status.phase}
          readOnly={readOnly}
        />
      )}

      <div className="flex min-h-0 flex-1">
        {newShell ? <AddDock {...leftDockProps} uiMode={ui.mode} step={railOf(activeStep)} /> : <LeftDock {...leftDockProps} />}

        <CanvasArea
          viewportRef={viewportRef}
          loading={load.kind === 'loading'}
          handActive={handActive}
          onViewportPointerDown={onViewportPointerDown}
          palette={{ tool, setTool, disabled: readOnly, polygonShape, setPolygonShape }}
          hidePalette={newShell && railOf(activeStep) !== 'design'}
          canvas={{
            doc: st.doc,
            selected,
            distort: distort && selected.length === 1,
            state: engineState,
            events: engine,
            previewEvents: newShell ? mPreviewEvents : previewEvents,
            sampleEvent: sample,
            assetBase: meta?.assetBase || undefined,
            zoom,
            showSafeZones: safeZones || !!st.doc.editor?.safeArea,
            margin: st.doc.editor?.margin,
            onGestureCancel,
            onContextMenu: setCtxMenu,
            onDropFiles: readOnly ? undefined : (files, target) => void onDropFiles(files, target),
            onDropAsset: readOnly ? undefined : onDropAsset,
            onDropField: readOnly ? undefined : onDropField,
            adjustId,
            onAdjustImage,
            onAdjustEnd: endAdjust,
            onSelect: select,
            onGeometry,
            onGestureEnd,
            playTimelines: newShell ? mPlayTimelines && !(newKeyframesOpen && mTlPreviewing) : playTimelines && !(keyframesOpen && tlPreviewing),
            onAir: mode === 'sim' && (newShell ? mOnAir : onAir),
            onClipPlay: mode === 'sim' ? (newShell ? motion.log.push : onClipPlay) : undefined,
            previewStore: newShell ? motion.previewStore : previewStore,
            hideRulers: rulersHidden,
            onCreateShape,
            onAltDuplicate,
            tool: readOnly ? 'select' : tool,
            docGuides: st.doc.editor?.guides || { v: [], h: [] },
            grid: st.doc.editor?.grid || {},
            onGuidesChange: (g) => setEditorMeta({ guides: g }, 'Guides'),
            onCreatePath,
            onPathEdit,
            onEyedrop,
            onElementDoubleClick: (id, o) => {
              // A frame with a picture: move the picture inside it (Alt+double-click types its text instead).
              // A drawn path without text: edit its points. Text layers and shapes: type on the canvas.
              if (!o?.alt && startAdjust(id)) return;
              const el = locate(st.doc.elements, id)?.el;
              if (el?.type === 'path' && !o?.alt && !hasShapeText(el)) { setTool('direct'); return; }
              startTextEdit(id);
            },
            overlay: textEditId && textEditScope ? (
              <InlineTextEditor
                doc={st.doc}
                id={textEditId}
                zoom={zoom}
                scope={textEditScope}
                onCommit={commitText}
                onCancel={endTextEdit}
                onDisconnect={(shown) => exec(editElements(stRef.current.doc, [textEditId], (el) => disconnectText(el, shown), 'Type own text'))}
                onRebind={(path) => exec(editElements(stRef.current.doc, [textEditId], (el) => ({ ...el, bind: { ...(el.bind || {}), text: { ...(el.bind?.text || {}), path } } }), 'Bind text'))}
              />
            ) : null,
            onToolExit: () => setTool('select'),
          }}
        />

        {newShell ? (
          <ContextDock
            hidden={panelsHidden}
            tab={ctxTab}
            setTab={(t) => enterStep(t === 'style' ? 'design' : t)}
            step={railOf(activeStep)}
            uiMode={ui.mode}
            setUiMode={ui.setMode}
            selection={selectionInfo}
            history={rightTab === 'history' && meta ? <HistoryPanel {...historyProps} publishedRev={meta.publishedRev} updatedAt={meta.updatedAt} /> : null}
            fallback={{
              style: meta ? <Inspector {...inspectorProps} onOpenAnimate={openMotionTab} name={meta.name} defaults={meta.defaults} assetBase={meta.assetBase || undefined} /> : null,
              data: <DataPanel {...leftDockDataProps} />,
              motion: load.kind === 'ready' ? <AnimatePanel {...animateProps} /> : null,
            }}
          />
        ) : (
        <RightDock
          hidden={panelsHidden}
          rightTab={rightTab}
          meta={meta}
          history={historyProps}
          inspector={inspectorProps}
        />
        )}
      </div>

      {!newShell && timelineOpen && !panelsHidden && load.kind === 'ready' && classicAnimateDock}

      {newShell ? (
        <NewBottomDock
          uiMode={ui.mode}
          step={railOf(activeStep)}
          timelineOpen={timelineOpen && !panelsHidden && load.kind === 'ready'}
          timelineFallback={classicAnimateDock}
          testFallback={(
            <ShellTestBar
              uiMode={ui.mode}
              mode={mode}
              dataLabel={dataLabel}
              boundCount={boundCount}
              connected={connected}
              liveReady={liveReady}
              zoom={zoom}
              stepZoom={stepZoom}
              setFitMode={setFitMode}
              selEl={selEl}
              selectedCount={selected.length}
              elementCount={elementCount}
              publishedRev={meta?.publishedRev}
              compact={railOf(activeStep) === 'design'}
            />
          )}
        />
      ) : (
      <StatusBar
        mode={mode}
        phase={phase}
        liveReady={liveReady}
        sim={simRef.current}
        onAir={onAir}
        setOnAir={setOnAir}
        simLog={simLog}
        clearSimLog={() => setSimLog([])}
        zoom={zoom}
        selEl={selEl}
        selectedCount={selected.length}
        elementCount={elementCount}
        publishedRev={meta?.publishedRev}
      />
      )}

      {ctxMenu && <CanvasMenu x={ctxMenu.clientX} y={ctxMenu.clientY} items={menuItems} onClose={() => setCtxMenu(null)} />}
      {attachMenu && (
        <CanvasMenu
          x={attachMenu.clientX}
          y={attachMenu.clientY}
          testId="attach-text-menu"
          items={presetMenu(presetsFor(st.doc, attachMenu.id), (preset) => {
            const r = attachTextCmd(stRef.current.doc, attachMenu.id, preset);
            if (r) { exec(r.cmd); select([r.selectId]); }
          })}
          onClose={() => setAttachMenu(null)}
        />
      )}
      {imageBox && (
        <AssetPickerDialog library={assets} title="Choose the image to place" onPick={(a) => placeImageInBox(a, imageBox)} onClose={() => setImageBox(null)} />
      )}
      {replaceFor && (
        <AssetPickerDialog
          library={assets}
          currentId={assetIdOf(locate(st.doc.elements, replaceFor)?.el.imageFill?.src) || assetIdOf(locate(st.doc.elements, replaceFor)?.el.src)}
          title="Choose the image"
          onPick={(a) => applyAsset(a, { id: replaceFor })}
          onClose={() => setReplaceFor(null)}
        />
      )}
      {guideOpen && load.kind === 'ready' && <QuickStart onClose={closeGuide} />}
      {shortcutsOpen && <ShortcutsPanel onClose={() => setShortcutsOpen(false)} />}
      {leaveOpen && (
        <LeaveDialog
          onStay={() => setLeaveOpen(false)}
          onLeave={() => navigate('/designer')}
          onSaveAndLeave={async () => { await ctl?.flush(); if (ctl && !ctl.dirty && ctl.status === 'saved') navigate('/designer'); else setLeaveOpen(false); }}
        />
      )}
      {conflictOpen && (
        <ConflictDialog
          mine={st.doc}
          loadServer={() => layoutsApi.get(id).then((f) => f.draft)}
          onReload={reloadServer}
          onKeepMine={keepMine}
          onKeepEditing={() => setConflictOpen(false)}
        />
      )}
      {publishOpen && meta && (
        <PublishDialog
          doc={st.doc}
          publicId={meta.publicId}
          publishedRev={meta.publishedRev}
          defaults={meta.defaults}
          layoutId={id}
          layoutName={meta.name}
          themes={knownThemes}
          onThemesChanged={() => void customThemes.reload()}
          flush={publishFlush}
          publish={publish}
          onClose={() => setPublishOpen(false)}
          onSelectPath={(p) => {
            const eid = elementIdAtPath(st.doc, p);
            if (eid) { select([eid]); setRightTab('inspect'); setPublishOpen(false); }
          }}
          check={publishCheck}
          onSelectElement={(eid) => { select([eid]); setRightTab('inspect'); setPanelsHidden(false); setPublishOpen(false); }}
        />
      )}
      {cssOpen && (
        <CssImportDialog
          doc={st.doc}
          selectedId={selected.length === 1 ? selected[0] : null}
          selected={selected}
          initialTab={cssTab}
          onInsert={insert}
          state={engineState}
          assetBase={meta?.assetBase || undefined}
          disabled={readOnly}
          exec={exec}
          onClose={() => setCssOpen(false)}
          onAssigned={() => { setTimelineOpen(true); setDockView('animate'); }}
        />
      )}
      {previewOpen && (
        <PreviewOverlay
          doc={st.doc}
          state={engineState}
          engine={engine}
          mode={mode}
          liveReady={liveReady}
          onMode={setMode}
          assetBase={meta?.assetBase || undefined}
          publishedUrl={meta && meta.publishedRev > 0 ? overlayUrl(meta.publicId, { t: meta.defaults.tournamentId, r: meta.defaults.roundId, mode: meta.defaults.matchMode }) : null}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
    </SwatchContext.Provider>
    </MotionProvider>
    </DesignerProvider>
  );
}

/** Every layer at every depth. */
function flattenAll(list: LayoutElement[], out: LayoutElement[] = []): LayoutElement[] {
  for (const el of list) { out.push(el); if (el.children) flattenAll(el.children, out); }
  return out;
}

function summaryOf(full: LayoutSummary & { draft?: unknown }): LayoutSummary {
  const { draft: _draft, ...rest } = full as LayoutFull;
  return rest;
}

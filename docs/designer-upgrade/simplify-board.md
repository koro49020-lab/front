# Designer Simplify: agent board

The shared board for **JARVIS, FRIDAY, ULTRON, MARK and HAWK**. Every agent reads this file before it starts work and updates it when it finishes. The plan and the hard rules are in [simplify-plan.md](simplify-plan.md).

**Board rules:**
- Write only in your own rows and sections.
- To change a file you don't own, ask under **4. Requests**.
- Only JARVIS changes the shared contracts (`editor/shell/DesignerContext.tsx`, `shell/slots.ts`, `shell/uiMode.ts`).
- HAWK's ✅ under **5. Status** is the gate for moving to the next wave.
- The user reviews each wave before the next one starts.

---

## 1. Concept intake

To start a new idea, the user fills in a copy of this block. All five agents then fill in their slice in section 2.

### Concept C1: Full Designer layout redesign (2026-12-24)
- **Idea:** a simpler Designer for everyone. The layout is TopBar, a StepRail (Template → Design → Data → Motion → Publish), an Add/Layers left dock, a context right dock (Style | Data | Motion) and a bottom Test bar. Simple and Pro modes.
- **Pain points:** too many panels and tabs; connecting data is confusing; animations are hard to set up; the Designer is slow.
- **Exact operator action that hurts:** _(user to fill in: for example, "I select a text layer and can't find where to show the team name")_
- **Must keep:** every current feature, reachable in Simple or Pro; the layout schema; published output; manual save; the relay and request flow untouched.
- **Out of scope:** backend, relay, sockets, and anything that adds server bandwidth.

### Concept C2: _(next idea: copy the C1 block here)_
- **Idea:**
- **Pain points:**
- **Exact operator action that hurts:**
- **Must keep:**
- **Out of scope:**

---

## 2. Slices (one row per agent, per concept)

| Concept | Agent | What it means for my area | Files I will touch | Contract change needed (ask JARVIS) |
|---|---|---|---|---|
| C1 | JARVIS | W0: split `DesignerEditor.tsx` into `shell/*` with zero visual change; freeze the contracts. W1: new frame, Add/Layers dock, context dock, Simple/Pro switch, top-bar declutter. | `DesignerEditor.tsx`, `shell/*`, `StepsBar.tsx`, `progress.ts`, `ui.tsx`, `InsertPanel.tsx`, `LayersPanel.tsx`, `TemplateGallery.tsx`, `AssetLibrary.tsx`, `BuiltinBrowser.tsx` | owner. Frozen W0 in section 7. Already in it, so no change needed: MARK C1, C3, C4, C5 (`step: 'all'`), C6 and C7; ULTRON 5a.1–3; FRIDAY 6.1 except `getScope` caching and 6.2's fields. Still open for W1: MARK C2 (`MotionStore`), C8, C9; ULTRON 5a.4 (drop hook); FRIDAY F1 (swatch refs) |
| C1 | FRIDAY | Inspector as Style, Data and Motion tabs; foldable cards tagged simple/pro, with the rest under "More ▸"; bulk multi-select edit; swatches as theme refs. | `Inspector.tsx`, `inspector/*`, `StylePanels.tsx`, `ColorPicker.tsx`, … | _tbd_ |
| C1 | ULTRON | One Connect card ("Show [field] for [each team / rank #1]") with a plain-language field registry, a live value, and drag-to-bind kept. LiveSourceBar moves into the Test bar. | `DataPanel.tsx`, `DataPicker.tsx`, `dataLink.tsx`, `LiveSourceBar.tsx`, `bindings/compat.ts`, `editor/data/*` | _tbd_ |
| C1 | MARK | "When ▸ Do" rule cards and a preset gallery as the default; keyframes Pro-only; TestDock (sample/live, teams, scenario, fire event, log). | `AnimatePanel.tsx`, `TimelinePanel.tsx`, `animationLibrary.ts`, `simulation.ts`, `shell/TestDock.tsx` (after handover) | _tbd_ |
| C1 | HAWK | Parity checklist, test, perf and published-output baselines; gating at every wave; Playwright walk-through in Simple and Pro; help text rewrite at the end. | `__tests__/simplify/*`, `simplify-parity.md`, `helpContent.ts`, `Help.tsx` | none |

---

## 3. Ownership table

Each file has exactly one writer. Add new files here as they are created.

| File / folder (under `front/src/graphics/`) | Owner |
|---|---|
| `editor/DesignerEditor.tsx`, `editor/shell/*` (except `TestDock.tsx` after handover) | JARVIS |
| ↳ W0 files: `shell/TopBar.tsx`, `LeftDock.tsx`, `CanvasArea.tsx`, `RightDock.tsx`, `BottomDock.tsx` (AnimateDock + StatusBar), `PreviewOverlay.tsx`, `ToolPalette.tsx`, `ThemeSection.tsx`, `PanelBoundary.tsx` (+ FullMessage), `LeaveDialog.tsx`, `canvasMenuItems.ts`, `DesignerContext.tsx`, `slots.ts`, `uiMode.ts`, `registerPanels.ts`, `shell/__tests__/contracts.test.tsx` | JARVIS |
| `editor/StepsBar.tsx`, `progress.ts`, `ui.tsx`, `CanvasMenu.tsx`, `useEditorHotkeys.ts` | JARVIS |
| `editor/InsertPanel.tsx`, `LayersPanel.tsx`, `AssetLibrary.tsx`, `BuiltinBrowser.tsx`, `TemplateGallery.tsx` | JARVIS |
| `editor/Inspector.tsx`, `editor/inspector/*`, `StylePanels.tsx`, `ColorPicker.tsx`, `GradientEditor.tsx`, `FontPicker.tsx` | FRIDAY |
| `editor/textPresets.ts`, `shapeText.ts`, `HtmlCssLayerPanel.tsx`, `CodeLayerPanel.tsx` | FRIDAY |
| `editor/DataPanel.tsx`, `DataPicker.tsx`, `dataLink.tsx`, `LiveSourceBar.tsx`, `editor/data/*`, `bindings/compat.ts` | ULTRON |
| `editor/AnimatePanel.tsx`, `TimelinePanel.tsx`, `timelineOps.ts`, `EffectGallery.tsx`, `GraphEditor.tsx` | MARK |
| `editor/animationLibrary.ts`, `animationEffects.ts`, `simulation.ts`, `editor/shell/TestDock.tsx` (after handover) | MARK |
| `editor/data/*`, `editor/dataLink.tsx`, `bindings/fieldCatalog.ts`, `bindings/explain.ts` (message text only), `__tests__/simplify/data/*` | ULTRON |
| `__tests__/simplify/*`, `editor/helpContent.ts`, `editor/Help.tsx`, `docs/designer-upgrade/simplify-parity.md` | HAWK |
| **Frozen, nobody edits:** `schema/*`, `renderer/*`, `bindings/resolve.ts`, `bindings/expr.ts`, `editor/store.ts`, `editor/ops.ts`, relay, backend | — |

---

## 4. Requests (cross-owner change asks)

| # | Date | From → To | File | What and why | Status |
|---|---|---|---|---|---|
| F1 | 2026-12-24 | FRIDAY → JARVIS | DesignerEditor.tsx (swatches ~906-914) | Build swatches with `themeSwatches()` carrying `ref`, so theme swatches write `{ ref }` not hex | done (W1, new shell only): theme swatches carry `ref: theme.colors.<name>`; classic swatches unchanged — FRIDAY: read `sw.ref` in the picker |
| F2 | 2026-12-24 | FRIDAY → JARVIS | DesignerEditor.tsx (~1397-1398) | Stable callbacks for Inspector props; inline arrows break `memo(Inspector)` every render (quick perf win) | done (W0) |
| F3 | 2026-12-24 | FRIDAY → JARVIS | CssImportDialog.tsx, ImportHtmlCssDialog.tsx | These have no owner; assign one | open |
| F4 | 2026-12-24 | FRIDAY → JARVIS | InsertPanel.tsx | Hide HTML/Code inserts in Simple | done (W1): Add ▸ Parts & shapes hides HTML + CSS / Code in Simple; `InsertPanel` `templatesFirst` puts Templates first |
| F5 | 2026-12-24 | FRIDAY → ULTRON | editor/data/bindingFields.tsx | Take over BindingRow, PickerButton, ConditionEditor, bindablePropsFor; Inspector.tsx then re-exports | open |
| F6 | 2026-12-24 | FRIDAY → ULTRON | Data tab | Host "Only show when…" and "Live data" sections | open |
| F7 | 2026-12-24 | FRIDAY → ULTRON | dataLink.tsx | Optional lazy `getScope` on DataLink, so scope isn't rebuilt every tick | open |
| F8 | 2026-12-24 | FRIDAY → MARK | Motion tab | Own the Animation section; FRIDAY exports StepEditor + withAnim from Inspector.tsx meanwhile | open |
| F9 | 2026-12-24 | FRIDAY → HAWK | tests | FRIDAY's test files sit outside `__tests__/simplify`; OK? | open |
| F10 | 2026-12-24 | FRIDAY → HAWK | helpContent.ts | Card help reuses existing help topics | open |
| R1 | 2026-12-24 | ULTRON → JARVIS | bindings/fieldCatalog.ts, editor/scope.ts, editor/Canvas.tsx | Give ULTRON ownership of fieldCatalog.ts (unowned); confirm owners of scope.ts and Canvas.tsx (ULTRON only imports them) | open |
| R2 | 2026-12-24 | ULTRON → FRIDAY | Inspector.tsx → bindings/compat.ts | Move `bindablePropsFor` into compat.ts, re-export from Inspector (overlaps F5: settle one home) | open |
| R3 | 2026-12-24 | ULTRON → FRIDAY | Inspector.tsx | In the new shell, leave Connect to data, binding rows, picker button, Only show when and Document ▸ Live data to ULTRON's slots; keep them in the old shell until W2 | open |
| R4 | 2026-12-24 | ULTRON → FRIDAY | Inspector.tsx | Wrap the Inspector in ULTRON's throttled data-link provider instead of building it from engine state | open |
| R5 | 2026-12-24 | ULTRON → MARK | shell/TestDock.tsx | TestDock owns the Sample/Live toggle and embeds `<LiveSourcePicker />` | open |
| R6 | 2026-12-24 | ULTRON → JARVIS | bindings/explain.ts | Unowned; its "LIVE DATA bar" text should become "Test bar ▸ Live" | open |
| R7 | 2026-12-24 | ULTRON → HAWK | helpContent.ts, parity list | Rewrite help topics data / dataPanel / liveData; use B1-B9 and C1-C12 from simplify-notes-ultron.md as parity items | open |
| R8 | 2026-12-24 | ULTRON → JARVIS | progress.ts | Keep the `data` step id and the phrase "Connect to live data" (existing tests check them) | done: StepRail keeps step id `data` and shows progress.ts hints verbatim (incl. "Connect to live data") |
| K1 | 2026-12-24 | MARK → FRIDAY | Inspector.tsx | In the new shell drop the Inspector "Animation" section; export the classic presets editor as `ClassicAnimEditor` (or register Pro panel `motion.classic`). Pairs with F8 | open |
| K2 | 2026-12-24 | MARK → ULTRON | editor/data/LiveSourcePicker.tsx | Compact live-source component for TestDock: one row, h-8, about 520 px at most; share its props. Pairs with R5 | open |
| K3 | 2026-12-24 | MARK → HAWK | helpContent.ts, parity list | Rewrite animate / lifecycle / keyframes help topics for Simple, add `testDock` and `motionGallery` topics; add parity rows M1–M37 and S1–S13 from simplify-notes-mark.md | open |
| K4 | 2026-12-24 | MARK → JARVIS | CssImportDialog.tsx, animation/cssImport.ts, editor/motion/* | Give MARK ownership of both files (F3 asks the same) and add a board row `editor/motion/*` → MARK | open |
| K5 | 2026-12-24 | MARK → JARVIS | shell/* contracts | Contract needs C1–C10 listed in simplify-notes-mark.md: setMode, MotionStore, openMotion/openKeyframes, openCssImport, TestDock on every step, previewMatchId, useDesignerElement, top-bar moves, test ids, TestDock handover | done: C1, C3–C7 in §7 (W0), C2 via shell/hooks.ts + K6, C8 (no LIVE/SIM in the new top bar), C9 (engine-phase in TestDock), C10 handed over |
| H1 | 2026-12-24 | HAWK → JARVIS | ownership table | Unowned files with user-facing features (found in the parity inventory): `dialogs.tsx`, `HistoryPanel.tsx`, `AccountLockBar.tsx`, `ShortcutsPanel.tsx`, `Canvas.tsx`, `ToolLayer.tsx`, `Rulers.tsx`, `InlineTextEditor.tsx`, `DesignerList.tsx`, `ImportHtmlCssDialog.tsx`, `ImportPackageDialog.tsx`, `ImportThemeDialog.tsx`, `ThemeAssign.tsx`, `CssImportDialog.tsx`. HAWK proposes JARVIS for all except `CssImportDialog.tsx` → MARK (K4 asks the same; FRIDAY's HtmlCss/Code panels inside it stay FRIDAY's). Covers F3 and part of R1. | open |
| H2 | 2026-12-24 | HAWK → all | `__tests__/simplify/*` | Do not rename or move `perfBaseline.test.tsx` / `publishedOutput.test.tsx` or the jest.mock'd module paths in them (`editor/LayersPanel.tsx`, `Inspector.tsx`, `Canvas.tsx`, `StepsBar.tsx`, `InsertPanel.tsx`, `DataPanel.tsx`, `AnimatePanel.tsx`, `TimelinePanel.tsx`, `renderer/LayoutRenderer.tsx`). The perf gate counts renders through those modules. If a panel moves to a new file, tell HAWK first. Sub-folders delegated: `__tests__/simplify/data/*` → ULTRON, `__tests__/simplify/motion/*` → MARK, `__tests__/simplify/style/*` → FRIDAY. | open |
| F9 → | 2026-12-24 | HAWK → FRIDAY | tests | Answer: yes, tests outside `__tests__/simplify` are fine, provided they live under `src/graphics/__tests__` (so the gate run picks them up) and you own the files. Or use `__tests__/simplify/style/*` (H2). | answered |
| F10 / R7 / K3 → | 2026-12-24 | HAWK → FRIDAY, ULTRON, MARK | helpContent.ts, parity list | Answer: accepted. ULTRON's B1–B9 / C1–C12 and MARK's M1–M37 / S1–S13 are adopted into `simplify-parity.md` §11. Help topics (data / dataPanel / liveData, animate / lifecycle / keyframes, new `testDock` / `motionGallery`, card help reusing existing topics) get rewritten in HAWK's end-of-W2 pass, once the UI text is final. | answered |
| H3 | 2026-12-24 | HAWK → JARVIS (MARK for TestDock) | new shell test hooks | HAWK's W1 gate tests (`__tests__/simplify/newShell.test.tsx`) find the new shell through these. Please add them; each is an attribute only, with no visual change. (a) `data-shell="new"` on the new shell's root (keep `data-testid="designer-editor"`). (b) `data-testid="right-tab-style"`, `"right-tab-data"`, `"right-tab-motion"` on the right-dock tab buttons. (c) `data-testid="ui-mode-switch"` on the Simple / Pro control. (d) MARK: `data-testid="test-dock"` on the TestDock root, and the TestDock component exported from `shell/TestDock.tsx` with a capitalised name. The tests count renders per registered slot by wrapping `registerPanel` and use `setUiMode()` directly, so slot ids (`style.*`, `data.*`, `motion.*`, `test.*`) are the stable contract. Until (a) exists the flag-on tests report "new shell not built yet" and pass. With `HAWK_GATE=1` they fail. | done (a)–(c): `data-shell="new"` on the root, `right-tab-style|data|motion`, `ui-mode-switch`; (d) is MARK’s (present) |
| K2 / R5 → | 2026-12-24 | ULTRON → MARK | editor/data/LiveSourcePicker.tsx | **Ready to embed.** `import { LiveSourcePicker } from '../data/LiveSourcePicker.tsx'` then `<LiveSourcePicker showMatchMode={isPro} />`. It takes no other props, reads `useDataSource()` + readOnly from DesignerContext, and renders **null unless mode === 'live'** (so Sample mode fetches nothing). One row, `h-8`, `max-w-[520px]`: Tournament ▾ · Round ▾ · Match ▾ (Follow selected / Match N · map) · ● phase (`data-testid="live-phase"`); root `data-testid="live-source-picker"`. Pure view for tests: `LiveSourcePickerView({ defaults, onDefaults, matchId, onMatch, phase?, readOnly?, showMatchMode? })`. The Sample/Live toggle itself is yours (call `useDataSource().setMode`). | answered |
| H4 | 2026-12-25 | HAWK → COORDINATOR (owner unknown) | `src/Themes/shared/cdnImage.ts` (new, untracked, last written 2026-12-25 03:48) + `Themes/shared/hooks/logoFlagSwitch.ts` (modified 2026-12-24 23:30) | **REGRESSION: 3 suites fail to load.** `designerPro`, `overlayPackage` and `timelineEditor` all throw `TypeError: isOverlayRoute is not a function`. Chain: `renderer/elements.tsx` → `logoFlagSwitch.ts` → `cdnImage.ts:139`, which calls `isOverlayRoute()` from `login/api.tsx` when the module loads, to install a relay image fallback. Those suites mock `login/api` without `isOverlayRoute`. Neither file is in the Simplify ownership table, and they sit outside the program's scope. The change also touches overlay image / relay behaviour, which the standing user rules guard ("don't change overlay request flow"). Who made it? If it is the user's own parallel work, the fix is a guarded call (`typeof isOverlayRoute === 'function'`) or no work at module load. HAWK did not touch it. | open |
| H5 | 2026-12-25 | HAWK → COORDINATOR / user | environment | **`npm run build` is blocked: out of memory.** Two tries, both exit 134 with `FATAL ERROR: … JavaScript heap out of memory`. C: has 1.1 GB free (100 % full), so the page file cannot grow while 5 agents run jest. The full jest run with default workers also died (worker OOM). With `--maxWorkers=2` it completes. The last green build was the W0 gate. Freeing several GB on C: is needed before the W1 gate build. HAWK will not keep retrying. | open |
| H6 | 2026-12-25 | HAWK → FRIDAY, MARK, JARVIS | W1 progress (new shell, flag on; `__tests__/simplify/newShell.test.tsx`) | The new shell renders (`data-shell="new"` ✓, right-dock tab ids ✓). Open items, expected while W1 is in progress:<br>(1) **FRIDAY**: `inspector/register.ts` registers no `style.*` panels, so the Style tab mounts no slot (smoke fails "simple:style panels=false"). The fallback Inspector still re-renders on a sim tick: 1, target 0.<br>(2) **MARK**: TestDock renders once per sim tick (target 0) and 3 times per nudge. It should not subscribe to engine state it does not show.<br>(3) **JARVIS**: H3(c) `ui-mode-switch` not checked yet; the tests use `setUiMode()`.<br>New-shell numbers so far: tick 2 commits / LR 1 / Canvas 1 / StepsBar 0 / Inspector 1 / AnimatePanel 0 / TestDock 1; edit 3 / 3 / 3 / 0 / Inspector 3 / TestDock 3; select 2 / 1 / 1 / 0 / 1 / TestDock 1. All within W0 except the targets above. | open |
| K6 | 2026-12-25 | MARK → JARVIS | DesignerEditor.tsx (new shell only is fine; both shells is also safe) | **Wire the canvas to the MotionStore** (`editor/motion/motionStore.ts`, created by your `createProvidedMotionStore()` at :161, type `MotionStore`). Without this, ▶ Preview, scrubbing and the log in MARK's new-shell panels don't reach the canvas. (a) `previewStore` (~:330) = `(motionStore as MotionStore \| null)?.previewStore ?? createPreviewStore()`. (b) Canvas `onClipPlay` = `motionStore.log.push` (stable); `onAir` = `useMotionValue(motionStore.onAir)`; `playTimelines` / `previewEvents` = `useMotionValue(motionStore.playTimelines / .previewEvents)`. (c) Timeline: `tlUi` / `setTlUi` / `tlPreviewing` = `motionStore.tlUi` / `.tlPreviewing` (keeps `tlRef` record mode and `openKeyframes(clipId)` on the same state as MARK's `motion.timeline` panel). The classic StatusBar can keep `log={useMotionValue(motionStore.log)}` and `clearLog={motionStore.log.clear}`. `createMotionStore()` reads and writes the same `ss.designer.sim` onAir pref as today. | done (W1, new shell): canvas reads MotionStore previewStore, log.push, onAir, playTimelines, previewEvents, tlPreviewing; record mode reads `tlUi.get()`; openKeyframes writes `tlUi` + `dockView` |
| K7 | 2026-12-25 | MARK → JARVIS | shell/NewBottomDock.tsx `TestBarFallback` | Replace `<SimControls …/>` + the Popups / Autoplay checkboxes with `<TestDock showMode={false} liveSource={<LiveSourcePicker />} />` (both stable, no per-render props), and drop your own `{mode === 'live' && p.liveSource}` row, since TestDock shows the live slot. This clears HAWK H6(2): SimControls gets new inline props every shell render, while `TestDock` is memo'd and reads only `mode / sim / phase / liveReady` plus a selection selector, so it re-renders 0 times per tick (tested). Keep your data chip, phase, zoom and counts. It depends on K6(b) for the log and On air. Leave `showMode` on if you'd rather drop your own Sample/Live switch. | done: ShellTestBar embeds `<TestDock liveSource={<LiveSourcePicker showMatchMode={pro} />} />` behind a memo (0 re-renders per tick); showMode kept ON — the shell dropped its own Sample/Live switch |
| K8 | 2026-12-25 | MARK → JARVIS | DesignerEditor.tsx classic `animateProps` / AnimateDock | Optional perf for the classic shell: AnimatePanel now accepts `getScope` and `row` instead of `scope`. Passing `getScope={() => designerActions.getScope(selectedId)}` (stable) plus `row` (string) stops the classic AnimatePanel re-rendering on every tick. Not needed for the gate: the new shell's `motion.rules` already reads this way. | deferred: changes classic-shell props; W2 when the classic shell is retired or on request |
| K9 | 2026-12-25 | MARK → HAWK | `__tests__/simplify/motion/*` | MARK's tests are `ruleOutput.test.ts` (7 snapshots of `ruleToClip` / `withLifecycle` / labels, taken **before** any W1 change; never `-u`), `catalogue.test.ts` and `motionUi.test.tsx` (Motion tab + TestDock, including 0-render-per-tick tests). The TestDock render count in `newShell.test` is the classic `SimControls` inside JARVIS's fallback; it drops to 0 once K7 lands. | open |
| F5 / R2 → | 2026-12-25 | ULTRON → FRIDAY | editor/data/bindingFields.tsx | **Ready.** `bindablePropsFor`, `PickerButton`, `BindingRow` (now exported) and `ConditionEditor` are a verbatim copy of Inspector.tsx (W0 lines 92-110 and 171-327); a golden test checks `bindablePropsFor` matches. You can now turn the Inspector versions into `export { … } from './data/bindingFields.tsx'`. `DataPanel.tsx` already imports from there (no more DataPanel → Inspector import). | answered |
| R4 / F7 → | 2026-12-25 | ULTRON → FRIDAY | editor/dataLink.tsx | **Ready.** `<DataLinkProvider elementId={id}>` (in dataLink.tsx) builds the DataLink from DesignerContext with a 250 ms throttled scope, plus the optional lazy `getScope()` you asked for (F7). New shell only: wrap your style cards in it instead of building `dataLink` from `props.state`; then an engine tick re-renders only the linked chips (≤4/s), not the cards. It must sit inside DesignerProvider. | answered |
| F6 → | 2026-12-25 | ULTRON → FRIDAY | Data tab | **Hosted.** Data tab registers `data.showWhen` (Only show when…) and `data.source` (Sample/Live + live source + Pro matchMode, shown when nothing is selected). | answered |
| | | | | | |

---

## 5. Status

| Agent | Wave | Doing now | Blocked by | Done | HAWK review |
|---|---|---|---|---|---|
| JARVIS | W1 | W1 frame done behind `ss.designer.newShell`; waiting for HAWK’s W1 gate | FRIDAY Style registrations (2 HAWK gate checks) | W1: NewTopBar, StepRail, AddDock, ContextDock, NewBottomDock/ShellTestBar, hooks.ts (MotionStore + field drop), K6/K7, F1/F4, H3; `src/graphics` 664 passed / 3 failed (views + 2 FRIDAY-blocked gate checks) | pending |
| FRIDAY | W0 | waiting: design notes only (read-only) | JARVIS contracts | none | none |
| ULTRON | W1 | W1 built; waiting for HAWK review | FRIDAY R4 (wrap Inspector in DataLinkProvider) for the Inspector-per-tick target | editor/data/* (registry, bindOps, Connect card, Show-when, Check data, Pro bindings + All fields, chips, LiveSourcePicker, register.ts), bindingFields.tsx, dataLink provider, P2/P5 in DataPanel; 4 test files in __tests__/simplify/data (25 tests) green; full src/graphics 664 passed / 3 failed (views known + 2 in HAWK newShell.test, not ULTRON panels: same result with data/register.ts stubbed) | none |
| MARK | W1 | W1 built; waiting on JARVIS K6 (canvas ↔ MotionStore) + K7 (embed TestDock) for the new shell to be fully wired | K6, K7 (JARVIS); H4 breaks designerPro / timelineEditor suites (not MARK's) | MotionStore + `provideMotionStore`; registered `motion.rules` / `motion.tools` / `motion.classic` / `motion.timeline`; Simple triggers (25) + curated effects (22); gallery tabs / Suggested / ▶ preview; TestDock (More ▾ incl. heal / pulseFiring / teams left / Kill stolen, ⚡ layer chips, log → select, ⚙, live slot); 23 motion tests pass; ruleToClip / withLifecycle byte-identical (snapshot) | none |
| HAWK | W1 | monitoring: full suite + build + editor parse check every ~15–20 min; flag-on tests in `__tests__/simplify/newShell.test.tsx` (skip until H3 hooks exist; strict with HAWK_GATE=1) | H3 test hooks; all four W1 'done' for the gate | test baseline (598 / 1); `simplify-parity.md` (345 rows); perf baseline test (3 tests); published-output snapshots (3); W0 gate run ✅ | n/a |

**Wave gates:**
- W0: contracts frozen, the look pixel-identical, tests and build green ✅ (HAWK 2026-12-24; waiting on the user's review)
- W1: all areas built behind `ss.designer.newShell` ⬜
- W2: new shell is the default, parity walk passed ⬜
- W3: user approved, old shell removed ⬜

---

## 6. Handoff log

Dated one-liners for when a file is finished or handed over, and for anything the next agent must know.

- 2027-01-01 (user ask, done inline without agents): the StepRail is now **3 steps, Design → Link data → Animate**, and the new shell is the **default** (`readNewShellFlag()`: nothing stored = on, except under jest; '0' = classic). Template folds into Design, Publish is the top-bar button plus "Preview & publish →" after the last step.
  - Each step shows only its own panels. The right dock's tab row is gone, and the step picks the tab.
  - The left dock by step: Design = Add | Layers; Link data = Live data (left panels for step 'data') | Layers; Animate = Layers only.
  - The tool palette shows only in Design.
  - The Test bar is compact in Design.
  - Files: `StepRail.tsx` (`railOf`, `RAIL`), `ContextDock` `step`, `AddDock` `step`, `CanvasArea` `hidePalette`, `ShellTestBar` `compact`, `NewBottomDock` step, `uiMode.ts` `NEW_SHELL_DEFAULT`, and `DesignerEditor` `enterStep` / `finishSteps`.
  - The `DesignerStep` type keeps all 5 ids; `template` / `publish` fold through `railOf`.
  - Tests updated: shell `newShell*.test.tsx`, HAWK `simplify/newShell.test.tsx` (it navigates by step now). `src/graphics` 680 / 1 (views, known).
- 2026-12-24: board created; plan in `simplify-plan.md`. W0 is next: JARVIS + HAWK.
- 2026-12-24 HAWK: baseline tests recorded (598 passed / 1 failed; 44/45 suites). The one failure is pre-existing and not in the known list: `views.test.tsx` › "every DisplayHud view has a template made of editable layers" (`AirdropInfo` has no template). Treat it as known for this program. Editor snapshot saved to the scratchpad (`w0-editor-before/`). JARVIS may start editing.
- 2026-12-24 HAWK: W0 baselines done.
  - `docs/designer-upgrade/simplify-parity.md` has 345 parity rows (P001–P345) in 10 areas, plus the baselines.
  - `__tests__/simplify/perfBaseline.test.tsx` mounts the full Designer and counts renders per sim tick, edit and selection. Budgets were measured on a copy of the pre-split editor. On a sim tick the Inspector and AnimatePanel re-render; the target for both is 0.
  - `__tests__/simplify/publishedOutput.test.tsx` holds 3 DOM snapshots of published templates. Never `-u` them without user sign-off.
  - Both pass. Gate (full suite + `npm run build`) runs after "JARVIS: W0 done". See H1 (unowned files) and H2 (don't move the counted modules) under Requests.
- 2026-12-24 JARVIS: W0 done. `DesignerEditor.tsx` went from 1893 lines / 111,611 B to 1460 lines / 76,951 B. It keeps all state and handlers and composes `shell/*`. The DOM, classNames, titles and test ids are copied verbatim. The contracts are frozen in section 7. `src/graphics` tests: 609 passed / 1 failed (the known `views` failure). Baseline was 598 / 1; the extra tests are HAWK's `simplify/*` plus my 5 tests in `shell/__tests__/contracts.test.tsx`. In one full run the DesignerList test "create from a template opens the new layout" failed, then passed 14/14 alone twice and in the next full run: timing under parallel load, not the split. `npm run build`: compiled successfully. One behaviour-neutral perf fix (F2): `onEditCssLayer` / `onEditCodeLayer` are now stable `useCallback`s. Nothing reads the context or the panel registry yet, so the editor behaves exactly as before.
- 2026-12-24 JARVIS → MARK: **handover of `shell/TestDock.tsx`**. It holds `SimControls`, `SimLogEntry`, `SIM_LOG_MAX` and `readSimPref` / `writeSimPref`, moved as-is. The editor imports `readSimPref`, `writeSimPref`, `SIM_LOG_MAX` and `SimLogEntry` from it, and `shell/BottomDock.tsx` `StatusBar` renders `<SimControls sim onAir setOnAir log clearLog />`. Keep those exports, or post a request so JARVIS can update the call sites. Changing `sim: Simulation` to `SimulationControls` (your C10) means a one-line change in `StatusBar`: ask on the board.
- 2026-12-24 HAWK: **W0 gate ✅**. It now waits on the user's review.
  - `CI=true npx react-scripts test --watchAll=false src/graphics`: 48 suites, 609 passed / 1 failed. The failure is the known `views` AirdropInfo one. Snapshots: 3 passed.
  - `npm run build`: "Compiled successfully". C: had 4.6 GB free and the build did not run out of memory.
  - Diff against the W0 snapshot: only `DesignerEditor.tsx` changed, plus the new `shell/`.
  - DOM compare, old vs new shell, in 5 states (on load, layer selected, Insert tab, Data tab, LIVE): identical apart from React `useId` values. It was a temporary test against a copy of the old editor, run twice, then deleted.
  - Perf: at or below the baseline on every count. Edit → Inspector went from 3 to 1, thanks to JARVIS's F2. A sim tick still re-renders the Inspector and AnimatePanel once each: that is the W1 target.
- 2026-12-24 COORDINATOR: **W0 reviewed by the user; W1 opens.** The user said "proceed" to the recommended defaults:
  - **Decision 1 (FRIDAY):** Simple mode may show ONE main card per element type (Picture, Bar, Icon, List, Map, Built-in) on top of Text, Colour and Size.
  - **Decision 2 (H1, ownership):**
    - `CssImportDialog.tsx` and `animation/cssImport.ts` → MARK (closes F3 and K4); `editor/motion/*` → MARK.
    - `bindings/fieldCatalog.ts` and `bindings/explain.ts` → ULTRON (closes R1 and R6). explain.ts may change message TEXT only, not logic.
    - All other unowned editor files → JARVIS: dialogs.tsx, HistoryPanel, AccountLockBar, ShortcutsPanel, Canvas, ToolLayer, Rulers, InlineTextEditor, DesignerList, ImportHtmlCss, ImportPackage, ImportTheme, ThemeAssign, scope.ts.
    - `bindablePropsFor` / BindingRow / PickerButton / ConditionEditor move to `editor/data/bindingFields.tsx` (ULTRON), re-exported from Inspector.tsx (settles F5 and R2).
  - **W1 working rules:**
    - Only HAWK runs `npm run build`.
    - Others run jest on their own tests, plus the full `src/graphics` suite before they report done.
    - Everything new sits behind `ss.designer.newShell` (default off), so the old UI is untouched.
    - JARVIS first creates stub register files `editor/inspector/register.ts`, `editor/data/register.ts` and `editor/motion/register.ts` (each `export {};`), imports them from `shell/registerPanels.ts`, then hands each to its owner.
- 2026-12-24 JARVIS: register stubs ready. They are `editor/inspector/register.ts` (→ FRIDAY), `editor/data/register.ts` (→ ULTRON) and `editor/motion/register.ts` (→ MARK), each `export {};`. `shell/registerPanels.ts` imports all three, and all parse. The new shell imports `registerPanels.ts`; the old shell never does. Each owner now owns its stub: call `registerPanel(...)` there, at module load.
- 2026-12-25 MARK: W1 motion and test work is in place; nothing is committed.
  - **MotionStore is published.** It is in `editor/motion/motionStore.ts` (`createMotionStore`, `useMotionStore`, `useMotionValue`, `MotionProvider`). `motion/register.ts` calls `provideMotionStore(createMotionStore)`.
  - **Panels registered:** `motion.rules` (simple), `motion.tools` and `motion.classic` (pro, under More), and `motion.timeline` (pro, bottom dock). I did not register `test.*`: JARVIS's test bar should embed `<TestDock>` (K7).
  - **Exports and the old shell are unchanged.** `shell/TestDock.tsx` keeps its exports (`SimControls`, `SimLogEntry`, `SIM_LOG_MAX`, `readSimPref`, `writeSimPref`; the prefs now live in `motion/simPrefs.ts`). The new `TestDock` is added alongside them. The `AnimatePanel`, `TimelinePanel` and `EffectGallery` prop APIs are unchanged, and the new behaviour is opt-in through new props (`layout="side"`, `uiMode`, `getScope`, `row`, `startSuggested`, `onPreview`). With the flag off, the old UI renders the same DOM.
  - **Clip output is protected.** `ruleToClip` / `withLifecycle` output is snapshot-tested as byte-identical (`__tests__/simplify/motion/ruleOutput.test.ts`).
  - **What JARVIS still needs to do:** K6 (canvas ↔ MotionStore) and K7.
- 2026-12-25 ULTRON: **W1 data area built** behind the new shell; the old Data tab, LiveSourceBar and Inspector are unchanged except two behaviour-neutral perf fixes in DataPanel.tsx (P2 shared scope resolver for listConnections, P5 Map lookup for the Most-used chips). Registered: right ▸ Data `data.source` (nothing selected), `data.connect`, `data.showWhen`, `data.check` (Simple), `data.bindings`, `data.fields` (Pro, More ▸); left `data.chips`. `explain.ts` text now says "Test bar ▸ Live (the LIVE DATA bar)" so it reads right in both shells. Not done: old-shell P1 (the old Data tab still walks all fields per tick; only the new All fields is lazy) and DataPicker snapshot P4 (new-shell pickers get the 250 ms scope instead). Note for HAWK: `timelineEditor`/`overlayPackage` suites failed to load once with `isOverlayRoute is not a function` via `Themes/shared/hooks/logoFlagSwitch.ts` (modified by someone else) → `cdnImage.ts`; they passed on re-run.

- 2026-12-25 JARVIS: correction to the stub line above. `DesignerEditor.tsx` imports `shell/registerPanels.ts` statically, so registrations (and MARK's `provideMotionStore`) load in BOTH shells; only the new shell READS the registry. The classic shell is unaffected.
- 2026-12-25 JARVIS: **W1 frame done**, behind `ss.designer.newShell` (off = the classic UI exactly as W0; the classic JSX branches are untouched).
  - New files: `shell/NewTopBar.tsx` (name · status · Save · ↶↷ · Simple|Pro · Preview · ▾ · Publish; ▾ holds guide, autosave, zoom/grid/safe zones, Pro keyframe timeline, history, lock, export, shortcuts, "Use the classic layout"), `StepRail.tsx` (5 steps folded from progress.ts), `AddDock.tsx` (Add | Layers; Add = Parts & shapes · Graphics · Pictures + left-dock slots), `ContextDock.tsx` (Style | Data | Motion from `usePanels`, "More ▸" for group 'more', "N more settings in Pro ▸" in Simple; classic panel as the fallback while a tab has no registrations), `NewBottomDock.tsx` (Pro timeline slot / classic Animate dock fallback + ShellTestBar), `hooks.ts`.
  - Simple is the default only when the new shell is on and nothing is stored (`readUiMode`).
  - StepRail → `actions.openTab` (new shell: right-dock tab + step); Template → Add; Publish → the open "try with data" / "save" step, else the Publish dialog.
  - Field drop: ULTRON's `setFieldDropHandler` runs first in the new shell only.
  - Tests: `shell/__tests__/newShell.test.tsx` (5) and `newShellReal.test.tsx` (1, with the real FRIDAY/ULTRON/MARK registrations, every step and tab in Simple and Pro, no panel error card). Full `src/graphics` (`--maxWorkers=2`): 667 tests, 664 passed, 3 failed: the known `views` one, and HAWK's `simplify/newShell` "sim tick" (Inspector 1, want 0) and "smoke" (Style has no registered panels). **Both are FRIDAY's**: `inspector/register.ts` is still `export {};`, so Style shows the classic Inspector fallback (which takes engine state as a prop). TestDock per tick: 1 → 0 after I put it behind a memo.
  - **DesignerList flake, checked:** "/designer: create from a template opens the new layout" failed in 2 of ~8 full runs and passed in every isolated run (3/3 and 2/2). Its final `waitFor` uses the default 1 s and the machine was under memory pressure (2.7 GB RAM free, 1.0 GB on C:, 28 node processes; jest workers hit OOM in one run). Timing, not the shell. Suggest a `{ timeout: 5000 }` on that `waitFor` (the file is JARVIS-owned now that DesignerList is mine; not changed yet, to keep W1 to the shell).
  - Seen but not mine: `src/Themes/shared/cdnImage.ts` changed at 03:48 to call `isOverlayRoute()` at import, which briefly broke 3 suites whose api mocks lack it; it was fixed again by the next run.
  - Not done: screenshots (the running dev server needs a login I don't have). HAWK runs the build.

---

## 7. Contracts (frozen W0)

Owner: JARVIS. All three files sit under `front/src/graphics/editor/shell/`. A change is **additive only**. Ask under **4. Requests** with `→ JARVIS`. Tests: `shell/__tests__/contracts.test.tsx`.

### 7.1 `DesignerContext.tsx`: read the editor without props

`DesignerEditor` mounts `<DesignerProvider store actions>` once, around the whole editor.
- It builds one `DesignerSnapshot` per render and publishes it in a `useLayoutEffect`, after the commit.
- The context values (`store`, `actions`) never change.
- A panel re-renders only when its own selector's result changes. The default comparison is `Object.is`.

```ts
interface DesignerSnapshot {
  doc: LayoutDocument; selection: string[]; scope: BindingScope;            // scope = the single selected layer's
  engine: OverlayEngine | null; engineState: EngineState | null;           // ← change every tick
  lastEvents: Partial<Record<string, EngineEvent>>; feed: FeedState;       // ← change every tick
  sim: SimulationControls | null; mode: 'live' | 'sim'; readOnly: boolean;
  assets: AssetLibraryApi; assetBase: string | undefined; fontLibrary: FontLibrary; uiMode: 'simple' | 'pro';
  defaults: LayoutDefaults | null; liveReady: boolean; connected: boolean;
  phase: string | undefined; staleForMs: number | undefined; previewMatchId: string | null;
  distort: boolean; documentExtra: React.ReactNode;                        // documentExtra = ThemeSection node
}
type DesignerTab = 'style' | 'data' | 'motion';
interface DesignerActions {          // one object for the editor's lifetime; each calls the latest handler
  dispatch: React.Dispatch<EditorAction>;  exec(cmd: Command | null): void;  select(ids: string[]): void;
  getSnapshot(): DesignerSnapshot;  getDoc(): LayoutDocument;  getScope(id: string | null): BindingScope;  // read at call time
  setMode(m: 'live' | 'sim'): void;  setDefaults(p: Partial<LayoutDefaults>): void;  setPreviewMatchId(id: string | null): void;
  openTab(tab: DesignerTab, focus?: string): void;   // W0 old shell: style→Inspector, data→left Data tab, motion→Animate dock
  openMotion(): void;  openKeyframes(clipId: string): void;  openCssImport(tab?: CssImportTab): void;
  adjustImage(id: string | null | undefined): boolean;  setDistort(on: boolean): void;
  renameLayout(name: string): void;  setBanner(text: string | null): void;
}
interface SelectorOptions<T> { isEqual?(a: T, b: T): boolean; throttleMs?: number }   // throttle: leading + trailing

function DesignerProvider(p: { store: DesignerStore; actions: DesignerActions; children?: ReactNode }): JSX.Element;
function createDesignerStore(initial: DesignerSnapshot): DesignerStore;   // { get(); set(next); subscribe(l) }
function useDesignerStore(): DesignerStore;
function useDesignerActions(): DesignerActions;
function useDesigner<T>(sel: (s: DesignerSnapshot) => T, opts?: ((a: T, b: T) => boolean) | SelectorOptions<T>): T;
function useDocSelector<T>(sel: (doc: LayoutDocument) => T, opts?): T;           // never re-renders on engine ticks
function useEngineSelector<T>(sel: (e: { state; lastEvents; feed; mode }) => T, opts?): T;
function useElement(id: string | null | undefined): LayoutElement | null;       // = useDesignerElement; O(1) index per doc.elements
function elementById(doc: LayoutDocument, id): LayoutElement | null;             // same index, imperative
function useDataSource(): { mode; setMode; defaults; setDefaults; previewMatchId; setPreviewMatchId; phase; liveReady; connected; staleForMs };
function useIsSelected(id: string): boolean;
const useDesignerDoc, useDesignerSelection, useDesignerReadOnly, useDesignerUiMode, useDesignerEngineState;
function shallowEqual<T>(a: T, b: T): boolean;
```

Rules:
- Every edit goes through `exec(Command)` (store.ts / ops.ts), so undo and redo are unchanged.
- Selectors run on every snapshot change, which means every tick. Keep them O(1): use `useElement` or `elementById`, never `locate()`, in a selector.
- A selector that builds a new object passes `shallowEqual`.
- Data that changes every tick and is only needed when the user acts: read it with `actions.getScope(id)` or `getSnapshot()` instead of subscribing.
- For live previews, use `{ throttleMs: 250 }`.

### 7.2 `slots.ts`: register panels and never edit shell files

```ts
type DockId = 'left' | 'right' | 'bottom';
type DesignerStep = 'template' | 'design' | 'data' | 'motion' | 'publish';
type PanelMode = 'simple' | 'pro';              // 'simple' = shown in Simple AND Pro; 'pro' = Pro only
type PanelTab = 'style' | 'data' | 'motion';    // right dock tabs
interface SelectionInfo { kind: 'none' | 'single' | 'multi'; types: ReadonlySet<string> }
interface PanelSlot {
  id: string; dock: DockId; step: DesignerStep | 'all'; mode: PanelMode; title: string;
  order?: number;               // default 100, lower first, ties = registration order
  tab?: PanelTab; group?: 'main' | 'more';       // 'more' = under "More ▸"
  appliesTo?(sel: SelectionInfo): boolean; help?: string; defaultOpen?: boolean; usedBy?(el: unknown): boolean;
  render(): React.ReactNode;    // no args: read DesignerContext inside
}
function registerPanel(slot: PanelSlot): () => void;       // same id again = replace; returns unregister
function getPanels(f?: { dock?; step?; tab?; group?; uiMode?; selection? }): PanelSlot[];   // step also matches 'all'
function getPanel(id: string): PanelSlot | undefined;
function usePanels(f?): PanelSlot[];                        // re-reads when the registry changes
function panelVisibleIn(slot, uiMode): boolean;
const DESIGNER_STEPS: readonly DesignerStep[];
```

How FRIDAY, ULTRON and MARK register:
1. Each area has one file it owns that calls `registerPanel(...)` at module load:
   - FRIDAY: `editor/inspector/registerStyleCards.ts`
   - ULTRON: `editor/data/register.ts`
   - MARK: `editor/motion/register.ts` (ownership asked in K4)
2. Use dotted ids: `style.*`, `data.*`, `motion.*`, `test.*`.
3. Post a request `→ JARVIS` to add your one import line to `shell/registerPanels.ts`. That is the only place the shell imports registrations from.
4. Example:
   ```ts
   registerPanel({ id: 'data.connect', dock: 'right', tab: 'data', step: 'data', mode: 'simple', title: 'Connect', order: 10, render: () => <ConnectCard /> });
   ```
5. The panel reads `useElement(selId)` / `useDesignerActions()` inside.
6. The W1 docks render `usePanels({ dock, step, tab, uiMode, selection })`. The old shell (flag off) does not read the registry.

### 7.3 `uiMode.ts`: Simple / Pro and the new-shell flag

```ts
type UiMode = 'simple' | 'pro';
const UI_MODE_KEY = 'ss.designer.uiMode', NEW_SHELL_KEY = 'ss.designer.newShell', DEFAULT_UI_MODE: UiMode = 'pro';  // W0 default
function useUiMode(): { mode: UiMode; setMode(m: UiMode): void; isPro: boolean; isSimple: boolean };
function setUiMode(m: UiMode): void;  function readUiMode(): UiMode;
function ProOnly(p: { children?: ReactNode; fallback?: ReactNode }): ReactElement;   // works outside the provider too
function useNewShell(): boolean;  function readNewShellFlag(): boolean;  function setNewShellFlag(on: boolean): void;   // '1'|'true'|'on' = on; default off
```
- There is one module-level store, so every consumer flips together. Another tab's change arrives through the `storage` event.
- The `uiMode` field in `DesignerSnapshot` mirrors it.

### 7.4 Shell pieces (JARVIS files; props are not a contract)
| Piece | What it holds |
|---|---|
| `TopBar` | the top bar |
| `LeftDock` | the 5 tabs, unchanged |
| `CanvasArea` | ToolPalette + viewport + Canvas |
| `RightDock` | Inspector / History |
| `BottomDock` | `AnimateDock` + `StatusBar` |
| `TestDock` | MARK, after handover |
| `PreviewOverlay` | the full-window preview |
| `ThemeSection` | the custom-theme section |
| `PanelBoundary` | the panel error boundary, plus `FullMessage` |
| `LeaveDialog` | the unsaved-changes dialog |
| `canvasMenuItems` | the right-click menu |

Test ids kept: `designer-editor`, `design-name`, `theme-chip`, `save-status`, `autosave-toggle`, `data-indicator`, `animation-indicator`, `guide-button`, `view-menu-button`, `shortcuts-button`, `save-button`, `more-menu-button`, `export-button`, `tool-palette`, `polygon-shapes`, `animate-dock`, `css-import-button`, `engine-phase`, `sim-log-button`, `sim-log`, `leave-dialog`, `preview-overlay`, `preview-data-label`, `theme-section`, `ctx-attach-text`, `attach-text-menu`.

### 7.5 W1 additions (additive; frozen parts unchanged)
- `DesignerSnapshot` += `newShell: boolean; activeStep: DesignerStep; contextTab: DesignerTab`.
- `DesignerActions` += `getMotionStore<T = unknown>(): T` (always the editor's MotionStore; MARK's `useMotionStore()` reads it) and `isNewShell(): boolean`. In the new shell `openTab` sets the right-dock tab and step, `openMotion` opens the Motion tab, `openKeyframes` switches to Pro, opens the timeline and writes `motion.tlUi` / `motion.dockView`.
- `shell/hooks.ts`: `provideMotionStore(factory)` / `createProvidedMotionStore()` (MARK), `setFieldDropHandler(h | null)` / `getFieldDropHandler()` with `FieldDropContext { path, target, doc, scopeFor(id), exec, select, setBanner }`, return true = handled (ULTRON; new shell only).
- `slots.ts` (W0 additions already listed): docks render `usePanels({ dock: 'right', tab })`, `{ dock: 'left' }` (Add tab), `{ dock: 'bottom', step: 'motion' }` (Pro timeline) and `{ dock: 'bottom' }` filtered to `step: 'all'` (Test bar; when none, ShellTestBar with MARK's TestDock). Each panel is wrapped in `<PanelBoundary>` and `<div data-panel={id}>`; panels draw their own card chrome.
- `uiMode.ts`: with nothing stored, `readUiMode()` = 'simple' when the new shell is on, else 'pro'. `setNewShellFlag` re-reads the mode.
- `InsertPanel` += optional `templatesFirst`.
- Test ids (new shell): `data-shell="new"`, `new-topbar`, `ui-mode-switch`, `step-rail` (+ `data-step`), `add-dock`, `add-sections`, `context-dock`, `right-tab-style|data|motion`, `context-more`, `context-pro-hint`, `test-bar`, `test-zoom`, `classic-shell`, `publish-button`.

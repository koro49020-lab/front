# Designer Simplify: full layout redesign, built by 5 agents

## Context
The Designer (`front/src/graphics/editor/`) is too hard to use. The user named four pain points: too many panels and tabs, connecting data, animations, and slowness.

Today the screen has:
- a crowded top bar of about 20 buttons;
- a StepsBar;
- 5 left tabs: Layers, Insert, Assets, Data, Graphics;
- about 17 Inspector sections, none of which fold;
- an Animate dock with two views, Simple rules and Keyframes;
- a sim bar, a LiveSourceBar and a History tab.

`DesignerEditor.tsx` is 109 KB, and one component (lines 132–1577) holds all of it.

The user chose a **whole layout redesign** that keeps every feature. It will be built by 5 parallel agents, each owning one area: **JARVIS, FRIDAY, ULTRON, MARK, HAWK**.

Two files carry the plan:
- The plan, written into the repo: `front/docs/designer-upgrade/simplify-plan.md`.
- A shared coordination board, `front/docs/designer-upgrade/simplify-board.md`, laid out so a later "new concept" can be handed to all 5 agents at once.

Outcome: a new operator builds a live overlay in 5 obvious steps (Template → Design → Data → Motion → Publish) without hunting for settings. Every current feature is still reachable under **Pro**.

## Hard rules (every agent)
1. **UI-only redesign.** The layout document schema (`schema/layoutTypes.ts`, `layoutSchema.js`), the renderer, bindings resolution and publish format do not change. Published overlays must render byte-identically.
2. **No feature removed.** Every feature HAWK lists in the parity checklist must stay reachable, either in the Simple view or behind Pro.
3. **Out of scope:** the relay, overlay request flow URLs, sockets and the backend. These are standing user rules, kept in memory. No change may add server bandwidth.
4. **Manual save stays the default** (Save / Ctrl+S). Opt-in autosave stays as it is.
5. **One owner per file** (table below). To change a file you don't own, post a request on the board. Shared contracts change only through JARVIS.
6. **Verify, don't claim.** Run `CI=true npx react-scripts test --watchAll=false src/graphics` and `npm run build` in `front/`. `tsc` checks nothing here. These tests already fail and don't count against anyone: home pricing, TeamLogo ×2, Theme8 Dom kill steal.
7. **Same working tree, no worktrees.** Much of the Designer work is uncommitted, and a worktree made from HEAD would miss it. Strict file ownership is what prevents clashes instead.

## Target layout (the new concept)
```
┌ TopBar: name · Save · Undo/Redo · [Simple|Pro] · Preview · Publish ───────────────┐
├ StepRail: ① Template ② Design ③ Data ④ Motion ⑤ Publish   (click = jump, never wizard) ┤
├ LeftDock (2 tabs)      ┼ Canvas (+ floating mini toolbar) ┼ RightDock (context)       ┤
│  Add  (templates,      │                                  │  tabs follow the step:    │
│   parts, shapes, text, │                                  │  Style | Data | Motion    │
│   graphics, assets)    │                                  │  each = 3–5 cards, rest   │
│  Layers                │                                  │  under "More ▸" (Pro)     │
├ BottomDock: Test bar (Sample/Live · teams · scenario · fire event · log) │ Motion timeline (Pro) ┤
└──────────────────────────────────────────────────────────────────────────────────┘
```
- **Simple** (the default for new users):
  - Add has templates and parts first.
  - Inspector cards are limited to Text, Colour, Size, Show data, Animate.
  - Animation is "When ▸ Do" cards.
  - Keyframes, code/HTML layers, custom CSS, expressions, stylesheet, styleWhen and path tools are hidden.
- **Pro:** today's full power, in the same new frame. The choice is remembered per browser, like `ss.designer.stepsHidden` today.

## Agent roster and file ownership

| Agent | Area | Owns (exclusive write) |
|---|---|---|
| **JARVIS** | Shell & layout architect | `DesignerEditor.tsx` (splits it), new `editor/shell/*` (TopBar, StepRail, LeftDock, RightDock, BottomDock, `uiMode.ts`, `DesignerContext.tsx`), `StepsBar.tsx`, `progress.ts`, `ui.tsx`, `CanvasMenu.tsx`, `useEditorHotkeys.ts`, `InsertPanel.tsx`, `LayersPanel.tsx`, `AssetLibrary.tsx`, `BuiltinBrowser.tsx`, `TemplateGallery.tsx` |
| **FRIDAY** | Inspector & styling | `Inspector.tsx`, `inspector/*`, `StylePanels.tsx`, `ColorPicker.tsx`, `GradientEditor.tsx`, `FontPicker.tsx`, `textPresets.ts`, `shapeText.ts`, `HtmlCssLayerPanel.tsx`, `CodeLayerPanel.tsx` (re-homed under Pro) |
| **ULTRON** | Data connection | `DataPanel.tsx`, `DataPicker.tsx`, `dataLink.tsx`, `LiveSourceBar.tsx`, `bindings/compat.ts`, new `editor/data/*` (field registry UI, Connect card). Read-only: `bindings/resolve.ts`, `expr.ts` |
| **MARK** | Motion & simulation | `AnimatePanel.tsx`, `TimelinePanel.tsx`, `timelineOps.ts`, `EffectGallery.tsx`, `animationLibrary.ts`, `animationEffects.ts`, `GraphEditor.tsx`, `simulation.ts`, and `shell/TestDock.tsx` (JARVIS extracts SimControls into it, then hands it over) |
| **HAWK** | QA, perf, integration gate | new `__tests__/simplify/*`, the parity checklist, the perf baseline, `helpContent.ts` / `Help.tsx` (rewrites help text at the end), the board's Review column. HAWK can veto a merge to a wave. |

### Each agent's job
- **JARVIS**
  - W0: pure-refactor split of `DesignerEditor.tsx` into `shell/*` with **zero visual change**, published as the contract below.
  - W1: build the new frame: TopBar, StepRail (reuses `progress.ts` `designProgress`), the 2-tab LeftDock with Insert, Graphics, Assets and Templates merged into **Add**, and the context RightDock.
  - Also: the Simple/Pro switch in `uiMode.ts`, and the top-bar declutter, which moves rare buttons into the TopBar ▾ menu (`ToolbarMenu`).
- **FRIDAY**
  - Regroup about 17 sections into **Style**, **Data** (a slot ULTRON fills) and **Motion** (a slot MARK fills).
  - Each tab gets 3–5 cards that fold, with the rest under "More ▸". Each card is tagged `simple | pro`.
  - Multi-select bulk edit beyond XYWH. Theme swatches write theme refs, not literal hex (speed-audit finding).
- **ULTRON**
  - Replace the Data tab, the DataPicker and the Inspector's "Connect to data" with one **Connect card**: "Show [Team name ▾] for [each team / rank #1 ▾]".
  - The card works from the plain-language field registry, shows a live value preview, and keeps drag-field-onto-layer.
  - LiveSourceBar folds into the Test bar's Live toggle.
  - It writes the same `bind` entries as today, so there is still one binding system.
- **MARK**
  - The Motion tab defaults to "When ▸ Do" rule cards (`AnimatePanel`), with a preset gallery and thumbnails. Keyframes become Pro only.
  - TestDock: sample/live, team count, scenario, fire event and the log, in one bottom bar.
- **HAWK**
  - W0: inventory every feature into `simplify-parity.md`, record test and perf baselines (React Profiler: drag, type and sim-tick renders).
  - Each wave: run tests and the build, then a Playwright walk-through of the 5 steps in Simple and in Pro.
  - Check perf against budget: no regression, and the target is fewer shell re-renders per sim tick.

## Shared contracts (JARVIS owns these, frozen at end of W0)
- `shell/DesignerContext.tsx` provides `doc`, `selection`, `dispatch/exec`, `scope`, `engine`, `sim`, `readOnly`, `assets` and `uiMode`. It uses selector hooks (`useSyncExternalStore`, the same pattern as the LayersPanel selection store) so panels don't re-render on unrelated edits or engine ticks.
- `shell/slots.ts` registers panels: `{ id, dock, step, mode: 'simple'|'pro', title, render }`. FRIDAY, ULTRON and MARK register panels and never edit shell files.
- `uiMode.ts` provides `useUiMode()` plus `<ProOnly>`.
- `store.ts`, `ops.ts` and the commands are unchanged. Every edit still goes through `Command`, so undo/redo is untouched.

## Waves
- **W0, serial (JARVIS + HAWK):**
  - HAWK writes the parity list and the baselines.
  - JARVIS extracts the shell and freezes the contracts. Tests and the build must be green, with the look pixel-identical.
  - FRIDAY, ULTRON and MARK write read-only design notes for their area on the board in the meantime.
- **W1, parallel (all 5):** each agent builds its area against the contracts, behind `uiMode`. The old UI stays reachable until W2 (flag `ss.designer.newShell`).
- **W2, integration:** switch to the new shell by default. StepRail jumps land in the right dock and tab. Perf pass. HAWK runs the full parity walk.
- **W3, user review:** report `front/docs/designer-upgrade/simplify-w3-report.md` covering what changed, files, real test output, gaps and screenshots. Remove the old shell only after user approval.

Each wave ends with a short report on the board, and the user reviews it before the next wave, per the existing working agreement.

## Board format (`simplify-board.md`), reusable for future concepts
1. **Concept intake**: a template the user fills in: idea, pain point, the exact operator action, must-keep items.
2. **Slices**: one row per agent: what this concept means for its area, the files touched, and the contract changes needed (which go to JARVIS).
3. **Ownership table**, a copy of the table above, updated when files are created.
4. **Requests**: cross-owner change asks: from → to, file, why, status.
5. **Status**: agent | wave | doing | blocked-by | done | HAWK review.
6. **Handoff log**: dated one-liners for when an agent finishes or hands a file over.

To start a new concept: the user writes it in Concept intake. Each agent reads the board and fills in its slice, JARVIS approves any contract change, then the agents run in parallel with HAWK gating as above.

## Launching the agents (after approval)
- First, write `simplify-plan.md`, a copy of this plan, and `simplify-board.md`.
- W0: spawn JARVIS and HAWK with the `general-purpose` agent type, named `jarvis` and `hawk`.
- W1: spawn `friday`, `ultron` and `mark` alongside them, with the Agent tool in the background.
- Each prompt points the agent at this plan, the board and its own ownership row. Keep agents going with SendMessage between waves.

## Verification
- `cd front; CI=true npx react-scripts test --watchAll=false src/graphics`: all green except the known failures.
- `npm run build` succeeds. If C: is nearly full, the build fails with an out-of-memory error; free space first.
- Playwright (HAWK) on a local build:
  - Simple mode: pick a template → change text and colour → connect "Team name for each team" → add a "When eliminated → fade" rule → simulate an elimination → Save → Publish.
  - Pro mode: reach every parity-list item.
- Published `/o/<id>` output is identical before and after, for 3 existing layouts (a DOM snapshot compare).
- Perf: re-renders per sim tick and per drag frame are at or below the W0 baseline.

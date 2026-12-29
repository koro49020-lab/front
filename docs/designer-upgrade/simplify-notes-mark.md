# MARK: Motion & Simulation, W0 design notes for W1

Author: MARK (motion and simulation agent). Date: 2026-12-24. Wave W0 was read-only: no source file was changed.
Plan: [simplify-plan.md](simplify-plan.md). Board: [simplify-board.md](simplify-board.md).

Line numbers are from the working tree on 2026-12-24, **before** JARVIS's split of `DesignerEditor.tsx`. After the split, search by name. JARVIS has already drafted `shell/DesignerContext.tsx`, `shell/slots.ts`, `shell/uiMode.ts` and `shell/TestDock.tsx` (SimControls moved as-is). This design is written against those drafts.

---

## 1. Current inventory

### 1a. Facts worth knowing before W1

- **There are 180 presets**, not ~175 and not the "150" the comments say (`animationEffects.ts:1`, `EffectGallery.tsx:2`). The count:
  - 49 entrances × (in + out) = 98, plus 22 "in, stay, out" popups;
  - 2 theme sweeps;
  - 24 attention, 19 state and 15 loop effects (14 `L(...)` plus `wiggleLoop`).
- **There are 47 triggers** (`animationLibrary.ts:169-263`): 4 anywhere, 11 player-row, 11 team-row and 21 match triggers.
- **A trigger's `label` is saved into the document.** `ruleToClip` writes `name: "${trig.label} → ${eff.label}"` (`animationLibrary.ts:347`). The sim log also splits on `' → '` (`DesignerEditor.tsx:240`). **Never reword `TriggerDef.label` or `EffectDef.label`.** Plain-word Simple labels must live in a separate map.
- **The rule ↔ clip round trip** goes through `clip.preset`, for example `popInOut_s100_h3000_cef4444_tanyKill` (`encodePreset` :297, `decodePreset` :302, `clipToRule` :328). Any W1 change must keep this encoding exactly.
- **Some controls have no button in the sim bar.** `SIM_MILESTONES` (`simulation.ts:221-227`) leaves out `killSteal`, although the type has it (:219) and the home simulator offers it (`home/sim/HomeSimulator.tsx:47`). `controls.heal()` (:390), `pulseFiring()` (:454) and `setAliveTeams(n)` (:474) are reachable only through scenarios or rule ⚡ tests.
- **Nobody owns `CssImportDialog.tsx` or `animation/cssImport.ts`.** Neither is in the board's ownership table. The dialog's "@keyframes → animation" tab and the design's saved animation presets (`doc.editor.animPresets`, `CssImportDialog.tsx:106, 164-180`) are motion features. See request R4.
- **No UI test covers SimControls.** The tests that cover motion are `animate.test.tsx` (which renders `AnimatePanel` with props, :300), `timelineEditor.test.tsx` (renders `TimelinePanel` with props, :57), `simulationStage1.test.tsx`, `designerPro.test.tsx` and `designerPolish.test.tsx`. Both panels must keep their prop APIs.
- **Test hooks that must survive W1.**
  - Test ids: `animate-panel`, `lifecycle`, `add-animation`, `animation-suggestions`, `effect-gallery`, `timeline-panel`, `dope-sheet`, `clip-timing`, `playhead`, `animate-dock`.
  - Aria labels: `When`, `Do`, `Speed`, `Comes in with`, `Stays`, `Goes out with`, `Seconds on screen`, `Delete animation`.
  - Button names: "Help: How to animate".

### 1b. Motion features

| # | Feature | Where (file:line) |
|---|---|---|
| M1 | Rule card "WHEN [trigger] → DO [effect]", one per clip | `AnimatePanel.tsx:199-284` |
| M2 | Trigger select, with labels per row kind (`triggersFor(row)`; own row first, then the match) | `AnimatePanel.tsx:207-218`; `animationLibrary.ts:268-272` |
| M3 | Trigger number parameter (seconds / Below % / players left / teams left) | `AnimatePanel.tsx:219-233`; defs `animationLibrary.ts:175, 193, 219, 248` |
| M4 | Effect select grouped by effect group (`effectsFor(kind, el)`; leaf-only colour effects) | `AnimatePanel.tsx:235-249`; `animationLibrary.ts:275-280`, `EFFECT_GROUPS_FOR` :50 |
| M5 | Speed Fast / Normal / Slow | `AnimatePanel.tsx:253-256`; `SPEEDS` `animationLibrary.ts:41` |
| M6 | Popup "stay N s" (hold) | `AnimatePanel.tsx:257-265` |
| M7 | Colour option (`usesColor` effects) | `AnimatePanel.tsx:266-269` |
| M8 | ▶ Preview on the canvas (rAF → `previewStore`, no React render) | `AnimatePanel.tsx:123-142, 273` |
| M9 | ⚡ Test live / ↺ Undo (`trigger.test` / `untest` on the sim) | `AnimatePanel.tsx:274-278`; tests `animationLibrary.ts:80-81` |
| M10 | Keyframes button (opens the clip in the Timeline) | `AnimatePanel.tsx:279`; `editKeyframes` `DesignerEditor.tsx:798` |
| M11 | Delete rule | `AnimatePanel.tsx:280` |
| M12 | + Add animation (the first missing suggestion, else appear → fadeIn) | `AnimatePanel.tsx:158, 105-109` |
| M13 | Ready-made suggestion chips per row kind | `AnimatePanel.tsx:302-312`; `suggestionsFor` `animationLibrary.ts:359-391` |
| M14 | Lifecycle "On screen": comes in · stays (until hidden / N s) · goes out, with a matching exit | `AnimatePanel.tsx:162-192`; `lifecycleOf` / `withLifecycle` `animationLibrary.ts:408-444`; `matchingExit` `animationEffects.ts:356` |
| M15 | Legacy `el.anim` banner, "Turn it into a rule" | `AnimatePanel.tsx:287-300`; `animToClip` `timelineOps.ts:203` |
| M16 | Row badge "in a team / player row" | `AnimatePanel.tsx:155`; `rowKindOf` `animationLibrary.ts:23` |
| M17 | Effect gallery: search, group → family, hover-to-play thumbnail | `EffectGallery.tsx:16-50` (Thumb), `52-125` |
| M18 | Preset catalogue (180) | `animationEffects.ts:108-168` entrances, `224-246` sweeps, `263-345` attention/state/loop |
| M19 | Inspector summary sentences + "Edit animations" | `Inspector.tsx:591-596`; `describeAnimations` `AnimatePanel.tsx:330` |
| M20 | Inspector classic presets (enter / exit / show-on-event, `el.anim`) | `Inspector.tsx:597-618`, `StepEditor` :331, `withAnim` :724 |
| M21 | Timeline: clip picker, + New clip (8 `CLIP_PRESETS`, Convert) | `TimelinePanel.tsx:422-439`; `timelineOps.ts:32-89` |
| M22 | Timeline: trigger type, live event, exit "after", duration, loop/repeat/ping-pong, retrigger | `TimelinePanel.tsx:449-495` |
| M23 | Timeline: play / stop / playhead readout / ● record | `TimelinePanel.tsx:497-501`, play loop :142-158, paint/commit :112-120 |
| M24 | Timeline: test ⚡ (`SIM_FIRE` by event) | `TimelinePanel.tsx:502-504`, `SIM_FIRE` :53 |
| M25 | Timeline: All layers dope sheet (U) | `TimelinePanel.tsx:340-394, 505` |
| M26 | Timeline: zoom, delete clip | `TimelinePanel.tsx:506-508` |
| M27 | Timeline: delay · speed · stagger · ⇄ Reverse · work area (B/N) | `TimelinePanel.tsx:516-529, 245-246`; `reverseClip` `timelineOps.ts:303` |
| M28 | Timeline: change-trigger watch path picker | `TimelinePanel.tsx:532-538` |
| M29 | Timeline: condition / event filter (ConditionEditor) | `TimelinePanel.tsx:540-552` |
| M30 | Tracks: + Add property, 〰 wiggle, ◆+ key at playhead, remove track | `TimelinePanel.tsx:559-577, 627`; `setTrackWiggle` `timelineOps.ts:324` |
| M31 | Keyframes: select, shift-select, box-select, drag, Ctrl+C/V, delete, J/K, P S R T A, F9 | `TimelinePanel.tsx:213-310`; `timelineOps.ts:235-301` |
| M32 | Keyframe bar: value, Bind to data, ease menu, Easy ease, Hold, Curve | `TimelinePanel.tsx:639-675`, `EaseEditor` :681 |
| M33 | Graph (bézier) editor | `GraphEditor.tsx:30-77` |
| M34 | CSS @keyframes import → clip, saved animation presets per design | `CssImportDialog.tsx:48-83, 106-180`; opened from `DesignerEditor.tsx:1416` |
| M35 | Dock switch "Simple rules / Keyframes", open/close, Help topics | `DesignerEditor.tsx:1405-1450`; `helpContent.ts:66, 86, 100` |
| M36 | Canvas toggles "Event popups (sample data)" and "Autoplay animations" | `DesignerEditor.tsx:1170-1171` (TopBar ▾); used :1304, :1321 |
| M37 | Timeline-preview pause of autoplay (`tlPreviewing`) | `DesignerEditor.tsx:318, 1321` |

### 1c. Simulation features

| # | Feature | Where (file:line) |
|---|---|---|
| S1 | LIVE / SIMULATION toggle (top bar) | `DesignerEditor.tsx:1127-1139`; `mode` :135, auto-pick :210 |
| S2 | Live source bar (tournament / round / match pin) | `DesignerEditor.tsx:1212-1221` (`LiveSourceBar`, ULTRON) |
| S3 | Mode label + engine phase (`engine-phase`) | `DesignerEditor.tsx:1454-1455` |
| S4 | Teams shown 1/2/4/8/16, remembered (`ss.designer.sim`) | `DesignerEditor.tsx:1658-1666`, prefs :1630-1641; `SIM_TEAM_COUNTS` `simulation.ts:24`, `setTeamCount` :513 |
| S5 | On air checkbox, remembered | `DesignerEditor.tsx:1667-1670`, state :234-235, to the Canvas :1322 |
| S6 | Sample situation (6 scenarios) | `DesignerEditor.tsx:1671-1682`; `SIM_SCENARIOS` `simulation.ts:239-246` |
| S7 | +Kill · +Elim · +Knock · Revive · Recall | `DesignerEditor.tsx:1683-1687`; `simulation.ts:336, 361, 376, 383, 367` |
| S8 | Milestone ▾ (5 types) | `DesignerEditor.tsx:1688-1697`; `simulation.ts:221, 399` |
| S9 | Firing / Stop firing · Zone out / Zone in · HP 30 % / 100 % · Shuffle · Match start / end | `DesignerEditor.tsx:1698-1707`; `simulation.ts:441, 458, 470, 480, 488, 499` |
| S10 | Reset (fresh match id, clears the log) | `DesignerEditor.tsx:1708`; `simulation.ts:505` |
| S11 | "What just happened" log (latest + popover of 12, merged per moment, Clear) | `DesignerEditor.tsx:1709-1740`; collector :236-253; `SIM_LOG_MAX` :1626 |
| S12 | Sim engine wiring (transport, options, `useOverlayEngine`) | `DesignerEditor.tsx:230-231, 286-297` |
| S13 | Controls with no button: `heal`, `pulseFiring`, `setAliveTeams`, milestone `killSteal` | `simulation.ts:390, 454, 474, 400` |

---

## 2. New design: the Motion tab

### 2a. Where it lives

- It is a RightDock panel, `motion.rules` (dock `right`, step `motion`, mode `simple`). It is registered through `shell/slots.ts`, and FRIDAY's Inspector "Motion" tab renders whatever is registered for step `motion`.
- The keyframe Timeline becomes BottomDock panel `motion.timeline` (dock `bottom`, step `motion`, mode `pro`). It opens from a card's "Keyframes" item, or with U / the dock toggle.
- Until W2 the old bottom Animate dock keeps working. `AnimatePanel` and `TimelinePanel` keep their current prop APIs, and new thin wrappers (`editor/motion/MotionTab.tsx`, `TimelineDock.tsx`) read the context and pass props in.
- **There is no second animation system.** Every card, preset and lifecycle row is still a `TimelineClip` built by `ruleToClip` (`animationLibrary.ts:338`) or `withLifecycle` (:422). Every edit goes through `exec(editElements(...))` with the same merge keys (`rule:${el.id}:${clip.id}`, `life:${el.id}`), so undo is unchanged.

### 2b. Layout: vertical cards, fits ~300 px, also fine in the wide dock

```
Alpha row · in a team row · 2 animations            (i)  [+ Add]
┌ ON SCREEN ───────────────────────────────────────────────┐
│ comes in  [▣ Slide in from left ▾]   stays [until hidden ▾] │
│ goes out  [▣ Slide out to left ▾]                          │
└──────────────────────────────────────────────────────────┘
┌ WHEN  [This team is eliminated (plays once) ▾]  ─────────┐
│ DO    [▣ Theme sweep                      ▾]  ← thumb opens gallery
│       Normal ▾ · stay 1 s · ●                             │
│ [▶ Preview]  [⚡ Test]                          [⋯]         │  ⋯ = Keyframes (Pro) · Duplicate · Delete
└──────────────────────────────────────────────────────────┘
Ready-made for a team row:  (+ Eliminated → grey out) (+ Gets a kill → light up) …
```

- The bottom-dock variant lays the same cards out in a grid: `grid-cols-[repeat(auto-fill,minmax(280px,1fr))]`.
- The native `<select aria-label="When">` and `<select aria-label="Do">` stay, so the tests and keyboard use keep working. A ▣ thumbnail button sits next to "Do" and opens the gallery.
- **+ Add** opens a small quick-add popover: plain-word trigger chips grouped as **On screen · This team · This player · The match**. One click adds the rule with the trigger's `defaultEffect`, plays its preview, and scrolls to the new card.

### 2c. Simple triggers (plain words)

These are the new `SIMPLE_TRIGGERS: Record<id, plainLabel>` in `animationLibrary.ts`. `TriggerDef.label` stays untouched (see 1a).

| Group | Trigger id → Simple label |
|---|---|
| On screen | `appear` "Appears" · `disappear` "Disappears" · `timedExit` "Leaves after N seconds" · `always` "Always (keeps moving)" · `valueChanges` "Its value changes" |
| This team | `teamJustEliminated` "Is eliminated (plays once)" · `teamEliminated` "While it is out" · `teamKill` "Gets a kill" · `teamRank` "Rank changes" · `teamKnock` "A player is knocked" · `teamRecall` "A player is recalled" · `teamFiring` "Is in a fight" |
| This player | `playerKnocked` "While knocked" · `playerDead` "While dead" · `playerKill` "Gets a kill" · `playerRecalled` "Is recalled" · `playerRevived` "Is revived" |
| The match | `anyKill` "Anyone gets a kill" · `anyElimination` "A team is eliminated" · `anyKnock` "Anyone is knocked" · `anyRecall` "Anyone is recalled" · `anyRank` "Ranks change" · `milestone` "A milestone (first blood, streaks…)" · `matchStart` "Match starts" · `matchEnd` "Match ends" |

- Simple shows these 25. Pro shows all 47 with the current long labels.
- A new `triggersFor(row, uiMode)` overload wraps the existing ordering. The old one-argument call stays.
- **A rule whose trigger is not in the Simple set still shows in Simple**, read-only-friendly and editable, through the existing "keep it readable" branch (`AnimatePanel.tsx:217`). Simple never hides a saved animation.

### 2d. Curated presets (Simple)

These are the new `CURATED_EFFECTS` in `animationEffects.ts`: 22 ids, all of which exist today.

| Category (= `EFFECT_GROUP_LABEL`) | Effects |
|---|---|
| Appear | `fadeIn`, `slideInLeft`, `slideInUp`, `popIn`, `wipeInLeft` |
| Disappear | `fadeOut`, `slideOutLeft` (the lifecycle also auto-pairs any entrance with `matchingExit`) |
| Show, then hide | `popInOut`, `slideInOutLeft`, `themeSweep` |
| Get attention | `pop`, `pulse`, `shake`, `glow`, `flash` |
| Change its look | `greyOut`, `dim`, `alertPulse`, `tintPulse` (leaf only), `deadSwipe` |
| Keep moving | `pulseLoop`, `floatLoop` |

- In Simple, each card's "Do" list is `effectsFor(kind, el)` filtered to the curated set. The current effect always stays listed (the existing fallback, `AnimatePanel.tsx:248`).
- Every trigger's `defaultEffect` and every `suggestionsFor` effect is checked by a test: it must be curated, or it already shows through that fallback.

### 2e. Preset gallery (`EffectGallery.tsx`)

- **Category tabs** across the top (Appear · Disappear · Show then hide · Attention · Look · Loop). Inside a tab, the families stay as sub-headings, as today (`EffectGallery.tsx:92-117`).
- **A "Curated / All 180" toggle.** Simple opens on Curated, Pro on All. All stays reachable in Simple through the toggle: it is a choice of presets, not a power feature.
- **Thumbnails.** Every tile shows its resting frame (as today, `:25-28`). Hover or focus plays it, still with one rAF for the hovered tile only. The demo box takes the selected layer's aspect ratio (w/h clamped 0.25–4), so a wide bar previews like a bar.
- **"Preview on this layer".** Each tile gets a ▶ that applies the effect to the rule as one undoable command. It reuses the existing merge key, so trying several in a row is one undo step. It then plays it on the real canvas layer through `previewStore`, using the same code as M8. Esc / ✕ closes the gallery, and the last pick stays (Ctrl+Z reverts).
  - Hovering cannot play on the real layer without committing, because the renderer only previews clips that are already in the doc (`renderer/useTimeline.ts:373`). The optional request R5 would allow that. It is not needed for W1.
- The header count is fixed: it is computed, and replaces the hard-coded "150".

### 2f. Simple vs Pro inside the Motion tab

| Item | Simple | Pro |
|---|---|---|
| Rule cards, lifecycle, + Add, suggestions, Preview, ⚡ Test, gallery | ✔ | ✔ |
| Trigger list | 25 plain-word | 47 full |
| Do list | curated (+ current) | all fitting |
| Speed / hold / colour options | ✔ | ✔ |
| ⋯ → Keyframes (opens `motion.timeline`) | hidden | ✔ |
| Import CSS @keyframes / saved animation presets | hidden | ✔ (in the ⋯ header menu) |
| Classic presets (`el.anim` enter / exit / on-event) | hidden (the legacy banner still offers "Turn it into a rule") | "More ▸ Classic presets" (FRIDAY's editor, R1) |
| Timeline, graph editor, wiggle, record, dope sheet | hidden | bottom dock |

---

## 3. TestDock (`shell/TestDock.tsx`, mine after the handover)

TestDock is one bottom bar, about 32 px high, always visible in the new shell. In the old shell it keeps rendering inside the status bar until W2.

```
[Sample|Live] │ Sample: Teams [4 ▾] · Situation [Mid game ▾] · Fire: [Kill] [Knock] [Eliminate] [Recall] [More ▾] · ☑ On air · ↺ Reset │ ⚡ for this layer: [eliminated] [kill] │ phase · ▶ Eliminated sweep · #1 Alpha ▾  ⚙
               Live:   <slot: ULTRON's live source (tournament / round / match)> · phase
```

- **Sample | Live** replaces the top-bar LIVE/SIMULATION toggle (S1) in the new shell. It calls `setMode` (contract C1). When Live is chosen without a round, the slot shows ULTRON's "pick a round" state.
- **Teams, Situation, On air and Reset** keep today's behaviour and the `ss.designer.sim` prefs (S4–S6, S10).
- **Fire.** The four most-used events are buttons. **More ▾** is a popover grouped as:
  - Players: Revive · Heal all · HP 30 % · HP 100 %
  - Fights: Firing on · Firing pulse 3 s · Stop firing · Zone out · Zone in
  - Match: Start · End · Shuffle ranks · Teams left [n]
  - Milestones: the 5 types + **Kill stolen**

  This adds `heal`, `pulseFiring`, `setAliveTeams` and `killSteal` (S13). Each is one call on `SimulationControls`, so there is no behaviour change. The layout is the same in Simple and Pro.
- **⚡ for this layer** (new, cheap). It lists chips for the selected layer's rules whose trigger has a `test`. Clicking a chip fires `trigger.test(sim)`. This links Motion to Test without opening the Motion tab. It uses a selector over the selected element's clips (an array of trigger ids, `shallowEqual`).
- **Log.** As today (S11), plus: clicking an entry selects that layer (`select([entry.elementId])`). The `sim-log-button` and `sim-log` test ids are kept.
- **⚙** holds "Autoplay animations" and "Event popups (sample data)" (M36), moved out of the TopBar ▾ menu (request C8).
- **Phase** keeps the `engine-phase` test id (S3).
- **The Live slot.** TestDock takes `liveSource?: React.ReactNode`. In the new shell JARVIS's BottomDock passes ULTRON's component, and in the old shell nothing is passed (LiveSourceBar stays where it is). Budget for ULTRON: one row, h-8, at most about 520 px, compact selects.

---

## 4. Performance: a tick must not re-render the Inspector, LayersPanel or the Motion tab

**Today.**
- `useOverlayEngine` calls `setState` for every engine frame (`overlayClient/react.ts:52`), so `DesignerEditor` re-renders per tick.
- `timelineScope` depends on `engineState` (`DesignerEditor.tsx:336-339`). So `AnimatePanel` and `TimelinePanel` get a new `scope` per tick, which defeats their `memo`.
- `SimControls` gets fresh inline closures (`clearLog={() => …}` at :1456) and re-renders per tick.
- `setLastEvents` / `setFeed` (:301-304) and `setSimLog` (:241) re-render the whole shell on every event and every clip that plays.

**W1 subscriptions** (through JARVIS's `useDesigner(selector, isEqual)`):

| Consumer | Reads | Re-renders when |
|---|---|---|
| TestDock | `s.mode`, `s.sim` (stable), `s.engineState?.status?.phase` (string), `s.readOnly`; the log from **my** `simLog` store; On air from **my** `onAir` store; layer test chips via a selector → `string[]` + `shallowEqual` | the phase changes, a log entry is added, a toggle is used, or the selection changes. **Not on ticks.** |
| Motion tab (`MotionTab` → `AnimatePanel`) | the selected element (an indexed selector, C7), `rowKindOf(...)` as a **string** selector, `s.sim`, `s.readOnly`, `uiMode` | the selected element object changes (structural sharing in `store.ts`), the row kind flips, or the mode changes. The scope **item** is read imperatively at click time via `useDesignerStore().get().scope`; there is no subscription. |
| Timeline (Pro) | the selected element; scope through a local `useThrottledDesigner(s => s.scope, 1000)` (built on `store.subscribe`), only for the ConditionEditor / PickerButton rows; the dope sheet subscribes to `s.doc.elements` only while "All layers" is open | at most once a second from data, plus edits |
| Playhead / Preview | `previewStore` (already outside React, `renderer/useTimeline.ts:54`) | never (DOM writes only) |

- **What moves out of `DesignerEditor` state.** `simLog`, `onAir` and the timeline UI state (`tlUi`, `dockView`, `tlPreviewing`) move into one per-editor **`MotionStore`**. It is MARK-owned (`editor/motion/motionStore.ts`), built with `createMotionStore()` once in the shell, and uses the same `useSyncExternalStore` pattern.
  - The shell passes `motion.log.push` (stable) to `Canvas.onClipPlay`. It reads `onAir` and `playTimelines` through `useMotion(sel)` in a tiny Canvas wrapper.
  - The result: a clip playing no longer re-renders the shell.
- **Selector cost.** Every `store.set` (every tick) runs every subscriber's selector. Keep them O(1). Concretely: no `locate()` tree walk per tick; use an id → element index cached per `doc.elements` identity (C7).
- **Targets for HAWK's profiler.** Per sim tick: TestDock 0 renders unless the phase changes, Motion tab 0, Inspector 0, LayersPanel 0, Timeline at most 1 per second. A React Profiler test pins them (§6).

---

## 5. Contract needs (to JARVIS) and requests to other owners

**Contract additions to `DesignerContext` (JARVIS):**

| # | Need | Why / today |
|---|---|---|
| C1 | `actions.setMode(mode: 'live' \| 'sim')` | TestDock's Sample/Live toggle. Today it is local state, `DesignerEditor.tsx:135`. |
| C2 | `actions.motion: MotionStore`: created once by the shell from my `createMotionStore()`; holds `previewStore`, the log, `onAir`, `playTimelines`, `previewEvents`, `tlUi`, `dockView`, `tlPreviewing` | It takes all motion/sim UI state out of shell React state (§4). JARVIS only creates it, passes it to Canvas and reads it for `keyframesOpen` and the record (`tlRef`, `DesignerEditor.tsx:331-356`). |
| C3 | `actions.openMotion()` / `actions.openKeyframes(clipId)` | StepRail, the Inspector, ThemeAssign / CssImport `onAssigned` and the card ⋯ need them. Today: `openAnimate` / `editKeyframes` :797-798, :1550. |
| C4 | `actions.openCssImport(tab)` | The Pro "Import CSS…" item (:148, :1416). |
| C5 | A `step: 'all'` (or `step?: …`) panel option in `slots.ts`, **or** BottomDock renders `<TestDock liveSource={…}/>` directly | TestDock belongs to every step. Today `PanelSlot.step` is required. |
| C6 | `previewMatchId` / `setPreviewMatchId` in the context (if ULTRON's live-source component reads the context) | Today they are local, :257. |
| C7 | `useDesignerElement(id)`: id → element index memoised per `doc.elements` | Cheap per-tick selectors for the Motion tab, the Timeline and FRIDAY's Inspector. |
| C8 | In the new shell: drop the top-bar LIVE/SIM toggle (:1127-1139), point the "Animate" button (:1176) at the Motion step, and move "Event popups" / "Autoplay animations" (:1170-1171) to TestDock ⚙ | One place for test controls. |
| C9 | The status bar's mode label + `engine-phase` (:1454-1455) moves into TestDock. Keep `animate-dock` as the test id of the BottomDock timeline region. | Tests and parity. |
| C10 | Hand over `shell/TestDock.tsx` after W0. I will change `SimControls({ sim: Simulation })` to take `SimulationControls`, since it only uses `.controls`. | Ownership. |

**Requests to other owners** (to post under board §4 when W1 opens):

| # | To | File | Ask |
|---|---|---|---|
| R1 | FRIDAY | `Inspector.tsx:591-618`, `StepEditor` :331, `withAnim` :724 | In the new shell, drop the "Animation" summary section (the Motion tab replaces it). Export the classic `el.anim` editor as `ClassicAnimEditor({ el, edit })` from `inspector/`, so the Motion tab's Pro "More ▸ Classic presets" can render it. FRIDAY could instead register it as panel `motion.classic` (mode `pro`). Old shell unchanged. |
| R2 | ULTRON | `LiveSourceBar.tsx` / `editor/data/*` | A compact live-source component for the TestDock slot: one row, h-8, at most about 520 px. Same behaviour as today's `LiveSourceBar` (defaults, onDefaults, matchId, onMatch, phase, readOnly). Tell me the props, or which context fields it reads. |
| R3 | HAWK | `helpContent.ts`, parity list | Help topics `animate`, `lifecycle` and `keyframes` (`helpContent.ts:66, 86, 100`) need Simple-mode wording, plus new topics `testDock` and `motionGallery`. Add parity rows for M1–M37 and S1–S13 above. |
| R4 | Board / JARVIS | `CssImportDialog.tsx`, `animation/cssImport.ts` | Unowned files. I propose MARK owns them (motion features M34). |
| R5 | User / frozen renderer (optional, not needed for W1) | `renderer/useTimeline.ts:373` | An editor-only optional `TimelinePreview.clip?: TimelineClip` (`const clip = p.clip ?? clipsRef.current?.find(...)`) would let hovering in the gallery play on the real layer without committing. It needs explicit approval because the renderer is frozen. The W1 default works without it (click ▶ = an undoable apply + preview). |

---

## 6. Files I will touch in W1, and the test plan

**Files (all MARK-owned):**

- `editor/AnimatePanel.tsx`
  - Vertical cards; Simple/Pro gating via `useUiMode()`; quick-add popover; ⋯ menu.
  - New optional props `row?: RowKind`, `getScope?: () => BindingScope`, `uiMode?`. The existing props keep working for the tests.
- `editor/animationLibrary.ts`
  - Add `SIMPLE_TRIGGERS` (plain labels) and `triggersFor(row, uiMode?)`.
  - Must not change: `label`, `encodePreset`, `ruleToClip` output.
- `editor/animationEffects.ts`
  - Add `CURATED_EFFECTS` and `EFFECT_CATEGORIES` (tab order). Fix the "150" comment.
  - Must not change: any `build()`.
- `editor/EffectGallery.tsx`: category tabs, Curated/All, aspect-aware thumbnails, ▶ Preview on this layer (new props `onPreview?(effectId)`, `aspect?`).
- `editor/TimelinePanel.tsx`: no feature change. It gets a context wrapper and the throttled scope; the existing props stay.
- `editor/simulation.ts`: add the `killSteal` entry to a Pro list (`SIM_MILESTONES_ALL`) and `SIM_FIRE_GROUPS` metadata for More ▾. No behaviour change.
- `editor/GraphEditor.tsx`, `editor/timelineOps.ts`: no change expected.
- `editor/shell/TestDock.tsx` (after the handover): the TestDock bar, More ▾, layer test chips, log → select, ⚙, `liveSource` slot.
- New: `editor/motion/motionStore.ts` (`createMotionStore`, `useMotion`), `editor/motion/MotionTab.tsx`, `editor/motion/TimelineDock.tsx`, `editor/motion/register.ts` (registers `motion.rules`, `motion.timeline`, `test.bar`). The board table needs a row: `editor/motion/*` → MARK.
- Tests: a new `src/graphics/__tests__/motionSimplify.test.tsx` (MARK-owned, outside HAWK's `simplify/`), unless HAWK prefers to own it.

**Test plan:**

1. **Published output stays identical.** For every curated effect × its trigger kinds, `ruleToClip(...)` deep-equals a snapshot taken before any change. `TRIGGER_LIST` labels and ids are snapshotted (they protect `clip.name`). The `encodePreset` / `decodePreset` round trip holds for all 180 effects.
2. **Catalogue integrity.** Every `SIMPLE_TRIGGERS` id is in `TRIGGERS`. Every `CURATED_EFFECTS` id is in `EFFECTS`. Every `suggestionsFor` / `defaultEffect` effect is curated, or shows through the fallback. The gallery count equals `EFFECT_LIST.length` (180).
3. **AnimatePanel in Simple.**
   - The When list has the 25 plain labels.
   - A saved non-Simple rule (for example `anyDamage`) is still listed and editable.
   - Keyframes and Import CSS are absent in Simple and present in Pro.
   - The existing aria labels and test ids still resolve.
4. **Gallery.** Curated/All toggle, category tabs, search. ▶ calls `exec` once (merge key) and `previewStore.set({ elementId: selected })`. Esc closes.
5. **TestDock.**
   - Sample/Live calls `setMode`.
   - Teams calls `setTeamCount` and writes the pref.
   - The scenario runs. Kill / Knock / Eliminate / Recall and every More ▾ item call the matching control (a mock `SimulationControls`), including heal, pulseFiring, setAliveTeams and killSteal.
   - On air persists.
   - Log entries come from `motion.log`, and clicking one calls `select`.
   - Layer chips fire `trigger.test`.
   - The `liveSource` slot renders in Live.
6. **Render counts.** Mount TestDock + MotionTab + a stub Inspector inside `DesignerProvider`, then `store.set` 20 snapshots that change only `engineState`, with the same phase. Assert TestDock = 0, MotionTab = 0 extra renders. A phase change renders TestDock once. A selection change renders MotionTab once.
7. **Regression.** `animate.test.tsx`, `timelineEditor.test.tsx`, `simulationStage1.test.tsx`, `designerPro.test.tsx`, `designerPolish.test.tsx` and `perfBudget.test.tsx` stay green.
8. **Commands** (in `front/`): `CI=true npx react-scripts test --watchAll=false src/graphics` and `npm run build`. The known failures are not counted: home pricing, TeamLogo ×2, Theme8 Dom kill steal.
9. **Walk-through (HAWK's Playwright).** In Simple: select a team-row layer → Motion → + Add → "Is eliminated (plays once)" → pick Fade from the gallery → TestDock Eliminate → the log shows the row → Ctrl+Z. In Pro: open Keyframes from ⋯, scrub, Curve.

**Open questions for the user** (none block W1):
- Should Simple's quick-add also offer "Smash Point switched on" (`smashPointOn`)? Today it is Pro only, in my list.
- Should TestDock collapse to an icon strip when the window is under about 1280 px wide? My proposal: yes, with More ▾ holding everything.

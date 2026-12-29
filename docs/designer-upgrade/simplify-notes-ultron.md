# ULTRON W0 notes: data connection (design for W1)

Author: ULTRON (data connection). Wave W0, read-only: I changed no source file.
Inputs: [simplify-plan.md](simplify-plan.md), [simplify-board.md](simplify-board.md), [m1-audit.md](m1-audit.md), [field-audit.json](field-audit.json).
File:line references are to the working tree on 2026-12-24. JARVIS is splitting `DesignerEditor.tsx` right now, so its line numbers will move.

**Hard limits kept by this design:**
- No schema or resolver change. `DataRef` (`schema/layoutTypes.ts:40-46`) and `bindings/resolve.ts` / `expr.ts` stay frozen.
- Every path the new UI writes is a plain `bind[prop] = { path, format?, fallback?, prefix?, suffix? }`, exactly as today.
- No relay, backend, socket or request-flow change. No new request: the tournament, round and match lists use the same cached `useCached` calls (`LiveSourceBar.tsx:23-35`), fetched only while Live is on, as today.

---

## 1. Current inventory: every way a user connects data today

### 1a. The `bind` writers (they all produce the same `DataRef`)

| # | Entry point | Where | What it writes |
|---|---|---|---|
| B1 | **Data tab ▸ Bind** button on a field row (picks the prop by value kind, or offers a "Drives…" menu when several fit) | `DataPanel.tsx:111-117` (bind), `:143-162` (button + menu); calls `onBind`, which is `bindField` at `DesignerEditor.tsx:409-414` | `bind[prop] = { ...existing, path }`. **Keeps** format, fallback, prefix and suffix. Undo label `Bind ${prop}`. Also selects the layer. |
| B2 | **Data tab ▸ "Most used" chips** (click = bind, drag = drop) | `DataPanel.tsx:204-229`; list `COMMON_DATA` at `DataPicker.tsx:17-46` | same as B1 |
| B3 | **Drag a field onto a layer** on the canvas, from Data-tab rows or chips | drag start `DataPanel.tsx:133` and `:218`; MIME `DRAG_FIELD` at `Canvas.tsx:22`, accepted `:217`, dropped `:241` → `onDropField` at `DesignerEditor.tsx:417-430` | Kind from the **current value** (`valueKind`), prop from `defaultPropFor(bindablePropsFor(type), kind)`, then `bindField`. A banner explains the result or why nothing fits. |
| B4 | **Inspector ▸ "Connect to data"**: one `BindingRow` per bindable prop | section `Inspector.tsx:572-578`; row `:224-291`; props per type `bindablePropsFor` `:100-111` | Typed path (`:255-267`, rejected unless `isSafePath`) or the DataPicker (`PickerButton` `:172-213`). `setBind` (`:138-144`) **replaces the whole ref**, deletes empty `bind`, and uses merge key `insp:<id>:bind.<prop>`. |
| B5 | **BindingRow options**: Format ("Show as it is"), "Text when data is missing" (fallback), "Text before" (prefix), "Text after" (suffix) | `Inspector.tsx:276-286`; `update()` `:233-238` drops empty keys | patch on the same ref |
| B6 | **DataPicker tree** (in a portal): type a path, use the "Common data" chips, or browse roots with live values | `DataPicker.tsx:100-154`; roots `ROOT_ORDER` `:11-14`; tree `Node` `:60-98`; typed path is checked with `explainBinding` `:101-102, 121-125` | returns a path to whoever opened it (B4, B7, C1, C3, D1) |
| B7 | **"Text inside" ▸ Connect text to data** on shapes | `Inspector.tsx:451` | adds shape text, removes `text`, sets `bind.text = { path }` |
| B8 | **Inline bound card** on the canvas (double-click a bound text): disconnect or rebind | `InlineTextEditor.tsx:45-56` (`BoundCard`) | via the shell's `onDisconnect` / `onRebind` |
| B9 | **Templates, parts and the element factory** pre-bind paths (`item.teamName`, `event.payload.teamTag`…) | `elementFactory.ts:86,97,114` (repeater sources), templates under `templates/` | static `bind` entries |

### 1b. Data that is not a `bind` entry

| # | Mechanism | Where |
|---|---|---|
| C1 | **Only show when…** (`visibleWhen`, a single rule; compound rules are read-only) | `Inspector.tsx:580-582`, `ConditionEditor` `:296-328` (its path comes from the DataPicker) |
| C2 | **styleWhen** rules: style and opacity, plus "Show text instead" with `{{ }}`, and presets | `inspector/StyleWhenSection.tsx:47-52`, `:100-106`, presets `:34-45` (the knocked preset `:39` tests `item.liveState`; see m1-audit defect 3) |
| C3 | **Style values that follow data** (`{ ref }`): gradient stops, fill level, custom CSS | `dataLink.tsx:12-19` (context), `LinkedChip` `:30-43`, `DataNumberField` `:46-57`; provided by `Inspector.tsx:377-380`; used by `GradientEditor.tsx:20,109`, `inspector/FillSection.tsx:44,231,252,255`, `inspector/CustomCssSection.tsx:18` |
| C4 | **`{{ }}` expressions** in text content, "Show text instead" and HTML/CSS layers | hint `Inspector.tsx:464`, problems `:469-471`; `bindings/tokens.ts:14,44,61`; `expr.ts:348` (evaluate), `:360` (problem), `:398` (paths) |
| C5 | **`@when` blocks and `{{ }}` in layer Custom CSS** | `renderer/customCss.ts:6-7,129` |
| C6 | **Repeater**: `item.*`, `rank`, `index`, `parent`; source list, sort path (DataPicker), limit, offset and empty state | `Inspector.tsx:739-775` (sort picker `:752-755`); scope `bindings/index.ts:181-183`; editor preview uses the first item (`scope.ts:74-80`); hint text `Inspector.tsx:576`; `RepeatsNote` `:352-364` |
| C7 | **`event.*`**: an event-driven layer sees the last event of its type, or a sample | `scope.ts:12-30` (sample payloads), `:81-82`; hint `Inspector.tsx:577` |
| C8 | **Fallback, prefix and suffix at render time** | `bindings/index.ts:69-76` (`resolveBinding`: lookup → format → prefix/suffix, else fallback) |
| C9 | **Team logo ↔ flag**: binding `src` to `*.teamLogo` also pulls `*.teamFlag` | `bindings/index.ts:84-87` |
| C10 | **Data source**: Simulation or Live toggle; tournament, round and pinned match | toggle `DataPanel.tsx:174-177`; `LiveSourceBar.tsx:56-133`, mounted at `DesignerEditor.tsx:1212-1221`; a **second** copy is the Document inspector "Live data" section `Inspector.tsx:936-971`, which alone sets `matchMode` (Follow selected or Live match, `:956-962`) |
| C11 | **Diagnostics**: "In this design" connections list, per-row status dot | `DataPanel.tsx:69-93` (`listConnections`), `:255-275`; `explainBinding` `bindings/explain.ts:82-133`; `bindingProblem` `compat.ts:49-74`; Layers bound badge `LayersPanel.tsx:17`; `publishChecks.ts:192-193` |
| C12 | **Desktop-only `local.*`**: sample values in the editor, empty on `/o/` | `bindings/index.ts:64`, `scope.ts:70`, `local.ts:272` (`SAMPLE_LOCAL`); explained at `explain.ts:101-103` |

### 1c. Why it feels hard (from the code, not guesses)
1. **Three places do one job.** The Data tab (B1-B3), the Inspector "Connect to data" (B4-B5) and the DataPicker tree (B6) each present the data differently: categories, raw roots, or a typed path.
2. **Everything is a raw path.** Even the Data tab shows `teams[0].teamName` labels (`fieldCatalog.ts:137`), and `field-audit.json` notes that **0 of 133** fields have a friendly label.
3. **"Which team?" is hidden in the path.** `item.` vs `derived.teams[0].` vs `event.payload.` is the real question an operator answers, but it is only expressed by typing or browsing.
4. **Two field walkers disagree.** `fieldCatalog.ts:99` and `DataPicker.tsx:49` hide different keys and go to different depths (m1-audit defect 5).
5. **The Live pick lives in two places**, and `matchMode` lives in only one of them (C10).
6. **Two write semantics.** B1/B3 keep the ref's options (format, fallback, prefix, suffix). B4 replaces the whole ref. The new card must reproduce both exactly (see §2e).

---

## 2. New design: one **Connect** card

### 2a. What the operator sees (Simple)
```
┌ Show data ───────────────────────────────────────────── ⓘ ┐
│ Show  [ Team name        ▾ ]  for  [ each team (row) ▾ ]  │
│ Now:  “Alpha Wolves”                         into: Text ▾ │  ← "into" only when >1 prop fits
│ ⚠ Empty right now: the match has not started.             │  ← explainBinding message, plain words
│ When empty, show: [ TBD            ]                      │  ← fallback (Simple: it fixes the warning)
│ More ▸  (text before / after, number format)              │
│                                              [Disconnect] │
├───────────────────────────────────────────────────────────┤
│ + Show more data (e.g. hide when eliminated, colour)      │  ← one row per extra bound prop
└───────────────────────────────────────────────────────────┘
```
- **Field ▾** is grouped (Name & logo · Score · Live state · Players), shows each field's live value, and greys out fields that are empty now, with "(empty now)". Each option is **draggable** onto the canvas with the composed path (B3 kept).
- **For ▾** lists only the targets that make sense where the layer sits (computed from its ancestors, `scope.ts:52-84`):

| Context | Targets offered (default first) | Path prefix |
|---|---|---|
| Inside a team list (repeater source `derived.teams`, `live.aliveTeams`, standings…) | each team (this row) | `item` |
| Inside a player list (`live.players`, `item.players`, fraggers, `local.players`) | each player (this row) · this player's team | `item` · `parent` |
| Event-driven layer (`eventTypeFor`, `scope.ts:52-61`) | the team in this event · the player in this event | `event.payload` · `event.payload.player` |
| Anywhere | team at rank #N · top team · last eliminated team · kill leader · observed player (desktop) · this match · this tournament · this round | `derived.teams[N-1]` · `live.topTeam` · `live.lastEliminated` · `live.killLeader` · `local.observed` · `match`/`live` · `tournament` · `round` |

- **Into ▾** comes from `propsForKind(bindablePropsFor(type), kind)` (`compat.ts:79-91`). When there is no value yet, the registry's expected kind is used instead.
- **Live preview** uses `resolveBinding` (`index.ts:69-76`), so it includes the fallback, prefix and suffix. **Empty warning** uses `explainBinding(scope, path)` (`explain.ts:82-133`), which already gives one-sentence reasons: row-only, event-only, desktop-only, list-short, no-selection, disconnected. **Kind problems** use `bindingProblem` (`compat.ts:49-74`). Desktop-only fields carry a "desktop app only" badge (C12).
- **A binding the registry can't express** (a custom path, `[3].players[2]`, a `{{ }}` mix): the card shows "Custom data: `<path>` = value" read-only, with **Edit in Pro**. It never rewrites it.

### 2b. Simple vs Pro

| Simple (Connect card) | Pro (under "More ▸" or the Pro toggle) |
|---|---|
| Field ▾ + For ▾ + rank N | Raw path input with `isSafePath` check (today's `BindingRow`) |
| Live value, empty warning, kind problem | DataPicker tree, typed path, Common-data chips (B6) |
| "When empty, show" (fallback) | Every bindable prop row, including opacity, x, y, width and height |
| More ▸: text before / after, number format (folded) | **All fields** browser: today's Data-tab fields view with search (`DataPanel.tsx:187-253`), virtualised |
| Disconnect, + Show more data | `{{ }}` expressions, styleWhen, `@when` CSS, style `{ ref }` links (C2-C5; FRIDAY's cards, which use my picker) |
| "Check data" list (connections with problems) | Repeater source, sort and offset (FRIDAY's `RepeaterSection`) |
| "Only show when [field] [is / is not / more than] [value]", built from the same registry | Compound conditions, raw `visibleWhen` |

### 2c. The plain-language field registry

**File:** `editor/data/fieldRegistry.ts`. It is pure and editor-only, so it never ships in the `/o/` bundle.

```ts
import type { ValueKind } from '../../bindings/compat.ts';

/** What a "for" target points at. */
export type Subject = 'team' | 'player' | 'match' | 'tournament' | 'round' | 'zone' | 'feed' | 'design';
/** The real shape of the object under a prefix. Leaf names differ per list (derived team `totalKills` vs live team `kills`). */
export type RowShape =
  | 'derivedTeam' | 'standing' | 'liveTeam' | 'rawPlayer' | 'livePlayer' | 'fragger'
  | 'localPlayer' | 'localTeam' | 'eventTeam' | 'eventPlayer' | 'match' | 'tournament' | 'round' | 'live' | 'zone';

export interface FieldDef {
  id: string;                               // 'team.name'
  subject: Subject;
  label: string;                            // 'Team name'
  group: 'Name & logo' | 'Score' | 'Live state' | 'Players' | 'Match' | 'Zone' | 'Design';
  kind: ValueKind;                          // expected kind: picks "into" before any data arrives
  leaf: Partial<Record<RowShape, string>>;  // relative path per shape: { derivedTeam: 'teamName', liveTeam: 'teamName', eventTeam: 'teamName' }
  simple: boolean;                          // listed in Simple; otherwise Pro "All fields" only
  unit?: string;                            // 'kills', '%', 's'
  availability: 'everywhere' | 'desktop' | 'editorOnly'; // from field-audit availability.publishedRuntime / localScope
  synonyms?: string[];                      // search: 'frags' → kills
  description?: string;
  auditId?: string;                         // field-audit.json id, e.g. 'player.killNum'
}

export interface TargetDef {
  id: 'row' | 'rowParent' | 'rank' | 'topTeam' | 'lastElim' | 'killLeader' | 'eventTeam' | 'eventPlayer'
    | 'observed' | 'match' | 'live' | 'tournament' | 'round' | 'zone';
  label(n?: number): string;                // 'each team (this row)', 'team at rank #3'
  subject: Subject;
  shape(ctx: TargetContext): RowShape;      // e.g. the row's shape follows the repeater source
  prefix(n?: number): string;               // 'item', 'derived.teams[2]', 'event.payload'
  available(ctx: TargetContext): boolean;   // inside a team list? an event layer?
  takesN?: boolean;
}

export interface TargetContext { repeaterSource?: string; parentRepeaterSource?: string; eventType?: string | null }

export function compose(t: TargetDef, field: FieldDef, ctx: TargetContext, n?: number): string | null; // `${prefix}.${leaf}` or null
export function parse(path: string, ctx: TargetContext): { target: TargetDef; n?: number; field: FieldDef } | null;
// parse is the EXACT inverse of compose: it returns non-null only when compose(...) === path. Otherwise → "Custom data".
export function fieldsFor(subject: Subject, shape: RowShape, mode: 'simple' | 'pro'): FieldDef[];
```

**Where the words come from.** Nothing is invented; each entry is checked by a test (§6):
- Labels and descriptions: `fieldCatalog.ts:33-72` (`DESCRIPTIONS`) and `:75-80` (`PATH_DESCRIPTIONS`); the `COMMON_DATA` labels at `DataPicker.tsx:17-46`.
- Kind names: `compat.ts:10-12` (`KIND_LABEL`). Prop names for "into": `compat.ts:36-40` (`propLabel`).
- Availability, units and categories: `field-audit.json`, 133 fields, of which 37 have `publishedRuntime: yes`, 13 have a `live.*` path and 20 are local-only. The 51 POST-only fields and the 34 relay-only weapon fields are **not** listed; they are unreachable by a binding.
- Which fields are Simple: the paths the built-in templates really use. A count over `templates/` and `elementFactory.ts` gives `item.playerName` ×16, `teamLogo` ×14, `teamTag` ×13, `totalKills` ×11, `killNum` ×8, `teamName` ×7, `picUrl` ×6, `liveState` ×6, `isAllDead` ×5, `totalPoints` ×4, `healthPct` ×4, and `event.payload.{teamTag,teamLogo,player.playerName,teamName,totalKills,rank,killNum}`. The Simple set is about 25 fields; everything else is Pro.
- Leaf names per shape are taken from the real types: `LiveTeam` and `LivePlayer` (`bindings/live.ts:12-57`), the sample event payloads (`scope.ts:15-28`), and the `local.*` types (`local.ts:33-111`).

**Ownership of the existing catalog.** `fieldCatalog.ts` is not in anyone's ownership row (see request R1). In W1 I keep its `listFields` for the Pro "All fields" browser and its tests (`editorFeatures.test.tsx:393-410`). I also make `DataPicker`'s tree use the same `HIDDEN_KEYS`, which fixes m1-audit defect 5 without changing what resolves.

### 2d. Drag-to-bind kept
- Field ▾ options, Pro "All fields" rows and an optional **FieldChips** strip (for JARVIS's Add dock, "Live data" section) all set `DRAG_FIELD` plus `text/plain` exactly as `DataPanel.tsx:133` does.
- The drop handler stays in the shell, but its logic moves into my pure helper `dropFieldOnLayer(doc, elId, path, scope)` → `{ cmd, prop, message }`. The banner text is the same as `DesignerEditor.tsx:421-429`.
- One improvement, which changes no output: when the value is empty, the helper falls back to the registry's expected kind before `defaultPropFor`. Today an empty sim field always binds `text`.

### 2e. Same `bind` entries: exact write rules
New file `editor/data/bindOps.ts` (pure; each function returns a `Command` through `editElements`, so undo and redo are untouched):

| Function | Replaces | Output (must be byte-identical) |
|---|---|---|
| `connectFieldCmd(doc, id, prop, path)` | `bindField` (`DesignerEditor.tsx:409-414`), used by B1, B2, B3 and the Simple card's Field/For change | `bind[prop] = { ...(el.bind?.[prop] \|\| {}), path }`; label `Bind ${prop}`; no merge key |
| `setBindingCmd(doc, id, prop, ref \| undefined)` | Inspector `setBind` (`Inspector.tsx:138-144`), used by B4, B5, the fallback/prefix/suffix inputs and Disconnect | replace or delete `bind[prop]`; delete `bind` when it is empty; label `Bind ${prop}` / `Unbind ${prop}`; merge key `insp:${id}:bind.${prop}` (typing in the fallback box coalesces into one undo step, as today) |
| `patchBindingCmd(doc, id, prop, patch)` | `BindingRow.update` (`Inspector.tsx:233-238`) | `{ ...ref, ...patch }` with `undefined` / `''` keys deleted, then `setBindingCmd` |

A golden test runs each old path and each new path on the same documents and compares the resulting docs with `toEqual`.

---

## 3. LiveSourceBar → the Test bar's Live toggle

**Today:** a red strip under the top bar while Live is on (`DesignerEditor.tsx:1212-1221`); a second, partial copy in Document ▸ Live data (`Inspector.tsx:936-971`); and the Sim/Live toggle inside the Data tab (`DataPanel.tsx:174-177`).

**New:** MARK's TestDock owns the `[ Sample | Live ]` toggle. When Live is on, it embeds my component next to it:

```
Bottom Test bar:  [Sample|Live●]  PMGC 2026 · Finals · Follow selected match  ● connected · live  ▾
                                  └── click: popover with Tournament ▾  Round ▾  Match ▾ (Follow selected | Match 1 · Erangel …)
                                                         Pro: "Published overlay uses" Follow selected | Live match   (matchMode)
                                                         one-line hint (the same 3 texts as LiveSourceBar.tsx:115-121)
```

**What I provide** (`editor/data/LiveSourcePicker.tsx`):
```ts
/** Pure view: the same props as today's LiveSourceBar, plus matchMode. Testable without the shell. */
export function LiveSourcePickerView(p: {
  defaults: LayoutDefaults; onDefaults(patch: Partial<LayoutDefaults>): void;
  matchId: string | null; onMatch(id: string | null): void;
  phase?: string; readOnly?: boolean;
  variant: 'chip' | 'bar';          // chip = TestDock (collapsed + popover), bar = legacy strip
  showMatchMode?: boolean;          // Pro
}): JSX.Element;
/** Connected version for TestDock: reads useDataSource() from DesignerContext. MARK writes <LiveSourcePicker />. */
export function LiveSourcePicker(props: { variant?: 'chip' | 'bar' }): JSX.Element | null; // null unless mode === 'live'
```
- **Behaviour is unchanged:** changing the tournament clears the round and the pinned match (`LiveSourceBar.tsx:87`); changing the round clears the pinned match (`:98`); `PHASE_TEXT` (`:42-54`); and the error line (`:131`).
- `data-testid="live-source-bar"` and `"live-phase"` are kept, so `liveSource.test.tsx` passes unchanged.
- `LiveSourceBar.tsx` stays as a thin wrapper, `variant="bar"`, until W3. It also keeps exporting `useTournamentList`, `useRoundList`, `useMatchList` and `matchLabel`, which `Inspector.tsx:25` imports.
- **Bandwidth:** it uses the same three cached GETs, and only while Live is on. Nothing is fetched in Sample mode, and no polling is added. The engine options (`DesignerEditor.tsx:281-285`) are untouched.
- **Text request (R6):** `explain.ts:110-113` tells users to "Pick one in the LIVE DATA bar". In the new shell that should read "in the Test bar ▸ Live".

---

## 4. Performance: what recomputes on every engine tick

**Facts.**
- Every engine flush builds a new state object: `{ ...data, status, derived: derived.view(data) }` (`overlayClient/engine.ts:212-215`). Unchanged slices (tournament, round, matches) keep their identity; `matchData` and `status` change on each live update or sim step.
- The Designer subscribes without `dataOnly` (`DesignerEditor.tsx:294-295`, `overlayClient/react.ts:52`).
- `derived` is a set of **lazy getters**, memoised per input (`overlayClient/derived.ts:79-95`).

**Hot spots, ranked:**

| # | What | Where | Cost per tick |
|---|---|---|---|
| P1 | `listFields(scope)`: a full walk up to 1,500 fields; `scope` is a new object each tick | `DataPanel.tsx:104` via `timelineScope` (`DesignerEditor.tsx:336-339`) | Walks `Object.keys(derived)`, which **forces all 9 lazy derived getters** (fraggers, overallStandings, rankedStandings, matchFraggers, wwcd…). Most are never otherwise needed, so this defeats `derived.ts` laziness. It then re-renders up to 300 rows per open category. Only while the Data tab is open. |
| P2 | `listConnections`: for **every bound element**, `scopeForElement` → `buildScope` plus `resolveRepeaterItems` (filter + sort) for each repeater ancestor | `DataPanel.tsx:69-93, 106` | O(bound × repeater sort) per tick. It is computed even when the "In this design" view is hidden, because the tab label shows the count. |
| P3 | Inspector `scope` + `dataLink` memo rebuilt each tick → every `BindingRow` (resolveBinding + explainBinding + bindingProblem) and every `useDataLink` consumer re-renders, and so does the whole Inspector, because `props.state` changes | `Inspector.tsx:371-380`; props from `DesignerEditor.tsx:1382-1384` | The whole Inspector tree is re-rendered on every tick (FRIDAY's area too) |
| P4 | Open DataPicker: `Node` children memo keyed on `value` identity, so each open branch rebuilds; `COMMON_DATA` (27 paths) resolved each render | `DataPicker.tsx:64-75, 130` | small–medium, only while open |
| P5 | `DataPanel` "Most used": 27 `resolvePathDetailed` plus a `fields.find` (O(n)) each | `DataPanel.tsx:208-211` | O(27 × fields) per tick |

**Fixes, all in my files, with no change to data flow:**
1. **Registry first, walking second.** The Simple card never walks the scope. It resolves only the bound path, plus the values shown in the Field ▾ dropdown, and only while it is open. About 25 lookups.
2. **Throttled scope.** `useElementScope(elementId, { throttleMs: 250 })` (`editor/data/useElementScope.ts`) reads the engine through JARVIS's selector store and recomputes `scopeForElement` at most 4 times a second, and only when the element's own inputs change: doc identity, ancestor chain, event type. Previews at 4 Hz look live; the canvas itself still renders every tick.
3. **Shape-keyed field list (Pro All fields).** `listFields` is recomputed only when a cheap **shape signature** changes: roots present, plus each list's `length > 0`, plus the first-item key set for the roots shown. That signature is checked at most once a second. Row values are read lazily by each visible row through the throttled scope. Rows are **virtualised** (fixed 26 px rows, windowed by `scrollTop`, no new dependency). The `derived` root is walked only when its category is expanded; collapsed categories cost nothing, which keeps `derived.ts` lazy.
4. **Connections on demand.** The count badge comes from `bindingsOf` over the doc (no resolve). Statuses are computed only while "Check data" is open, at 1 Hz, and repeater item scopes are cached **per repeater id per tick**, not per element.
5. **Picker snapshot.** The DataPicker resolves against a scope **snapshot taken when it opens**, refreshed at 1 Hz, so an open tree stops rebuilding on every flush.
6. **"Most used"** becomes registry-driven: a Map lookup, not `fields.find`.

**How it is measured (with HAWK's baseline):** React Profiler commit counts for `DataPanel`/`ConnectCard` and `Inspector` over 10 s of sim ticks, plus `engine.perf()` (`derived.ts`) executions for `fraggers`, `overallStandings` and `rankedStandings` with the Data tab open. Target: those three stay at 0 executions per tick unless a layer uses them.

---

## 5. Contract needs from JARVIS (and requests to other owners)

### 5a. `shell/DesignerContext.tsx` (JARVIS)
1. `useDocSelector(sel)`, `useSelection()`, `useExec()`, `useReadOnly()`, `useUiMode()`: selector hooks on `useSyncExternalStore`, as planned.
2. **Engine store with selector and throttle:** `useEngineSelector(sel, { throttleMs? })` over `{ state, lastEvents, feed, mode }`. It is fed from the same `engineState` / `lastEvents` / `feed` the editor already has (`DesignerEditor.tsx:296-308`). It is a store, not props, so my card doesn't re-render the Inspector, and the Inspector doesn't re-render my card.
3. **`useDataSource()`** → `{ mode, setMode, defaults, setDefaults, previewMatchId, setPreviewMatchId, phase, liveReady, connected, staleForMs }`. Today these are editor locals (`DesignerEditor.tsx:281-297`, `:1213-1221`, `:1244-1246`). The setters must stay the existing ones, so the request flow is untouched.
4. The **drop hook**: the shell's `onDropField` calls `dropFieldOnLayer` from `editor/data/bindOps.ts` (same banners). Alternatively, the shell lets a slot register a drop handler for `DRAG_FIELD`.
5. A **StepRail jump** to ③ Data opens RightDock ▸ Data with `data.connect` focused. With nothing selected, it shows "Pick a layer", "Check data" and FieldChips. This replaces `goToStep('data')` → `setLeftTab('dataPanel')` (`DesignerEditor.tsx:1062`).
6. **Flag**: the old Data tab and LiveSourceBar stay mounted when `ss.designer.newShell` is off.

### 5b. `shell/slots.ts` registrations (ULTRON)
| id | dock / tab | step | mode | renders |
|---|---|---|---|---|
| `data.connect` | right / Data | data | simple | Connect card (§2a) |
| `data.showWhen` | right / Data | data | simple | "Only show when" built from the registry; the Pro raw editor sits inside it |
| `data.bindings` | right / Data ▸ More | data | pro | today's `BindingRow` per prop (B4/B5), moved into `editor/data/BindingRows.tsx` |
| `data.fields` | right / Data ▸ More, and left Add ▸ Live data (JARVIS chooses) | data | pro | All fields browser (virtualised) |
| `data.check` | right / Data | data | simple | "Check data" (connections with problems) |
| `test.liveSource` | bottom / TestDock | — | simple | `<LiveSourcePicker variant="chip" />`, embedded by MARK |

The slot `render` needs `{ elementId: string | null }`. Everything else comes from context.

### 5c. Requests to post on the board (section 4)
| # | From → To | File | Ask and why |
|---|---|---|---|
| R1 | ULTRON → JARVIS | ownership table | Add `bindings/fieldCatalog.ts` to ULTRON (unowned; my registry and the All-fields list use it). Confirm `editor/scope.ts` and `editor/Canvas.tsx` owners; I only **import** `scopeForElement`, `eventTypeFor` and `DRAG_FIELD`. |
| R2 | ULTRON → FRIDAY | `Inspector.tsx` | Move `bindablePropsFor` (`:100-111`) into `bindings/compat.ts` (mine; I add it in W1) and re-export it from Inspector. This removes the `DataPanel → Inspector` import (`DataPanel.tsx:20`) and keeps `DesignerEditor`'s import working. |
| R3 | ULTRON → FRIDAY | `Inspector.tsx` | In the new shell, leave the Data tab to my slots: "Connect to data" `:572-578`, `BindingRow` `:224-291`, `PickerButton` `:172-213`, "Only show when" `:580-582`, Document ▸ Live data `:936-971`. Keep all of them in the old shell until W2. `PickerButton` becomes `editor/data/FieldPickerButton.tsx`, re-exported for `ConditionEditor`, `RepeaterSection` (`:752`) and Text inside (`:451`). |
| R4 | ULTRON → FRIDAY | `Inspector.tsx:377-380` | Wrap the inspector with my `<DataLinkProvider elementId>` (in `dataLink.tsx`), which uses the throttled scope, instead of building `dataLink` from `props.state`. This fixes P3 for C3 consumers. |
| R5 | ULTRON → MARK | `shell/TestDock.tsx` | Own the Sample/Live toggle (moved from `DataPanel.tsx:174-177`), and embed `<LiveSourcePicker />` beside it when Live is on. |
| R6 | ULTRON → JARVIS (owner of `bindings/explain.ts` is unassigned) | `explain.ts:110-113` | In the new shell only, change the wording "LIVE DATA bar" to "Test bar ▸ Live". This is a message string; behaviour is unchanged. Otherwise assign `explain.ts` to ULTRON. |
| R7 | ULTRON → HAWK | `helpContent.ts` topics `data`, `dataPanel`, `liveData` (`:237`, `:356`, `:315`) | Rewrite the help text for the Connect card and Test bar at the end. Parity list: B1-B9 and C1-C12 above. |
| R8 | ULTRON → JARVIS | `progress.ts:44` | Keep the step id `data` and "Connect data". The Simple card's empty state keeps the phrase "Connect to live data", so `designProgress.test.tsx:28` and `designerPolish.test.tsx:188` keep passing. |

---

## 6. Files and test plan

### 6a. Files I will create or touch in W1
| File | New? | What |
|---|---|---|
| `editor/data/fieldRegistry.ts` | new | `FieldDef`, `TargetDef`, `compose`, `parse`, `fieldsFor`, plus about 25 Simple and about 80 Pro entries |
| `editor/data/bindOps.ts` | new | `connectFieldCmd`, `setBindingCmd`, `patchBindingCmd`, `dropFieldOnLayer` |
| `editor/data/useElementScope.ts` | new | throttled `scopeForElement` via the engine selector |
| `editor/data/ConnectCard.tsx` | new | Simple card (§2a) |
| `editor/data/ShowWhenCard.tsx` | new | registry-based single-rule `visibleWhen` (raw `ConditionEditor` under Pro) |
| `editor/data/BindingRows.tsx` | new | today's `BindingRow`, moved for the Pro view |
| `editor/data/FieldPickerButton.tsx` | new | today's `PickerButton` + DataPicker portal |
| `editor/data/AllFields.tsx` | new | virtualised field browser (replaces `DataPanel` fields view) |
| `editor/data/CheckData.tsx` | new | on-demand connections list |
| `editor/data/LiveSourcePicker.tsx` | new | §3 |
| `editor/data/FieldChips.tsx` | new | draggable Simple fields for the Add dock |
| `editor/data/register.ts` | new | `slots.ts` registrations |
| `editor/DataPanel.tsx` | touch | old-shell wrapper composed from the new parts; keep the `listConnections` export (tested) |
| `editor/DataPicker.tsx` | touch | snapshot scope, shared `HIDDEN_KEYS`; `COMMON_DATA` kept as an export |
| `editor/dataLink.tsx` | touch | add `DataLinkProvider` (throttled) |
| `editor/LiveSourceBar.tsx` | touch | becomes a wrapper over `LiveSourcePickerView`; list hooks stay exported |
| `bindings/compat.ts` | touch | add `bindablePropsFor` (R2); `kindForField` helper |
| `bindings/fieldCatalog.ts` | touch, if R1 is granted | shared hidden keys; descriptions reused by the registry |

### 6b. Tests (new, under `__tests__/simplify/data/*`, written with HAWK; HAWK owns the folder)
1. **Golden bind parity:** for a set of docs (text, image, bar, shape-with-text, inside a repeater, inside an event layer), the old writers (`bindField` logic, Inspector `setBind`, `BindingRow.update`) and the new `bindOps` produce `toEqual` documents and the same undo labels and merge keys.
2. **compose/parse round trip:** for every (target, field, n ∈ {1, 3, 16}) where `compose` is not null, `parse(compose(...))` gives back the same triple. Any path that `compose` can't produce (`derived.teams[0].players[2].killNum`, `{{ }}`) parses to null, so it stays "Custom data".
3. **The registry is real:** every Simple path resolves (`resolvePathDetailed(...).found`) in a **simulation** scope. That scope comes from `createSimulation()` (`simulation.ts:255`), inside the matching repeater or event context (`scopeForElement`). The exceptions are `availability: 'desktop'` paths, which must resolve in `SAMPLE_LOCAL`. Every `auditId` exists in `field-audit.json`.
4. **The Connect card** renders "Show [Team name] for [each team]" inside a `derived.teams` repeater; shows `Now: “…”`; shows the `explainBinding` message for an empty field; writing the fallback gives `bind.text.fallback`; Disconnect deletes `bind`. A custom path shows read-only.
5. **Drag:** an option's `dragstart` sets `DRAG_FIELD` to the composed path. `dropFieldOnLayer` picks the same prop as today for every kind in `editorFeatures.test.tsx:383-391`, and the registry's kind when the value is empty.
6. **LiveSourcePicker:** the existing `liveSource.test.tsx` scenarios pass against both variants. In Sample mode `api.get` is called **0 times** (no-bandwidth check).
7. **Perf:** with a mocked engine store pushing 20 states, the `ConnectCard` commit count is ≤ 6 (250 ms throttle over 1 s fake time), and the Inspector commits 0 times from engine pushes in the new shell. A `derived` stub with counting getters shows `fraggers` is never read while Data ▸ All fields is collapsed.
8. **Regression:** the existing `editorFeatures` "data binding checks", `designerUi.test.tsx:86-130` (BindingRow and DataPicker via "Connect to live data") and `designerOps.test.ts:199` keep passing, because the old shell is untouched until W2.

Verification commands (plan rule 6): `cd front; CI=true npx react-scripts test --watchAll=false src/graphics` and `npm run build`. Known failures that don't count: home pricing, TeamLogo ×2, Theme8 Dom kill steal.

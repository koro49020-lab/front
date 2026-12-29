# FRIDAY: W0 design notes (Inspector and styling)

Author: FRIDAY. Wave: W0 (read-only). These notes are the plan for W1. Read with [simplify-plan.md](simplify-plan.md) and [simplify-board.md](simplify-board.md).
All paths are under `front/src/graphics/` unless stated otherwise. Line numbers are as of 2026-12-24, before JARVIS's W0 split.

---

## 1. Current inventory

### 1.1 How the Inspector is mounted today
- Mounted at `editor/DesignerEditor.tsx:1376-1399`. It gets 21 props: `doc`, `selected`, `state`, `lastEvents`, `feed`, `exec`, `onSelect`, `name/onRename`, `defaults/onDefaults`, `fontLibrary`, `onOpenAnimate`, `documentExtra`, `assets`, `assetBase`, `onAdjustImage`, `distort/onDistort`, `onEditCssLayer`, `onEditCodeLayer`, `disabled`.
- The component is `InspectorImpl` (`Inspector.tsx:368`), wrapped in `memo` at `Inspector.tsx:626`.
- It routes on the selection (`Inspector.tsx:382-384`):
  - nothing selected → `DocumentInspector` (`:796`);
  - more than one → `AlignBar` + `MultiInspector` (`:770`);
  - one element → the per-type stack (`:395-622`).
- The theme swatches come from `SwatchContext.Provider` at `DesignerEditor.tsx:1071`, built at `:905-914`.
- Exports that other files use, which must keep working:
  - `bindablePropsFor` (`Inspector.tsx:100`), used by `DataPanel.tsx:20` and `DesignerEditor.tsx:83`;
  - `PickerButton` (`:174`), used by `InlineTextEditor.tsx:14` and `TimelinePanel.tsx:34`;
  - `ConditionEditor` (`:295`), used by `TimelinePanel.tsx:34`;
  - `parseFilter` / `composeFilter` (`:639`, `:647`).
- Tests that render `Inspector` directly: `__tests__/designerUi.test.tsx:61`, `inspectorRadius.test.tsx:32` and `expr.test.tsx:182` ("Change style when…").

### 1.2 Every Section, with file:line

| # | Section title | Defined at | Rendered at (Inspector.tsx) | Shown for | What it holds |
|---|---|---|---|---|---|
| A | (Align bar, not a Section) | `StylePanels.tsx:189` | `:383` | single and multi | align ×6 (single = to stage); distribute h/v (3+); W= H= match (2+); "to stage" toggle |
| 1 | `{el.type}` header | `Inspector.tsx:399-407` | — | every single element | Name; "↑ in parent" link; `RepeatsNote` (`:353`) inside a list |
| 2 | Position & size | `:409-430` | — | every single element | X Y W H, Rotation, Opacity %; Visible/Hidden, Locked, Proportions lock; Order ⤓ ▼ ▲ ⤒ |
| 3 | Transform | `inspector/TransformSection.tsx:41-131` | `:432` | every single element | Scale X/Y (or linked), Skew X/Y, Flip H/V, Anchor 3×3, corner pin (Δx/Δy ×4) + "Distort on canvas", Reset |
| 4 | Attach text | `:434-444` | — | every single element | `ToolbarMenu` of ready-made text (`textPresets.ts:99 presetsFor`, `:113 presetMenu`, `:155 attachTextCmd`) |
| 5 | Text inside (add) | `:446-455` | — | rect/ellipse/polygon/path with no text yet (`shapeText.ts:13 canHoldText`, `:16 hasShapeText`) | "+ Add text", "Connect text to data", canvas tip |
| 6 | Text / Text inside | `:457-492` | — | text, and a shape that holds text | (shape only: text BindingRow + Inner spacing); Content textarea with `{{ }}` token problems (`:472`); Font (theme-ref chip or FontPicker `FontPicker.tsx:65`); Size, Weight, Align, V-align, Line height, Letter spacing, Case; Color (`StyleColor :151`); Remove text (shape) |
| 7 | Text style | `inspector/TextStyleSection.tsx:40-73` | `:494` | same as 6 | When it does not fit (4 modes); Outline colour + width; Text shadow (`ShadowField.tsx:29`); Gradient text (`GradientEditor.tsx:17`) |
| 8 | Colour & outline | `inspector/FillSection.tsx:65-224` | `:496-506` | rect, ellipse, line, polygon, path, group, repeater | Tabs Colour / Gradient / Image (Image only for frames, `imageOps isFrame`); Fill (`StyleColorField :43`); gradient editor; frame image (choose, reposition, remove, URL, Fit, Zoom, Pos X/Y, image opacity, reset, Frame shape); **Fill by data** (`:229`, rect and ellipse only): value, max, direction, empty part; Stroke, Stroke width, Radius (rect/group/repeater), Shadow |
| 9 | Bar | `:507-516` | — | progress, healthBar | Track (fill), Bar color, Radius, Max |
| 10 | Image | `inspector/ImageSection.tsx:29-107` | `:518` | image, teamLogo, playerAvatar, flag, video | data-source note; Source and Fallback (library / URL / remove); teamLogo logo↔flag switch; Fit; Position X/Y; Radius; Grayscale |
| 11 | Icon | `:520-525` | — | icon | Icon select (`ICONS`), Color |
| 12 | HTML + CSS | `:527-534` | — | css | character counts; "Edit HTML / CSS…" → `onEditCssLayer` → `CssImportDialog` → `HtmlCssLayerPanel.tsx:111` |
| 13 | Code | `:535-544` | — | code | lang + size + compiled state; `CodeRunLine` (`:976`); sandbox note; "Edit code…" → `CodeLayerPanel.tsx:47` |
| 14 | Map | `MapSection :655-687` | `:545` | map | Picture, View/follow, Dot size, Zoom (observed), show zone/names/dead |
| 15 | Built-in graphic | `BuiltinSection :689-722` | `:546-548` | builtin | Theme (allowed-themes filter), Graphic, Hue/Sat/Bright/Contrast/Gray sliders, Reset colors |
| 16 | List (repeater) | `RepeaterSection :732-768` | `:550-566` | repeater | Source, Limit, Offset, Direction, Columns, Gap, Item W/H, Sort by (+dir, ✕), Rows past the box, "+ Empty-state layer" |
| 17 | Effects | `StylePanels.tsx:40-115` | `:568` | every single element | Blend mode; add effect ×8 types; per effect: enable, reorder, remove, colour, opacity, X/Y, blur, size, choke, stroke position, blend, gradient |
| 18 | Mask & clipping | `StylePanels.tsx:117-175` | `:569` | every single element | Clip to layer below; Mask shape (rect/ellipse/presets/path), Radius, Invert; **Crop** (x/y/w/h %) for image, teamLogo, playerAvatar, flag |
| 19 | Custom CSS | `inspector/CustomCssSection.tsx:17-60` | `:570` | every type except builtin | textarea, `{{ }}`, `@when`, problems, "+ Data" |
| 20 | Connect to data | `:572-578` | — | every single element | `BindingRow` (`:223`) per `bindablePropsFor(type)`: path, picker, live value, why-empty, problem, format, fallback, prefix, suffix |
| 21 | Only show when… | `:580-582` | — | every single element | `ConditionEditor` (`:295`): one path rule or a compound read-only |
| 22 | Change style when… | `inspector/StyleWhenSection.tsx:47-132` | `:584-589` | every single element | rules: condition, text colour or fill, gradient, outline, show-text-instead, opacity, greyscale; "active now"; + Rule; presets (`:34`) |
| 23 | Animation | `:591-619` | — | every single element | `describeAnimations` (`AnimatePanel.tsx:330`) summary; "Edit animations" → `onOpenAnimate`; Classic presets: Enter/Exit `StepEditor` (`:331`), Show on event, Hold ms (`withAnim :724`) |
| 24 | `N elements` | `MultiInspector :770-790` | `:384` | more than one selected | X Y W H only (empty = mixed) |
| 25 | Document | `:817-821` | — | nothing selected | Layout name |
| 26 | Canvas | `:822-863` | — | nothing selected | Size preset, Width/Height, aspect, Background colour, Background image, Grid size, Margin guide, Grid / Snap / Safe area |
| 27 | Theme | `:864-897` | — | nothing selected | Style kits (`STYLE_KITS`), "Use the tournament's colours", 6 colours (`THEME_COLORS :794`), Font family |
| 28 | Stylesheet | `StylesheetSection :906-933` | `:898` | nothing selected | layout-wide CSS + problems |
| 29 | Live data | `LiveDataSection :936-973` | `:899` | nothing selected | Tournament, Round, Match mode |
| 30 | (documentExtra) | `DesignerEditor.tsx:940` `ThemeSection` | `:900` | nothing selected | custom-theme assignment (owned by JARVIS's file) |

### 1.3 By element type (single selection), in today's render order
Every type gets: A, 1, 2, 3, 4, 17, 18, 20, 21, 22 and 23. Every type except builtin also gets 19. The type-specific sections are:
- **text:** 6, 7.
- **rect, ellipse:** 5 or 6+7, then 8 (frame image tab and Fill by data).
- **polygon, path:** 5 or 6+7, then 8 (frame image tab, no Fill by data, no Radius).
- **line:** 8 (Colour/Gradient only, no text, no radius).
- **group:** 8 (Colour/Gradient, stroke, radius, shadow).
- **repeater:** 8 + 16. Its bindings are only visible/opacity/x/y (`:109`).
- **image, teamLogo, playerAvatar, flag:** 10, plus crop in 18.
- **video:** 10 (no crop in 18).
- **progress, healthBar:** 9.
- **icon:** 11.
- **css:** 12. **code:** 13. **map:** 14.
- **builtin:** 15 (no 19).
- **component:** no type-specific section today. This is an existing gap; it is not added here.
- **Multi-select:** A + 24.
- **Nothing selected:** 25, 26, 27, 28, 29, 30.

`textPresets.ts`, `shapeText.ts`, `FontPicker.tsx`, `HtmlCssLayerPanel.tsx` and `CodeLayerPanel.tsx` are helpers or dialogs. Sections 4, 5, 6, 12 and 13 call them, and they need **no internal change** in W1.

---

## 2. New structure: RightDock tabs Style | Data | Motion

### 2.1 Rules
- Each card is a fold (`inspector/Card.tsx`, new). The fold state is remembered per card id in `localStorage['ss.designer.card.<id>']`.
- Each card has a `mode` (`simple` or `pro`). A field inside a simple card can also be pro: it is wrapped in `<ProOnly>`.
- **Simple** shows only the cards tagged simple: **Text, Colour, Size & position**, plus ULTRON's **Show data** (Data tab) and MARK's **Animate** (Motion tab).
- Type cards (Picture, Bar, Icon, List, Map, Built-in) are tagged **simple** where they are that type's main control. The plan says "Inspector cards are limited to Text, Colour, Size", but without these an image layer would have no way to choose its picture in Simple. ⇒ **Decision for the user/JARVIS:** treat the one main card per type as part of "Colour" (the "look" card). I list them as simple below; this is easy to flip in `cards.ts`.
- **Pro** shows the same cards, plus **More ▸**, a fold that holds every pro card.
- **Pro-feature notice (Simple):** if the layer already uses a pro feature (effects, mask, customCss, styleWhen, xform, classic `anim`), Simple shows one line: "This layer also has: Effects, Custom CSS. Switch to Pro to edit." Nothing is ever hidden silently.
- The header strip is always shown and is not a card: name, ↑ parent, RepeatsNote, Hidden and Locked toggles, and the type and id.
- The Align bar moves into the header strip (it might instead go to JARVIS's floating mini toolbar; I keep it in the strip until JARVIS says otherwise).

### 2.2 Style cards per element type

Each entry gives the card name, its mode, and what it holds (with today's sections in brackets). Then it lists what goes under **More ▸ (pro)**.

**text**
- **Text** (simple): Content; Font, Size, Weight, Align; "When it does not fit"; "+ Ready-made text ▾" [4]. Pro rows: V-align, Line height, Letter spacing, Case.
- **Colour** (simple): Text colour with theme swatches; Gradient text [7].
- **Size & position** (simple): X Y W H, Rotation, Opacity, Proportions, Order [2].
- More ▸: **Outline & shadow** [7: outline, text shadow], **Transform** [3], **Effects** [17], **Mask** [18], **Change style when…** [22], **Custom CSS** [19].

**rect, ellipse, polygon, path** (shape, also a frame)
- **Colour** (simple): Colour/Gradient/Image tabs, Fill, Stroke, Stroke width, Corners [8]. Pro rows: Frame image details (zoom, position, opacity, frame shape) and **Fill by data** [8].
- **Text** (simple, once the shape has text): Text inside [5/6]. Pro: Inner spacing.
- **Size & position** (simple) [2].
- More ▸: **Outline & shadow** [8 shadow, 7 for text inside], **Transform** [3], **Effects** [17], **Mask** [18], **Change style when…** [22], **Custom CSS** [19].

**line**
- **Colour** (simple): Fill/Gradient, Stroke, Stroke width [8].
- **Size & position** (simple).
- More ▸: Shadow, Transform, Effects, Mask, Change style when…, Custom CSS.

**group**
- **Colour** (simple): Fill/Gradient, Stroke, Corners [8].
- **Size & position** (simple).
- More ▸: Shadow, Transform, Effects, Mask, Change style when…, Custom CSS.

**repeater**
- **List** (simple): Source, Limit, Direction [16]. Pro rows: Offset, Columns, Gap, Item W/H, Sort, Rows past the box, Empty-state.
- **Colour** (simple) [8].
- **Size & position** (simple).
- More ▸: Shadow, Transform, Effects, Mask, Change style when…, Custom CSS.

**image, teamLogo, playerAvatar, flag, video**
- **Picture** (simple): Source, Fit, logo↔flag switch [10]. Pro rows: Fallback, Position X/Y, Grayscale.
- **Colour** (simple): Corners (radius) only, with "Show data" next to it. Note: images have no fill colour.
- **Size & position** (simple).
- More ▸: **Crop & mask** [18: crop + mask], Transform, Effects, Change style when…, Custom CSS.

**progress, healthBar**
- **Colour** (simple): Bar colour, Track, Radius [9].
- **Bar** (simple): Max [9].
- **Size & position** (simple).
- More ▸: Transform, Effects, Mask, Change style when…, Custom CSS.

**icon**
- **Icon** (simple): Icon picker [11].
- **Colour** (simple): Colour [11].
- **Size & position** (simple).
- More ▸: Transform, Effects, Mask, Change style when…, Custom CSS.

**map**
- **Map** (simple): Picture, View, Dot size, Zoom, toggles [14].
- **Size & position** (simple).
- More ▸: Transform, Effects, Mask, Custom CSS, Change style when….

**builtin**
- **Built-in graphic** (simple): Theme, Graphic [15]. Pro rows: recolor sliders and Reset.
- **Size & position** (simple).
- More ▸: Transform, Effects, Mask, Change style when…. No Custom CSS, the same as today.

**css**
- **HTML + CSS** (pro): counts, Edit… [12].
- **Size & position** (simple).
- More ▸: Transform, Effects, Mask, Change style when…, Custom CSS.
- In Simple the card shows only "HTML layer: switch to Pro to edit".

**code**
- **Code** (pro): status, Edit… [13].
- **Size & position** (simple).
- More ▸: the same as css.

**component**
- **Size & position** (simple).
- More ▸: the generic set, the same as today.

**Multi-select:** see §3.

**Nothing selected** (Document)
- **Theme** (simple): style kits, tournament colours, 6 colours, font [27].
- **Canvas** (simple): Size preset, Background colour and image [26]. Pro rows: custom W/H, Grid size, Margin, Grid / Snap / Safe area.
- More ▸: **Layout name** [25] (it is also in JARVIS's TopBar), **Stylesheet** [28], **Custom theme** [30, JARVIS's `documentExtra` node passed through].

### 2.3 Data and Motion tabs: what moves out of Style

| Today | Goes to | Owner of the UI |
|---|---|---|
| 20 Connect to data (`BindingRow`) | Data tab, "Show data" card | ULTRON (Connect card) |
| 21 Only show when… (`ConditionEditor`) | Data tab, "Show only when" card (pro) | ULTRON |
| 29 Live data (tournament/round/match) | Data tab with nothing selected / Test bar Live toggle | ULTRON |
| 5 "Connect text to data" button | Data tab (the Text card links to it: "Show data ▸" jumps to the Data tab) | ULTRON |
| 23 Animation summary + Edit animations | Motion tab, "Animate" card | MARK |
| 23 Classic presets (Enter/Exit/Show on event/Hold) | Motion tab, pro card "Classic presets" | MARK |
| 8 Fill by data | **stays in Style**: Colour card, pro row (it is a fill mode; it uses `DataNumberField` from ULTRON's `dataLink.tsx`) | FRIDAY |
| 22 Change style when… | **stays in Style**: More ▸ | FRIDAY |

### 2.4 Parity: every current section → its new card (no feature lost)
| Today | New home | Mode |
|---|---|---|
| A Align bar | Style header strip | simple (distribute and match are pro rows) |
| 1 Header | Style header strip | always |
| 2 Position & size | Size & position | simple |
| 3 Transform | More ▸ Transform | pro |
| 4 Attach text | Text card "+ Ready-made text ▾"; for layers without text, in the header strip | simple |
| 5 Text inside (add) | Text card (empty state) + Data tab link | simple |
| 6 Text | Text card (V-align, line height, spacing, case are pro rows) | simple |
| 7 Text style | fit → Text card (simple); outline and shadow → More ▸ Outline & shadow (pro); gradient text → Colour card (simple) | mixed |
| 8 Colour & outline | Colour card; frame-image details, Fill by data → pro rows; shadow → More ▸ | simple + pro |
| 9 Bar | Colour + Bar cards | simple |
| 10 Image | Picture card (Fallback, Position, Grayscale pro) | simple |
| 11 Icon | Icon + Colour cards | simple |
| 12 HTML + CSS | HTML + CSS card | pro |
| 13 Code | Code card | pro |
| 14 Map | Map card | simple |
| 15 Built-in graphic | Built-in card (recolor pro) | simple |
| 16 List | List card (only source/limit/direction simple) | simple + pro |
| 17 Effects | More ▸ Effects | pro |
| 18 Mask & clipping | More ▸ Mask (images: "Crop & mask") | pro |
| 19 Custom CSS | More ▸ Custom CSS | pro |
| 20, 21, 29 | Data tab (ULTRON) | — |
| 22 Change style when… | More ▸ Change style when… | pro |
| 23 Animation | Motion tab (MARK) | — |
| 24 Multi | Multi cards (§3) | simple |
| 25 Document name | More ▸ Layout name (+ TopBar) | pro |
| 26 Canvas | Canvas card | simple + pro |
| 27 Theme | Theme card | simple |
| 28 Stylesheet | More ▸ Stylesheet | pro |
| 30 documentExtra | More ▸ Custom theme | pro |

This table also exists in code (`inspector/cards.ts`, `LEGACY_SECTIONS`). A test fails if any legacy id is missing.

---

## 3. Multi-select bulk edit beyond XYWH

### 3.1 How the edits are made
- Every bulk field is one `editElements(doc, selected, fn, label, 'insp:multi:<field>')` (`editor/store.ts:124`). The coalesce key keeps typing and scrubbing as one undo step.
- `fn` returns the same element unchanged when the field does not apply to that type. `editElements` already skips unchanged elements (`store.ts:130`), so a mixed selection never gets stray style keys.
- Locked layers are edited, the same as today's `MultiInspector`. Changing that would be a behaviour change, so it is not part of this work.

### 3.2 Cards and fields, each shown only if at least one selected layer supports it
- **Size & position:** X Y W H (as today), Rotation, Opacity %, Hidden, Locked, Proportions lock.
- **Colour:**
  - Fill (shape/group/repeater/line), Stroke, Stroke width, Corners (rect/group/repeater/image);
  - Text colour (text + shapes with text);
  - bar colour and track (progress/healthBar);
  - icon colour.
  - Theme swatches write refs (§4).
- **Text** (if any text-bearing layer is selected): Font, Size, Weight, Align, V-align, Letter spacing, Line height, Case, "When it does not fit" (`textFitStyle`, `TextStyleSection.tsx:24`).
- **More ▸ (pro):**
  - Blend mode;
  - Shadow (box) and text shadow;
  - **Paste style to all**, which uses the existing `copyStyle` / `pasteStyle` (`StylePanels.tsx:296-304`) as one command over the selection. Today paste is only by hotkey, one layer at a time;
  - "Clear effects";
  - Transform reset.
- Each field shows its reach when not all layers are affected: "applies to 3 of 5" (a hint under the label).
- Groups and lists act on their own style, not their children's, which matches single-select behaviour.

### 3.3 How mixed values show (`inspector/MixedInputs.tsx`, new)
- A pure helper, `mixed(els, get) → { kind: 'same', value } | { kind: 'mixed' } | { kind: 'none' }`, in `inspector/multi.ts`. It compares with `Object.is`; refs compare by `ref` string, and gradients by JSON.
- **Number:** an empty input with the placeholder **"Mixed"** in italic. Typing sets every applicable layer. Note: `ui.tsx NumberInput` has no `placeholder` prop, so the field is FRIDAY's own `MixedNumber` (same `inputCls` look, copied).
- **Select:** the first option is "— Mixed —" (disabled, selected while mixed).
- **Colour:** a striped swatch with "Mixed". If every layer shares a ref, it shows that ref chip ("Theme · primary").
- **Toggle:** tri-state with `aria-checked="mixed"` and a "–" glyph. A click sets all of them on.
- **Font:** "Mixed fonts" label in the FontPicker trigger. This needs nothing from the picker; the label sits outside it.

---

## 4. Theme swatches write theme refs

### 4.1 Today
- Swatches are built at `DesignerEditor.tsx:906-914` as `{ label, color }`: the theme colours keyed by name, plus "Tournament primary/secondary" from `engineState.tournament`.
- `ColorPopover` (`ColorPicker.tsx:37`) shows them in `row('This design', swatches)` (`:118`). A click calls `onChange(s.color)` (`:84`), which **writes the literal hex**. The layer then stops following the theme, and a style kit or tournament-colour change misses it. This is the speed-audit finding.
- Refs already work end to end:
  - schema `StyleValue = … | { ref: string }` (`schema/layoutTypes.ts:61`);
  - resolution `resolveStyleValue` (`bindings/index.ts:91`) → `resolvePath(scope, 'theme.colors.primary')`;
  - the factories and templates write `{ ref: 'theme.colors.<k>' }` (`editor/elementFactory.ts:58`, `templates/*.ts`);
  - gradient stops accept `{ ref }` (`layoutTypes.ts:58`; `gradient.ts:69` uses `tournament.primaryColor`).
- In the Inspector, a ref shows as a sky chip with ✕ (`Inspector.tsx:151-167` `StyleColor`; `FillSection.tsx:43-63` `StyleColorField`). But ✕ calls `onChange(undefined)`, which **drops the colour completely**.

### 4.2 W1 change
1. **`ColorPicker.tsx`:**
   - The `SwatchContext` entry gains `ref?: string`.
   - `ColorPopover` gains `onPickRef?(ref: string)` and `currentRef?: string`.
   - A swatch click calls `onPickRef(s.ref)` when both exist, and `onChange(s.color)` otherwise. The selected ring compares `ref` first.
   - Add the exported helper `themeSwatches(themeColors, tournament)`, which returns `{ label, color, ref }`. The ref is `theme.colors.<key>`, or `tournament.primaryColor` / `tournament.secondaryColor`.
2. **New `inspector/StyleColorInput.tsx`:** a swatch, text input and popover for a `StyleValue`. It passes `onPickRef`.
   - When the value is a ref, it shows a chip with the **resolved colour swatch** and a friendly name ("Theme · primary", "Tournament · primary"). Clicking opens the same popover.
   - **Detach** writes the currently resolved literal, so the colour stays and only stops following. It no longer clears the colour.
   - Data refs (`item.color` and so on) look the same, labelled "Data · item.color".
3. **Use it in:**
   - `StyleColor` (`Inspector.tsx:151`): text colour, bar, icon;
   - `StyleColorField` (`FillSection.tsx:43`): fill, stroke, empty part, style-rule colours;
   - TextStyleSection outline (`TextStyleSection.tsx:50`; `textStroke` is a `StyleValue`);
   - `GradientEditor` stop colour (`GradientEditor.tsx:112`; stops accept `{ ref }`, shown via `LinkedChip`).
4. **Stays literal on purpose:**
   - the Document Theme editor itself (`Inspector.tsx:894`; it defines the theme, so a ref to itself would loop);
   - stage background (`:837`, a string);
   - Effect colours (`Effect.color: string`, `layoutTypes.ts:165`, schema frozen);
   - ShadowField colours (inside a CSS string);
   - `NewDesignDialog.tsx`.
   These keep `ui.tsx ColorInput`, which passes no `onPickRef`, so the old behaviour holds.
5. **Published output:** existing layouts are untouched and render byte-identically. A new swatch click stores `{ ref }` instead of a hex. That is a content choice the renderer already resolves, and no schema change.

### 4.3 Needed from JARVIS
`DesignerEditor.tsx:906-914` (or its successor in `shell/*`) should build the provider value with `themeSwatches(...)` from `ColorPicker.tsx`, so that entries carry `ref`. Alternatively, `DesignerContext` exposes `doc.theme.colors` and the tournament via selectors, and FRIDAY's `StyleColorInput` builds the list itself. I prefer the selector route because it also removes a shell re-render dependency.

---

## 5. Performance

### 5.1 What re-renders today, and why
1. **`memo` at `Inspector.tsx:626` never holds.**
   - `DesignerEditor.tsx:1397-1398` passes inline arrows (`onEditCssLayer={() => openCssImport('layer')}`, `onEditCodeLayer={…}`), which are new on every shell render.
   - `state`, `lastEvents` and `feed` change on every engine event (`DesignerEditor.tsx:296-304`: `setFeed` runs on `'*'`).
   - So the **whole Inspector re-renders on every sim tick and every shell render**.
2. **`doc` changes on every edit to any layer**, including every drag frame. The Inspector re-renders while you drag a different layer, or the same one.
3. **`useEdit` (`Inspector.tsx:116-147`)** is memoised on `[props, el]`. `props` is a new object each render, so `edit`, `set`, `setStyle` and `setBind` are new every render, and no child section can memoise.
4. **`scope` (`:371-374`)** recomputes `scopeForElement` each tick. The `dataLink` context value (`:377-380`) is new each tick, so every `useDataLink()` consumer re-renders per tick even with nothing open: `StyleColorField`, `GradientEditor`, `FillByData`, `CustomCssSection` and `DataNumberField`.
5. **Per-render work bound to ticks:**
   - `BindingRow` (`:227-234`) runs `resolveBinding`, `resolvePathDetailed`, `explainBinding` and `bindingProblem` for each bindable prop;
   - `StyleWhenSection:75` runs `evaluateCondition` per rule;
   - `resolvedColor` (`:390`) runs per colour;
   - `tokenProblems(el.text)` (`:472`) runs on every render, not only on text change;
   - `DocumentInspector:885` runs `themeFromTournament`.

### 5.2 W1 design, using JARVIS's DesignerContext selectors
- **Tabs are separate subscribers.** Only the visible tab mounts. Style never subscribes to engine state.
- **Element slice selectors:** `useElement(id)` → `useDocSelector(d => locate(d.elements, id)?.el)`.
  - Each card subscribes to the slice it draws: Size & position to `el.x/y/w/h/rotation/opacity/hidden/locked`; Colour to `el.style` (reference equality); Text to `el.text` plus `el.style`; and so on.
  - `editElements` keeps unchanged sub-objects (`fn` returns `{ ...e, x }`, so `e.style` keeps its reference). **Dragging re-renders only the Size & position card.**
- **Stable edit helpers:** `useElementEdit(id)` is built from the context's stable `exec` plus an imperative `getDoc()`. The doc is read at call time, so it is not a dependency. `edit/set/setStyle` are then stable per id, and cards are `memo`.
- **Scope on demand, not by subscription:**
  - The `DataLink.picker` gets `getScope()` and only resolves when the picker opens.
  - Gradient seed colours resolve at click time (`resolveStyleValue(v, getScope(id))`).
  - Only two small leaf components subscribe to ticks, and only while visible: the "active now" badge in Change style when… (`useElementScope(id)` → a boolean selector, so it re-renders only when the boolean flips) and `CodeRunLine` (already a store via `useCodeStatus`).
- **Memoised pure work:** `tokenProblems` keyed on `el.text`; the swatch list keyed on `theme.colors` plus the tournament colours (a selector with shallow equality).
- **Document cards** subscribe to `doc.stage`, `doc.theme`, `doc.editor` and `doc.stylesheet` separately.
- **Budget (HAWK checks it with the React Profiler):**
  - 0 Style-tab commits per sim tick;
  - 1 card commit (Size & position) per drag frame;
  - 0 commits when editing a layer that is not selected.

---

## 6. Contract needs and cross-owner requests

### 6.1 From JARVIS: `shell/DesignerContext.tsx`
- Static (never changes identity): `exec`, `dispatch`, `getDoc()`, `getScope(id | null)`, `readOnly`, `assets`, `assetBase`, `fontLibrary`.
- Selectors:
  - `useDocSelector<T>(sel, isEqual?)`;
  - `useSelection(): string[]`, with a stable reference while unchanged;
  - `useElement(id)`;
  - `useEngineSelector<T>(sel, isEqual?)` (for the tournament colours and the "Use the tournament's colours" button);
  - `useElementScope<T>(id, sel, isEqual?)` (tick data reduced by a selector).
- Shell actions:
  - `openTab(tab: 'style' | 'data' | 'motion', focus?: string)`, used by the Text card's "Show data ▸" and the "Animate ▸" link;
  - `adjustImage(id)` (today `startAdjust`, `DesignerEditor.tsx:441`);
  - `distort` plus `setDistort` (today `DesignerEditor.tsx:1379-1380`);
  - `openCssImport(tab)` (`:148`);
  - `rename(name)` (`:786`);
  - `documentExtra` (the custom-theme `ThemeSection` node, `:940`), or JARVIS registers it as a slot card himself.

### 6.2 From JARVIS: `shell/slots.ts`
FRIDAY needs these fields beyond `{ id, dock, step, mode, title, render }`:
- `tab: 'style' | 'data' | 'motion'`;
- `order: number`;
- `group: 'main' | 'more'`;
- `appliesTo(sel: { kind: 'none' | 'single' | 'multi'; types: Set<ElementType> }) → boolean`;
- `help?: HelpTopic`;
- `defaultOpen?: boolean`;
- `usedBy?(el) → boolean`, which drives the Simple "this layer also has…" notice.

FRIDAY registers its cards from one file (`inspector/registerStyleCards.ts`) and never edits shell files.

### 6.3 From JARVIS: `shell/uiMode.ts`
`useUiMode(): 'simple' | 'pro'`, `<ProOnly>`, and a `setUiMode` for the "Switch to Pro" link in the notice.

### 6.4 Requests for files I don't own (to post on the board)
| # | To | File | Ask |
|---|---|---|---|
| F1 | JARVIS | `editor/DesignerEditor.tsx:906-914` (or shell successor) | build swatches with `themeSwatches()` (adds `ref`), or expose theme colours and the tournament via selectors (§4.3) |
| F2 | JARVIS | `editor/DesignerEditor.tsx:1397-1398` | pass stable callbacks (`useCallback`) for `onEditCssLayer` / `onEditCodeLayer` so the old-shell `memo(Inspector)` can hold. A quick win, even before W1 |
| F3 | JARVIS | ownership table | assign `editor/CssImportDialog.tsx` and `ImportHtmlCssDialog.tsx`, which host `HtmlCssLayerPanel` / `CodeLayerPanel` and have no owner. Suggest JARVIS |
| F4 | JARVIS | `editor/InsertPanel.tsx` | hide "HTML + CSS" / "Code" inserts in Simple (`<ProOnly>`). That is what "re-homed under Pro" means for those panels |
| F5 | ULTRON | new `editor/data/bindingFields.tsx` | take over `BindingRow`, `PickerButton`, `ConditionEditor` and `bindablePropsFor`. FRIDAY then turns `Inspector.tsx:100/174/223/295` into re-exports, so `InlineTextEditor`, `TimelinePanel`, `DataPanel` and `DesignerEditor` keep compiling. Order: ULTRON creates the file, then FRIDAY switches to re-exports |
| F6 | ULTRON | Data tab | host "Only show when…" [21] and "Live data" [29]. FRIDAY exports `LiveDataSection` from `inspector/DocumentCards.tsx` until ULTRON replaces it |
| F7 | ULTRON | `editor/dataLink.tsx` | add an optional `getScope?: () => BindingScope` on `DataLink`, so the picker resolves lazily (§5.2); keep `scope` for compatibility |
| F8 | MARK | Motion tab | own the Animation summary and Classic presets [23]. In W1, FRIDAY exports `StepEditor` and `withAnim` from `Inspector.tsx` unchanged for MARK to import; they move to MARK's file at W3 cleanup |
| F9 | HAWK | ownership table | FRIDAY's test files live at `__tests__/inspectorCards.test.tsx`, `inspectorMulti.test.ts` and `themeSwatchRef.test.tsx` (outside `__tests__/simplify/*`) |
| F10 | HAWK | `helpContent.ts` | card help reuses the existing topics (`layout`, `text`, `fill`, `effects`, `mask`, `multi`, …); FRIDAY will list any new topic id needed at the end of W1 |

`ui.tsx`: **no change requested.** FRIDAY builds `Card`, `MixedNumber` and `StyleColorInput` in `inspector/*` so that JARVIS's file stays frozen.

---

## 7. Files for W1, and the test plan

### 7.1 Files I will edit
- `editor/Inspector.tsx`:
  - The old `Inspector` export stays exactly as it is for the old shell (`ss.designer.newShell` off), keeping its props.
  - The type sections move out into `inspector/TypeCards.tsx` and are re-imported, so both shells render the same components.
  - `StyleColor` switches to `StyleColorInput`.
  - Re-exports per F5 and F8.
- `editor/inspector/FillSection.tsx`:
  - Split into `ColourFields` (tabs, fill, gradient, stroke, width, radius), `FrameImageFields`, `FillByData` (exported) and a shadow row. `FillSection` is kept as their composition for the old shell.
  - `StyleColorField` uses `StyleColorInput`.
- `editor/inspector/TextStyleSection.tsx`: split into `TextFitField`, `OutlineShadowFields` and `GradientTextField`, with `TextStyleSection` kept. The outline uses `StyleColorField`.
- `editor/inspector/ImageSection.tsx`: pro rows marked (Fallback, Position, Grayscale).
- `editor/inspector/StyleWhenSection.tsx`: the "active now" badge becomes a leaf `RuleActiveBadge` that reads `useElementScope`.
- `editor/StylePanels.tsx`: add `pasteStyleCmd(doc, ids)` (multi). `EffectsSection` and `MaskSection` are unchanged.
- `editor/ColorPicker.tsx`: `ref` swatches, `onPickRef`, `themeSwatches()` (§4.2).
- `editor/GradientEditor.tsx`: the stop swatch writes refs.

### 7.2 New files
- `editor/inspector/Card.tsx`: a foldable card with a remembered open state, a `pro` badge and help.
- `editor/inspector/cards.ts`: the card registry data and `LEGACY_SECTIONS` parity map; pure, so it can be tested.
- `editor/inspector/StyleTab.tsx`: renders the cards for the selection, Simple/Pro, More ▸, and the pro-feature notice.
- `editor/inspector/registerStyleCards.ts`: calls `slots.register`.
- `editor/inspector/useElementEdit.ts`: stable edit helpers from the context.
- `editor/inspector/multi.ts`: `mixed()` and the bulk field commands; pure.
- `editor/inspector/MixedInputs.tsx`.
- `editor/inspector/MultiCards.tsx`.
- `editor/inspector/StyleColorInput.tsx`.
- `editor/inspector/TypeCards.tsx`: Bar, Icon, Css, Code, Map, Builtin, Repeater (moved out of `Inspector.tsx:507-566`, `:655-768`).
- `editor/inspector/DocumentCards.tsx`: Canvas, Theme, Layout name, Stylesheet, LiveData (moved out of `Inspector.tsx:796-973`).

### 7.3 Not touched in W1
`FontPicker.tsx`, `textPresets.ts`, `shapeText.ts`, `HtmlCssLayerPanel.tsx`, `CodeLayerPanel.tsx`, and `inspector/CustomCssSection.tsx` / `ShadowField.tsx` / `TransformSection.tsx` are used as they are.

### 7.4 Test plan
Run with `cd front; CI=true npx react-scripts test --watchAll=false src/graphics`, then `npm run build`.
1. **Parity (`inspectorCards.test.tsx`).**
   - Every `LEGACY_SECTIONS` id (A, 1–30) maps to exactly one card or another tab's slot.
   - For each element type (all 21 in `ElementType`, `layoutTypes.ts:4-6`), the Pro StyleTab renders a card for every section today's Inspector renders for that type. Field sets are compared by `data-testid` / label.
2. **Simple/Pro (`inspectorCards.test.tsx`).**
   - In Simple only simple cards render, and More ▸ is absent.
   - A rect with `effects` and `customCss` shows the "also has: Effects, Custom CSS" notice.
   - Pro shows More ▸ with all pro cards.
   - The fold state is remembered across remounts (localStorage).
3. **Multi (`inspectorMulti.test.ts`, pure, plus a render test).**
   - `mixed()` returns same, mixed or none.
   - A bulk fill on {rect, text} changes only the rect.
   - A bulk font size on 2 texts plus a shape-with-text changes all 3.
   - Two value changes with one coalesce key → one undo restores both layers.
   - The "Mixed" placeholder renders, and "applies to 1 of 2" shows.
   - Paste style to all → one command.
4. **Theme swatch refs (`themeSwatchRef.test.tsx`).**
   - In `StyleColorInput`, clicking the "primary" swatch writes `{ ref: 'theme.colors.primary' }`; the tournament swatch writes `{ ref: 'tournament.primaryColor' }`.
   - Plain `ColorInput` in the Document Theme editor still writes the hex.
   - A gradient stop swatch writes a ref.
   - Detach writes the resolved hex, not `undefined`.
   - A style kit change re-colours a layer that was set by swatch.
5. **Perf (render counters with `React.Profiler` in a test `DesignerContext` provider).**
   - 50 engine-state pushes → 0 StyleTab card commits.
   - 20 x-changes on the selected rect → Size & position commits 20, Colour 0.
   - An edit on a different layer → 0 commits.
6. **Regression.** These stay green on the old-shell path: `designerUi`, `inspectorRadius`, `expr` (Change style when…), `cssAndDataFill`, `transform`, `shapeTextParts`, `fonts`, `tournamentGradients`, `htmlCssLayer`, `codeLayer`. Known failures as per the plan's Hard rule 6.
7. **Published output.** No renderer or schema files are touched. HAWK's `/o/<id>` DOM compare on the 3 layouts must be identical.

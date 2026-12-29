# Designer Simplify: parity checklist and baselines (HAWK)

This is the list that proves no feature gets lost in the redesign. Every user-reachable feature of the **W0 Designer** (before JARVIS's split, 2026-12-24) is one row here. A row is closed only when someone has **reached it in the new shell** and ticked the last column. HAWK runs the full walk in W2 (Simple + Pro). Hard rule 2 of the plan: every row must stay reachable, in Simple or behind Pro.

**How to read a row**
- **Where today**: `file:line` in the W0 code. `DesignerEditor.tsx` lines are from the pre-split file. A copy of the whole pre-split `editor/` folder is kept outside the repo in HAWK's scratchpad (`w0-editor-before/`). All paths are under `front/src/graphics/editor/` unless written otherwise.
- **Home**: **S** = in the Simple view; **P** = Pro only (behind "More ▸" or the Pro switch); **S+P** = both.
- **Owner**: the agent who has to re-home the feature (it may be wired by JARVIS's shell, but the owner checks it is reachable).
- **✓ new shell**: tick when it has been reached and has worked in the new shell. Put your initials and the wave, e.g. `☑ HAWK W2`.

Rows: **345** (P001–P345). Per area: Template/Add 33 · Layers 22 · Style 63 · Data 30 · Motion 47 · Test/Sim 26 · Publish/Save/History 25 · Canvas/tools 37 · Hotkeys 46 · Dialogs 16. A few features appear twice on purpose, once as a control and once as a hotkey or menu entry, so each path gets checked.

> **Unowned files found during the inventory.** These hold user-facing features but have no row in the board's ownership table (section 3): `dialogs.tsx` (Publish, Conflict, Modal), `HistoryPanel.tsx`, `AccountLockBar.tsx`, `ShortcutsPanel.tsx`, `Canvas.tsx`, `ToolLayer.tsx`, `Rulers.tsx`, `InlineTextEditor.tsx`, `CssImportDialog.tsx`, `DesignerList.tsx`, `ImportHtmlCssDialog.tsx`, `ImportPackageDialog.tsx`, `ImportThemeDialog.tsx`, `ThemeAssign.tsx`. HAWK's proposal is H1 under **4. Requests** on the board: JARVIS takes all of them except `CssImportDialog.tsx`, which goes to MARK (as K4 also asks). The HTML + CSS and Code panels inside it stay FRIDAY's.

---

## 1. Template / Add (left dock "Add")

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P001 | Left tab **Insert** (elements, live parts, code, templates) | DesignerEditor.tsx:1227, 1262 | S | JARVIS | ☐ |
| P002 | Insert search box ("Search: text, team list, dead, recall…"), filters parts and elements | InsertPanel.tsx:95 | S | JARVIS | ☐ |
| P003 | "Inserting into “X”" note (insert goes inside the selected group / list) | InsertPanel.tsx:90, insertTarget :48 | S | JARVIS | ☐ |
| P004 | **Favourites and recent** quick row | InsertPanel.tsx:104 | S | JARVIS | ☐ |
| P005 | ☆/★ star to favourite an element or part | InsertPanel.tsx:22 (Star), :137, :157 | S | JARVIS | ☐ |
| P006 | **Live parts** list (badges, hint; reads a team / player row, wraps itself in a list when needed, with a note) | InsertPanel.tsx:121, insertPart :70 | S | JARVIS | ☐ |
| P007 | Basic elements: Text, Rectangle, Circle, Line, Image, Icon | elementFactory.ts:5-26 → InsertPanel.tsx:142 | S | JARVIS | ☐ |
| P008 | Data elements: Dynamic Text, Team list, Player list, Grid, Health Bar, Progress Bar | elementFactory.ts:16-37 | S | JARVIS | ☐ |
| P009 | Desktop-app elements: Map, Observed player, Zone time | elementFactory.ts:27-45 | P | JARVIS | ☐ |
| P010 | Advanced elements: Group, Event Popup | elementFactory.ts:35-52 | P | JARVIS | ☐ |
| P011 | Insert ▸ **HTML + CSS layer…** (opens the CSS import dialog on its layer tab) | InsertPanel.tsx:170; DesignerEditor.tsx:1262 | P | JARVIS (button) / FRIDAY (panel) | ☐ |
| P012 | Insert ▸ **Code layer (TSX / JS)…** | InsertPanel.tsx:183 | P | JARVIS / FRIDAY | ☐ |
| P013 | Insert ▸ **Templates** list (starter templates inserted into the current design) | InsertPanel.tsx:197 | S | JARVIS | ☐ |
| P014 | Left tab **Graphics**: built-in theme graphics browser (theme / view, live previews) | DesignerEditor.tsx:1233; BuiltinBrowser.tsx:95 | S | JARVIS | ☐ |
| P015 | Graphics ▸ ↻ refresh previews with current data | BuiltinBrowser.tsx:112 | S | JARVIS | ☐ |
| P016 | Left tab **Assets**: image library grid | DesignerEditor.tsx:1248; AssetLibrary.tsx:84 | S | JARVIS | ☐ |
| P017 | Assets ▸ **Upload images** (multi-file) | AssetLibrary.tsx:90 | S | JARVIS | ☐ |
| P018 | Assets ▸ search images | AssetLibrary.tsx:102 | S | JARVIS | ☐ |
| P019 | Assets ▸ rename an image | AssetLibrary.tsx:164, :178 | P | JARVIS | ☐ |
| P020 | Assets ▸ delete, with the "This image is still used" confirm (Keep it / Delete anyway) | AssetLibrary.tsx:188 | P | JARVIS | ☐ |
| P021 | Assets ▸ upload progress / error rows with dismiss, retry on load error | AssetLibrary.tsx:114-129 | S | JARVIS | ☐ |
| P022 | Assets ▸ click an image to put it in the selected frame/image ("Click an image to put it in …" hint) | DesignerEditor.tsx:1250-1258 | S | JARVIS | ☐ |
| P023 | Assets ▸ drag an image onto the canvas / onto a layer | Canvas.tsx:212 (drop); DesignerEditor.tsx:429 onDropAsset | S | JARVIS | ☐ |
| P024 | Asset picker dialog (Choose the image / Choose the image to place / background image) | AssetLibrary.tsx:208; DesignerEditor.tsx:1481-1492 | S | JARVIS | ☐ |
| P025 | Home `/designer`: **Create from template** (template gallery: shelves, search, category list / select, "Made of" filter, Use template) | DesignerList.tsx:121; TemplateGallery.tsx:147-231 | S | JARVIS | ☐ |
| P026 | Template gallery: own saved layouts offered as templates | TemplateGallery.tsx:198 | S | JARVIS | ☐ |
| P027 | Template gallery: build a whole theme from picks (theme name, Clear) | TemplateGallery.tsx:261-267 | P | JARVIS | ☐ |
| P028 | Home: **Create blank design** (name + canvas size dialog, name required) | DesignerList.tsx:122 | S | JARVIS | ☐ |
| P029 | Home: **Open existing design** list (status, locked badge, Edit, search / filter / archived) | DesignerList.tsx:123, :213 | S | JARVIS | ☐ |
| P030 | Home: **Import HTML + CSS** | DesignerList.tsx:124, :238 | P | JARVIS | ☐ |
| P031 | Home: **Import animated package** (.zip) | DesignerList.tsx:125, :240 | P | JARVIS | ☐ |
| P032 | Home: **Import theme** (.sstheme) | DesignerList.tsx:143, :253 | P | JARVIS | ☐ |
| P033 | Home: themes strip (rename theme, Export theme, Delete theme with confirm) | DesignerList.tsx:285-324 | P | JARVIS | ☐ |

## 2. Layers (left dock "Layers")

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P034 | Left tab **Layers**: tree, top-most first | DesignerEditor.tsx:1264; LayersPanel.tsx:241 | S | JARVIS | ☐ |
| P035 | Click a row selects; Shift+click adds to the selection | LayersPanel.tsx:172 (click) | S | JARVIS | ☐ |
| P036 | Expand / collapse a group row | LayersPanel.tsx:186 | S | JARVIS | ☐ |
| P037 | Double-click a row to rename it inline (Enter / Esc) | LayersPanel.tsx:172, :197 | S | JARVIS | ☐ |
| P038 | Rename request from Ctrl+R / right-click ▸ Rename focuses the row | DesignerEditor.tsx:627, :1024; LayersPanel renameRequest | S | JARVIS | ☐ |
| P039 | Eye toggle: Hide / Show layer | LayersPanel.tsx:214 | S | JARVIS | ☐ |
| P040 | Lock toggle: Lock / Unlock layer | LayersPanel.tsx:224 | S | JARVIS | ☐ |
| P041 | Clip-to-below mark ↳ (Alt+click to release) | LayersPanel.tsx:190 | P | JARVIS | ☐ |
| P042 | Layer marks: ⛓ data, ? condition, ▸ animated, ▣ frame picture, ◐ mask | LayersPanel.tsx:15-23 | S | JARVIS | ☐ |
| P043 | Type glyph per layer (repeater highlighted) | LayersPanel.tsx:191 | S | JARVIS | ☐ |
| P044 | Drag a row above / below / inside another (move into or out of groups, keeps on-screen position) | LayersPanel.tsx:154-170; DesignerEditor.tsx:495 moveLayers | S | JARVIS | ☐ |
| P045 | Footer ▲ Bring forward / ▼ Send backward | LayersPanel.tsx:262-263 | S | JARVIS | ☐ |
| P046 | Footer Group / Ungroup | LayersPanel.tsx:264-265 | S | JARVIS | ☐ |
| P047 | Footer Delete | LayersPanel.tsx:266 | S | JARVIS | ☐ |
| P048 | Search layers (Esc clears) | LayersPanel.tsx:272 | S | JARVIS | ☐ |
| P049 | Right-click ▸ Bring to front / forward / backward / Send to back | DesignerEditor.tsx:1012-1015 | S | JARVIS | ☐ |
| P050 | Right-click ▸ Group / Ungroup | DesignerEditor.tsx:1017-1018 | S | JARVIS | ☐ |
| P051 | Right-click ▸ Move into “group” / Move out of group | DesignerEditor.tsx:1019-1020 | S | JARVIS | ☐ |
| P052 | Right-click ▸ Lock / Unlock, Show / Hide, Rename | DesignerEditor.tsx:1022-1024 | S | JARVIS | ☐ |
| P053 | Inspector ↑ "in <parent>" link selects the parent | Inspector.tsx:401 | S | FRIDAY | ☐ |
| P054 | Inspector "Repeats for every team" note (inside a list) | Inspector.tsx:353 RepeatsNote | S | FRIDAY | ☐ |
| P055 | Inspector reorder ⤓ ▼ ▲ ⤒ in Position & size | Inspector.tsx:425-428 | P | FRIDAY | ☐ |

## 3. Style (right dock "Style")

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P056 | Nothing selected → **Document** inspector | Inspector.tsx:382, :796 | S | FRIDAY | ☐ |
| P057 | Document ▸ Layout name (rename) | Inspector.tsx:818 | S | FRIDAY | ☐ |
| P058 | Canvas ▸ size preset select (Custom / presets) | Inspector.tsx:823 | S | FRIDAY | ☐ |
| P059 | Canvas ▸ Width / Height (with size problem guard) | Inspector.tsx:832-833 | S | FRIDAY | ☐ |
| P060 | Canvas ▸ Background colour (empty = transparent) | Inspector.tsx:836 | S | FRIDAY | ☐ |
| P061 | Canvas ▸ Background image (Choose / Replace / Remove) | Inspector.tsx:839-861 | S | FRIDAY | ☐ |
| P062 | Canvas ▸ Grid size, Margin guide | Inspector.tsx:851-852 | P | FRIDAY | ☐ |
| P063 | Canvas ▸ Grid / Snap to grid / Safe area toggles | Inspector.tsx:855-857 | P | FRIDAY | ☐ |
| P064 | Theme ▸ one-click **style kits** | Inspector.tsx:864-884 | S | FRIDAY | ☐ |
| P065 | Theme ▸ "Use the tournament’s colours" | Inspector.tsx:887 | S | FRIDAY | ☐ |
| P066 | Theme ▸ colours primary / secondary / accent / text / muted / surface | Inspector.tsx:893 (THEME_COLORS :794) | S | FRIDAY | ☐ |
| P067 | Theme ▸ Font family (font picker) | Inspector.tsx:896 | S | FRIDAY | ☐ |
| P068 | **Stylesheet** (layout-wide CSS, problems list, length limit, saved on blur / Ctrl+Enter) | Inspector.tsx:906-933 | P | FRIDAY | ☐ |
| P069 | **Custom theme** section (assign the layout to a Theme9+ slot, Apply) | DesignerEditor.tsx:1578-1616 (ThemeSection), passed as documentExtra :940 | P | JARVIS (lives in shell/ThemeSection.tsx) / FRIDAY (placement) | ☐ |
| P070 | Element header: type, id, **Name** field | Inspector.tsx:399-400 | S | FRIDAY | ☐ |
| P071 | Align bar: left / h-centre / right / top / v-middle / bottom (to stage when one layer) | StylePanels.tsx:179-196 | S | FRIDAY | ☐ |
| P072 | Align bar: distribute H / V, match width / height, "to stage" checkbox | StylePanels.tsx:200-208 | P | FRIDAY | ☐ |
| P073 | Position & size: X, Y, W, H | Inspector.tsx:409-414 | S | FRIDAY | ☐ |
| P074 | Position & size: Rotation, Opacity % | Inspector.tsx:415-416 | S | FRIDAY | ☐ |
| P075 | Visible / Hidden, Locked / Unlocked buttons | Inspector.tsx:421-422 | S | FRIDAY | ☐ |
| P076 | Proportions locked / Free resize | Inspector.tsx:423 | S | FRIDAY | ☐ |
| P077 | **Transform**: scale (keep ratio / X / Y), skew X / Y, Flip H / V, anchor grid, Reset | inspector/TransformSection.tsx:69-91 | P | FRIDAY | ☐ |
| P078 | Transform ▸ **Distort on canvas** (corner pin) | inspector/TransformSection.tsx:110; Canvas.tsx:203 | P | FRIDAY | ☐ |
| P079 | **Attach text** menu (ready-made labels: player, team, event player, DEAD, RECALLED…) | Inspector.tsx:434 | S | FRIDAY | ☐ |
| P080 | **Text inside** a shape: + Add text | Inspector.tsx:447-450 | S | FRIDAY | ☐ |
| P081 | Text: Content textarea, with `{{…}}` mix and expression problem hints | Inspector.tsx:464-474 | S | FRIDAY | ☐ |
| P082 | Text: Font (picker; theme ref chip with ✕) | Inspector.tsx:476-479 | S | FRIDAY | ☐ |
| P083 | Text: Size, Weight | Inspector.tsx:482-483 | S | FRIDAY | ☐ |
| P084 | Text: Align, V-align | Inspector.tsx:484-485 | S | FRIDAY | ☐ |
| P085 | Text: Line height, Letter spacing, Case | Inspector.tsx:486-488 | P | FRIDAY | ☐ |
| P086 | Text: Color (theme ref chip / colour input) | Inspector.tsx:490; StyleColor :151 | S | FRIDAY | ☐ |
| P087 | Text inside: Inner spacing; Remove text | Inspector.tsx:461, :491 | S | FRIDAY | ☐ |
| P088 | **Text style**: When it does not fit (shrink / wrap / …) | inspector/TextStyleSection.tsx:45 | S | FRIDAY | ☐ |
| P089 | Text style: Outline + Outline width | inspector/TextStyleSection.tsx:49-52 | P | FRIDAY | ☐ |
| P090 | Text style: Shadow (text) | inspector/TextStyleSection.tsx:56; ShadowField.tsx | P | FRIDAY | ☐ |
| P091 | Text style: Gradient text | inspector/TextStyleSection.tsx:61-67 | P | FRIDAY | ☐ |
| P092 | **Colour & outline**: fill type tabs Colour / Gradient / Image (image only for frames) | inspector/FillSection.tsx:91-107 | S | FRIDAY | ☐ |
| P093 | Fill colour (theme ref chip / detach) | inspector/FillSection.tsx:47-56, :114 | S | FRIDAY | ☐ |
| P094 | Gradient editor (add / remove gradient, stops, angle) | inspector/FillSection.tsx:116-132; GradientEditor.tsx | S | FRIDAY | ☐ |
| P095 | Frame picture: choose, Reposition, Remove image from frame | inspector/FillSection.tsx:150-157, :217 | S | FRIDAY | ☐ |
| P096 | Frame picture: Image URL, Fit, Zoom slider, Position X / Y %, Image opacity %, reset position | inspector/FillSection.tsx:161-178 | P | FRIDAY | ☐ |
| P097 | Frame shape (change the shape, keep picture / colours / animations) | inspector/FillSection.tsx:182 | P | FRIDAY | ☐ |
| P098 | Stroke colour, Stroke width | inspector/FillSection.tsx:204-206 | S | FRIDAY | ☐ |
| P099 | Corner radius | inspector/FillSection.tsx:208 | S | FRIDAY | ☐ |
| P100 | Shadow (box) | inspector/FillSection.tsx:211; ShadowField.tsx | P | FRIDAY | ☐ |
| P101 | **Fill by data** (gauge: Value, Out of (max), Grows, Empty part colour) | inspector/FillSection.tsx:237-262 | P | FRIDAY (+ULTRON for the value link) | ☐ |
| P102 | **Bar** section: Track, Bar color, Radius, Max | Inspector.tsx:508-513 | S | FRIDAY | ☐ |
| P103 | **Image** section: source (asset / URL / Remove), Fit, Position X / Y %, Radius, Grayscale | inspector/ImageSection.tsx:51-93 | S | FRIDAY | ☐ |
| P104 | Image: logo ⇄ flag alternation toggle | inspector/ImageSection.tsx:81 | P | FRIDAY | ☐ |
| P105 | **Icon** section: icon picker, colour | Inspector.tsx:521-523 | S | FRIDAY | ☐ |
| P106 | **Map** section: Picture, View / follow, Dot size, Zoom, zone / names / dead toggles | Inspector.tsx:655-688 | P | FRIDAY | ☐ |
| P107 | **Built-in graphic** section: Theme, Graphic, recolour (hue / saturation / brightness / contrast / grayscale), Reset colors | Inspector.tsx:689-720 | S | FRIDAY | ☐ |
| P108 | **HTML + CSS** layer section: size summary, **Edit HTML / CSS…** | Inspector.tsx:528-531 | P | FRIDAY | ☐ |
| P109 | **Code** layer section: lang / size, run status line, **Edit code…** | Inspector.tsx:536-541, CodeRunLine :976 | P | FRIDAY | ☐ |
| P110 | **Effects**: + Add effect (drop / inner shadow, outer / inner glow, stroke, colour / gradient overlay, blur), enable, reorder, remove, per-effect fields | StylePanels.tsx:40-110 | P | FRIDAY | ☐ |
| P111 | Effects ▸ Blend mode (layer) | StylePanels.tsx:57 | P | FRIDAY | ☐ |
| P112 | **Mask & clipping**: clip to the layer below | StylePanels.tsx:122-126 | P | FRIDAY | ☐ |
| P113 | Mask shape (rounded rect / ellipse / shape presets), radius, invert | StylePanels.tsx:128-150 | P | FRIDAY | ☐ |
| P114 | Crop (% of image), Reset crop | StylePanels.tsx:155-170 | P | FRIDAY | ☐ |
| P115 | **Custom CSS** (per layer, with `@when` blocks) | inspector/CustomCssSection.tsx:32 | P | FRIDAY | ☐ |
| P116 | **Change style when…** (styleWhen rules: condition → fill / text colour / gradient / outline / opacity / greyscale / "Show text instead") | inspector/StyleWhenSection.tsx:73-116 | P | FRIDAY | ☐ |
| P117 | Multi-select: "N elements" with shared X / Y / W / H (empty = values differ) | Inspector.tsx:770-790 | S | FRIDAY | ☐ |
| P118 | Swatches in every colour picker (design theme colours + tournament primary / secondary) | DesignerEditor.tsx:905-914 (SwatchContext); ColorPicker.tsx | S | FRIDAY | ☐ |

## 4. Data (right dock "Data", left "Data" tab today)

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P119 | Left tab **Data** (field browser) | DesignerEditor.tsx:1227, :1235 | S | ULTRON | ☐ |
| P120 | Data ▸ source line (sample / live / no round / lost) with dot | DataPanel.tsx:170 | S | ULTRON | ☐ |
| P121 | Data ▸ Simulation / Live buttons | DataPanel.tsx:175-176 | S | ULTRON | ☐ |
| P122 | Data ▸ Fields (N) / In this design (N · K to check) tabs | DataPanel.tsx:181 | S | ULTRON | ☐ |
| P123 | Fields ▸ search ("team name, kills, logo…", Esc clears) | DataPanel.tsx:190 | S | ULTRON | ☐ |
| P124 | Fields ▸ **Most used** chips (only those the current data really has; click binds, drag onto a layer) | DataPanel.tsx:204-228 | S | ULTRON | ☐ |
| P125 | Fields ▸ categories (row / event open by default), counts, 300-row cap with "search to find" | DataPanel.tsx:236-249 | S | ULTRON | ☐ |
| P126 | Field row: label, description, live preview value | DataPanel.tsx:130-142 | S | ULTRON | ☐ |
| P127 | Field row: **Bind** (one fitting property) / **Bind ▾** "Drives…" menu (shows what it replaces) | DataPanel.tsx:143-160 | S | ULTRON | ☐ |
| P128 | **Drag a field onto a layer** on the canvas (binds the property that fits; banner explains a miss) | DataPanel draggable; DesignerEditor.tsx:416; Canvas.tsx:212 | S | ULTRON | ☐ |
| P129 | In this design ▸ connection list (status dot, layer, prop, path, detail; click selects the layer) | DataPanel.tsx:255-273 | S | ULTRON | ☐ |
| P130 | Inspector **Connect to data**: one BindingRow per bindable property of the type | Inspector.tsx:572-576, bindablePropsFor :100 | S | ULTRON (code in FRIDAY's Inspector.tsx) | ☐ |
| P131 | BindingRow ▸ **Connect to live data** / Change (DataPicker) and ✕ remove | Inspector.tsx:249-252 | S | ULTRON | ☐ |
| P132 | BindingRow ▸ typed data address input, unsafe path rejected ("Not an allowed path") | Inspector.tsx:254-266 | P | ULTRON | ☐ |
| P133 | BindingRow ▸ live value `= …`, "why it shows nothing" explanation, binding problem warning | Inspector.tsx:268-272 | S | ULTRON | ☐ |
| P134 | BindingRow ▸ formatter ("Show as it is" / formatters) | Inspector.tsx:274-279 | S | ULTRON | ☐ |
| P135 | BindingRow ▸ fallback text, prefix, suffix | Inspector.tsx:283-285 | S | ULTRON | ☐ |
| P136 | Scope hints: inside a repeater `item.* / rank / index`; event-driven `event.payload.*` | Inspector.tsx:576-577 | S | ULTRON | ☐ |
| P137 | **DataPicker** popover: typed path with live check (Enter to use), Common data chips, tree browse (item / event open), "use" leaf, portal so it is never clipped | DataPicker.tsx:96-154 | S | ULTRON | ☐ |
| P138 | Common data list (tournament, round, match no, map, alive counts, kill leader, top team, last kill / recall / elimination, Smash Point, desktop observed / zone / counts) | DataPicker.tsx:17-45 | S | ULTRON | ☐ |
| P139 | Text inside ▸ **Connect text to data** | Inspector.tsx:451 | S | ULTRON | ☐ |
| P140 | Text inside a shape: its own BindingRow | Inspector.tsx:458-460 | S | ULTRON | ☐ |
| P141 | **Only show when…** (visibleWhen: path via picker, operator, value; compound read-only + Clear) | Inspector.tsx:580-582, ConditionEditor :295 | S | ULTRON | ☐ |
| P142 | **List (repeater)**: Source, Limit, Offset, Direction (column / row / grid), Columns, Gap, Item W / H | Inspector.tsx:739-748 | S | ULTRON (code in FRIDAY's Inspector.tsx) | ☐ |
| P143 | Repeater ▸ Sort by (picker), asc / desc, ✕ | Inspector.tsx:752-754 | S | ULTRON | ☐ |
| P144 | Repeater ▸ Rows past the box (overflow behaviour) | Inspector.tsx:757 | P | ULTRON | ☐ |
| P145 | Repeater ▸ **+ Empty-state layer** | Inspector.tsx:762, :555-566 | P | ULTRON | ☐ |
| P146 | "Follow live data" chips on deep style fields (gradient stops, fill level): LinkedChip with live value + ✕ detach | dataLink.tsx:30-40 | P | ULTRON | ☐ |
| P147 | Data-driven gradients / fill (DataLinkContext provider in the Inspector) | Inspector.tsx:396 (DataLinkContext) | P | ULTRON | ☐ |
| P148 | Right-click ▸ **Add text connected to data…** (adds text, banner points to Connect) | DesignerEditor.tsx:1006 | S | ULTRON | ☐ |

## 5. Motion (right dock "Motion" + bottom timeline)

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P149 | Top-bar **Animate** toggle opens the bottom Animate dock | DesignerEditor.tsx:1176, :1405 | S | MARK | ☐ |
| P150 | Dock switch: **Simple rules** / **Keyframes** | DesignerEditor.tsx:1409-1414 | S (rules) / P (keyframes) | MARK | ☐ |
| P151 | Dock ▸ "How keyframes work" info | DesignerEditor.tsx:1415 | P | MARK / HAWK (help text) | ☐ |
| P152 | Dock ▸ **Import CSS…** (`@keyframes` → animation, or a whole HTML + CSS layer) | DesignerEditor.tsx:1416 | P | MARK | ☐ |
| P153 | Dock ✕ hide | DesignerEditor.tsx:1417 | S | MARK | ☐ |
| P154 | Animate panel empty state (no layer selected): WHEN → DOES explanation | AnimatePanel.tsx:85-87 | S | MARK | ☐ |
| P155 | Animate header: layer name, row badge (this team / this player), count, "How to animate" ⓘ | AnimatePanel.tsx:152-156 | S | MARK | ☐ |
| P156 | **+ Add animation** (first missing suggestion, else appear → fade in) | AnimatePanel.tsx:158 | S | MARK | ☐ |
| P157 | **On screen** lifecycle: Comes in with / Stays (until / timed + seconds) / Goes out with | AnimatePanel.tsx:162-191 | S | MARK | ☐ |
| P158 | Lifecycle ▸ Browse… entrances / exits with previews (EffectGallery) | AnimatePanel.tsx:171, :191, :321-322; EffectGallery.tsx:74 | S | MARK | ☐ |
| P159 | Rule row ▸ **When** select (triggers: appear, events kill / elimination / knock / revive / recall / milestone…, firing, outside zone, data change…) | AnimatePanel.tsx:208 | S | MARK | ☐ |
| P160 | Rule row ▸ **Do** select (effects that fit the trigger) | AnimatePanel.tsx:236 | S | MARK | ☐ |
| P161 | Rule row ▸ Browse… every fitting effect with previews | AnimatePanel.tsx:250, :323-328 | S | MARK | ☐ |
| P162 | Rule row ▸ Speed, Colour options | AnimatePanel.tsx:253, :267 | S | MARK | ☐ |
| P163 | Rule row ▸ **▶ Preview** / ■ Stop on the canvas | AnimatePanel.tsx:273 | S | MARK | ☐ |
| P164 | Rule row ▸ **⚡ Test live** / ↺ Undo in the sample match | AnimatePanel.tsx:276-277 | S | MARK | ☐ |
| P165 | Rule row ▸ **Keyframes** (open this clip on the timeline) | AnimatePanel.tsx:279; DesignerEditor.tsx:798 | P | MARK | ☐ |
| P166 | Rule row ▸ delete | AnimatePanel.tsx:280 | S | MARK | ☐ |
| P167 | Legacy preset → **Turn it into a rule** | AnimatePanel.tsx:287-298 | S | MARK | ☐ |
| P168 | **Ready-made** suggestion chips (per row type) | AnimatePanel.tsx:303-311 | S | MARK | ☐ |
| P169 | Inspector **Animation** summary (rules as sentences) + Edit animations / + Add animation | Inspector.tsx:591-596; AnimatePanel.tsx describeAnimations | S | MARK (code in FRIDAY's Inspector.tsx) | ☐ |
| P170 | Inspector ▸ Classic presets: Enter / Exit preset + ms, Show on event + Hold ms | Inspector.tsx:597-618, StepEditor :331 | P | MARK | ☐ |
| P171 | Keyframes ▸ **All animated layers** dope sheet / back to This layer (U) | TimelinePanel.tsx:356-399, :505 | P | MARK | ☐ |
| P172 | Keyframes ▸ clip select | TimelinePanel.tsx:423 | P | MARK | ☐ |
| P173 | Keyframes ▸ **+ New clip…** from presets; Convert current animation | TimelinePanel.tsx:425-438 | P | MARK | ☐ |
| P174 | Keyframes ▸ clip name | TimelinePanel.tsx:442-448 | P | MARK | ☐ |
| P175 | Keyframes ▸ trigger: on enter / on exit / on live event / when data true / when a value changes / loop | TimelinePanel.tsx:452-462 | P | MARK | ☐ |
| P176 | Keyframes ▸ live event select | TimelinePanel.tsx:463-467 | P | MARK | ☐ |
| P177 | Keyframes ▸ exit "after N s" | TimelinePanel.tsx:468-475 | P | MARK | ☐ |
| P178 | Keyframes ▸ repeat: once / ×1 / ×2 / loop / ping-pong | TimelinePanel.tsx:478-483 | P | MARK | ☐ |
| P179 | Keyframes ▸ retrigger: restart / queue / ignore | TimelinePanel.tsx:493 | P | MARK | ☐ |
| P180 | Keyframes ▸ play / pause, back to start, playhead readout | TimelinePanel.tsx:498-500 | P | MARK | ☐ |
| P181 | Keyframes ▸ **Record** (canvas moves write keyframes) | TimelinePanel.tsx:501 | P | MARK | ☐ |
| P182 | Keyframes ▸ test ⚡ (fire the clip's event in SIMULATION) | TimelinePanel.tsx:503 | P | MARK | ☐ |
| P183 | Keyframes ▸ timeline zoom − / + | TimelinePanel.tsx:506-507 | P | MARK | ☐ |
| P184 | Keyframes ▸ delete clip | TimelinePanel.tsx:508 | P | MARK | ☐ |
| P185 | Clip timing: delay, speed (time-stretch), stagger (per list row) | TimelinePanel.tsx:516-523 | P | MARK | ☐ |
| P186 | ⇄ Reverse keyframes | TimelinePanel.tsx:526 | P | MARK | ☐ |
| P187 | Work area (B / N) and Clear work area | TimelinePanel.tsx:527, :586 | P | MARK | ☐ |
| P188 | "Play when this changes" watch value (Pick value) | TimelinePanel.tsx:533-540 | P | MARK | ☐ |
| P189 | + Add track (property select) / remove track | TimelinePanel.tsx:561-575 | P | MARK | ☐ |
| P190 | Keyframe at playhead (per track) | TimelinePanel.tsx:574 | P | MARK | ☐ |
| P191 | **Wiggle** per track (turn on / settings / remove) | TimelinePanel.tsx:572, :627-632 | P | MARK | ☐ |
| P192 | Ruler scrub, clip-end marker; drag keyframes on the track | TimelinePanel.tsx:582-601 | P | MARK | ☐ |
| P193 | Keyframe bar: value (number / colour), **Bind to data** / Rebind / Unbind | TimelinePanel.tsx:639-656 | P | MARK | ☐ |
| P194 | Keyframe bar: ease select, Easy ease (F9), Hold, **Curve** graph editor | TimelinePanel.tsx:661-665; GraphEditor.tsx:60 | P | MARK | ☐ |
| P195 | Keyframe bar: Copy / Paste at playhead / Delete keyframes | TimelinePanel.tsx:666-668 | P | MARK | ☐ |

## 6. Test / Sim (bottom "Test bar")

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P196 | Top-bar **LIVE / SIMULATION** preview source switch | DesignerEditor.tsx:1127-1139 | S | MARK (TestDock) / ULTRON (Live) | ☐ |
| P197 | Data indicator chip: Sample data / No round chosen / Live / Live data lost · N bound | DesignerEditor.tsx:1141-1147 | S | MARK | ☐ |
| P198 | "N animated" chip | DesignerEditor.tsx:1148 | P | MARK | ☐ |
| P199 | Status bar: mode label + engine phase ("no round selected" / idle / phase) | DesignerEditor.tsx:1454-1455 | S | MARK | ☐ |
| P200 | Sim ▸ **Teams shown** (team count, remembered in `ss.designer.sim`) | DesignerEditor.tsx:1660-1668, :1630 | S | MARK | ☐ |
| P201 | Sim ▸ **On air** look (event-waiting layers rest hidden; remembered) | DesignerEditor.tsx:1669-1672 | S | MARK | ☐ |
| P202 | Sim ▸ **Sample situation…** scenarios (mid game, final circle, ended…) | DesignerEditor.tsx:1673-1682; simulation.ts:242 | S | MARK | ☐ |
| P203 | Sim ▸ +Kill, +Elim | DesignerEditor.tsx:1683-1684 | S | MARK | ☐ |
| P204 | Sim ▸ +Knock, Revive, Recall | DesignerEditor.tsx:1685-1687 | S | MARK | ☐ |
| P205 | Sim ▸ **Milestone…** (first blood, domination…) | DesignerEditor.tsx:1688-1697 | S | MARK | ☐ |
| P206 | Sim ▸ Firing / Stop firing | DesignerEditor.tsx:1698-1699 | S | MARK | ☐ |
| P207 | Sim ▸ Zone out / Zone in | DesignerEditor.tsx:1700-1701 | S | MARK | ☐ |
| P208 | Sim ▸ HP 30% / HP 100% | DesignerEditor.tsx:1702-1703 | S | MARK | ☐ |
| P209 | Sim ▸ Shuffle (rank order) | DesignerEditor.tsx:1704 | S | MARK | ☐ |
| P210 | Sim ▸ Match start / Match end | DesignerEditor.tsx:1705-1706 | S | MARK | ☐ |
| P211 | Sim ▸ Reset | DesignerEditor.tsx:1707 | S | MARK | ☐ |
| P212 | Sim ▸ **What just happened** log (latest ▶ layer · row, open list, Clear) | DesignerEditor.tsx:1708-1742 | S | MARK | ☐ |
| P213 | **LIVE DATA bar**: Tournament / Round / Match (Follow selected match or a pinned match), phase | LiveSourceBar.tsx:77-125; DesignerEditor.tsx:1212 | S | ULTRON | ☐ |
| P214 | Document ▸ **Live data** section: Tournament / Round / Match defaults (also what the published overlay uses) | Inspector.tsx:936-970 | S | ULTRON | ☐ |
| P215 | Live preview goes through the local relay when it answers, else the shared app socket (no extra connection); hidden tab leaves the room | DesignerEditor.tsx:258-280 (comments :119-132 of the engine block) | — (behaviour, must not change) | ULTRON / HAWK | ☐ |
| P216 | View ▸ **Event popups (sample data)** while idle | DesignerEditor.tsx:1170 | P | MARK | ☐ |
| P217 | View ▸ **Autoplay animations** on the canvas | DesignerEditor.tsx:1171 | S | MARK | ☐ |
| P218 | Full-screen **Preview** (top bar) | DesignerEditor.tsx:1181, :1761 | S | JARVIS | ☐ |
| P219 | Preview ▸ With animation / Still | DesignerEditor.tsx:1793-1796 | S | JARVIS | ☐ |
| P220 | Preview ▸ Simulation / Live data switch + SIMULATED / LIVE / NO ROUND label | DesignerEditor.tsx:1797-1813 | S | JARVIS | ☐ |
| P221 | Preview ▸ background Transparent / Black / White / Green | DesignerEditor.tsx:1801-1805, :1748 | S | JARVIS | ☐ |

## 7. Publish / Save / History (top bar)

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P222 | ← Layouts link, with the unsaved-changes guard | DesignerEditor.tsx:1076-1080 | S | JARVIS | ☐ |
| P223 | Design name: click to rename inline (Enter / Esc / blur, 120 chars) | DesignerEditor.tsx:1082-1104 | S | JARVIS | ☐ |
| P224 | 🔒 Production Locked chip | DesignerEditor.tsx:1105 | S | JARVIS | ☐ |
| P225 | Theme chip (theme · view this layout fills) | DesignerEditor.tsx:1106-1110 | P | JARVIS | ☐ |
| P226 | Save status text (Loading / Read-only / Saved / Unsaved / Saving / Error / Changed elsewhere) + Resolve on conflict | DesignerEditor.tsx:1111-1114 | S | JARVIS | ☐ |
| P227 | **Autosave** opt-in checkbox (2 s after edits, retries; default off) | DesignerEditor.tsx:1115-1120; autosave.ts | P | JARVIS | ☐ |
| P228 | Undo ↶ / Redo ↷ buttons | DesignerEditor.tsx:1123-1124 | S | JARVIS | ☐ |
| P229 | **Save** button (● Save / Saving… / ● Retry save); manual save is the default | DesignerEditor.tsx:1178-1180 | S | JARVIS | ☐ |
| P230 | Account lock button (lock the Designer + Auto Switcher) / account lock bar with Unlock… password | DesignerEditor.tsx:1182, :1204; AccountLockBar.tsx:10-59 | P | JARVIS | ☐ |
| P231 | More ▸ **Version history** (right panel History) | DesignerEditor.tsx:1188, :1365 | P | JARVIS | ☐ |
| P232 | History ▸ revision list, ↻ refresh, Restore with Confirm | HistoryPanel.tsx:48-68; DesignerEditor.tsx:845 | P | JARVIS | ☐ |
| P233 | More ▸ **Lock for production** / Unlock for editing | DesignerEditor.tsx:1189, :800 | P | JARVIS | ☐ |
| P234 | Locked banner: Create new draft (duplicate) / Unlock | DesignerEditor.tsx:1197-1203, :835 | S | JARVIS | ☐ |
| P235 | More ▸ **Export theme file (.sstheme)** (saves first) | DesignerEditor.tsx:1190, :875 | P | JARVIS | ☐ |
| P236 | **Publish** button → Publish dialog | DesignerEditor.tsx:1193, :1517 | S | JARVIS | ☐ |
| P237 | Publish dialog: summary (design, revision, canvas, layers, data, animation, checks) | dialogs.tsx:221-229 | S | JARVIS | ☐ |
| P238 | Publish dialog: issues list (click selects the layer / path), accept warnings checkbox, blocked on errors | dialogs.tsx:234-244; DesignerEditor.tsx:1530-1535 | S | JARVIS | ☐ |
| P239 | Publish dialog: **Add to theme** (theme slot picker) | dialogs.tsx:271-274 | P | JARVIS | ☐ |
| P240 | Publish dialog: OBS Browser Source URL, Open output, Done; Cancel | dialogs.tsx:204-216, :278 | S | JARVIS | ☐ |
| P241 | Preview ▸ **Open published output** (?debug=1) | DesignerEditor.tsx:1814 | P | JARVIS | ☐ |
| P242 | Status bar: "published rev N" | DesignerEditor.tsx:1465 | S | JARVIS | ☐ |
| P243 | **StepsBar**: Start · Size · Connect data · Motion · Try with data · Check · Saved · On air, with "next" hint; click jumps | StepsBar.tsx:19-56; progress.ts:41-58; DesignerEditor.tsx:1059 goToStep | S | JARVIS | ☐ |
| P244 | StepsBar ▸ Hide / Show steps (remembered, `ss.designer.stepsHidden`) | StepsBar.tsx:29, :56 | S | JARVIS | ☐ |
| P245 | Browser Back with unsaved changes opens the leave dialog (history guard) | DesignerEditor.tsx:915-930 | — (behaviour) | JARVIS | ☐ |
| P246 | Account lock / production lock → read-only editor (autosave paused) | DesignerEditor.tsx:820-833 | — (behaviour) | JARVIS | ☐ |

## 8. Canvas / tools

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P247 | Tool palette: Select (V) | DesignerEditor.tsx:1845 (TOOLS), :1861 ToolPalette | S | JARVIS | ☐ |
| P248 | Tool: Frame (K), clips its contents | DesignerEditor.tsx:1846, :693 | S | JARVIS | ☐ |
| P249 | Tool: Rectangle (R), Rounded rectangle (U), Ellipse (O), Line (L) | DesignerEditor.tsx:1847-1851 | S | JARVIS | ☐ |
| P250 | Tool: Polygon (Y) with the "Shape to draw" picker | DesignerEditor.tsx:1850, :1866-1875 | S | JARVIS | ☐ |
| P251 | Tool: Text (T), click or drag | DesignerEditor.tsx:1852 | S | JARVIS | ☐ |
| P252 | Tool: Image (M): click / drag a box, then pick from the library | DesignerEditor.tsx:1853, :684, :709 | S | JARVIS | ☐ |
| P253 | Tool: Direct select (A), edit path points | DesignerEditor.tsx:1854; ToolLayer.tsx | P | JARVIS | ☐ |
| P254 | Tool: Pen (P), Pencil (Shift+P) | DesignerEditor.tsx:1855-1856, :664 onCreatePath | P | JARVIS | ☐ |
| P255 | Tool: Hand (H, or hold Space) pans | DesignerEditor.tsx:1857, :761-781 | S | JARVIS | ☐ |
| P256 | Tool: Eyedropper (I) copies a colour onto the selection | DesignerEditor.tsx:1858, :747 | P | JARVIS | ☐ |
| P257 | Drawn over a template group: the new layer goes inside it | DesignerEditor.tsx:703 | — (behaviour) | JARVIS | ☐ |
| P258 | Canvas: click select, Shift multi-select, marquee | Canvas.tsx:2, :163 | S | JARVIS | ☐ |
| P259 | Canvas: move / resize / rotate handles, snapping to stage + other layers with guides | Canvas.tsx:139-160, :308 | S | JARVIS | ☐ |
| P260 | Esc mid-drag cancels the gesture and takes it back | DesignerEditor.tsx:373; Canvas.tsx:82 | S | JARVIS | ☐ |
| P261 | Alt+drag duplicates (copy stays behind) | DesignerEditor.tsx:724 | S | JARVIS | ☐ |
| P262 | Double-click: type text on canvas (InlineTextEditor); frame → move picture; path → edit points; Alt+double-click frame types text | DesignerEditor.tsx:1335-1342; InlineTextEditor.tsx:34 | S | JARVIS | ☐ |
| P263 | Inline editor on a data-bound text: "This text shows live data", **Type my own text** (disconnect), rebind, Close | InlineTextEditor.tsx:56-65; DesignerEditor.tsx:1351-1352 | S | JARVIS / ULTRON | ☐ |
| P264 | Reposition a picture inside a frame (drag pans, wheel zooms) | Canvas.tsx:262; DesignerEditor.tsx:441 | S | JARVIS | ☐ |
| P265 | Drop image files from the desktop onto the canvas / a frame (PNG, JPEG, WebP, SVG; upload errors in banner) | DesignerEditor.tsx:397-407; Canvas.tsx:212 | S | JARVIS | ☐ |
| P266 | Rulers with draggable guides (stored in doc.editor, undoable) | Rulers.tsx:47; DesignerEditor.tsx:1331 | P | JARVIS | ☐ |
| P267 | Grid display + snap, margin guide, safe zones on the canvas | DesignerEditor.tsx:1308-1309, :1329-1330 | P | JARVIS | ☐ |
| P268 | Wheel zooms the canvas toward the cursor (never the page); Shift+wheel pans | DesignerEditor.tsx:543-575 | S | JARVIS | ☐ |
| P269 | Zoom − / % (fit) / + in the top bar | DesignerEditor.tsx:1153-1155 | S | JARVIS | ☐ |
| P270 | View menu: Fit to screen, Fit width, Actual size, Centre canvas | DesignerEditor.tsx:1161-1164 | S | JARVIS | ☐ |
| P271 | View menu: Grid, Snap to grid, Safe zones | DesignerEditor.tsx:1166-1168 | P | JARVIS | ☐ |
| P272 | Right-click on a layer: Copy, Cut, Paste, Duplicate | DesignerEditor.tsx:991-994 | S | JARVIS | ☐ |
| P273 | Right-click: Replace image… / Put an image in this shape…; Reposition image; Remove image from frame | DesignerEditor.tsx:996-1001 | S | JARVIS | ☐ |
| P274 | Right-click: Edit text / Add text inside; Remove text | DesignerEditor.tsx:1004-1007 | S | JARVIS | ☐ |
| P275 | Right-click: **Attach text…** submenu | DesignerEditor.tsx:1010, :1469-1480 | S | JARVIS | ☐ |
| P276 | Right-click: Delete | DesignerEditor.tsx:1026 | S | JARVIS | ☐ |
| P277 | Right-click on empty canvas: Paste, Add an image here…, Select all, Zoom to fit, Zoom to 100 % | DesignerEditor.tsx:1027-1034 | S | JARVIS | ☐ |
| P278 | Status bar (live mode): zoom %, selection name · x,y · w×h / "N selected"; element count | DesignerEditor.tsx:1458-1464 | S | JARVIS | ☐ |
| P279 | Info banner (copied, connected, errors…) with ✕ | DesignerEditor.tsx:1206-1211 | S | JARVIS | ☐ |
| P280 | Panels fail safe: a crashing panel shows "… hit an error" + Retry, not a blank editor | DesignerEditor.tsx:97-112 (PanelBoundary) | — (behaviour) | JARVIS | ☐ |
| P281 | Hide / show both side panels (Ctrl+\\) | DesignerEditor.tsx:647, :1225, :1363 | S | JARVIS | ☐ |
| P282 | ⓘ InfoButton help card in every panel / section header | Help.tsx:10-70; DesignerEditor.tsx:1228 | S | HAWK | ☐ |
| P283 | **Guide** (? Guide) Quick start dialog; auto-opens once per browser (`designer.guide.seen`) | DesignerEditor.tsx:1151, :1493; Help.tsx:100-129 | S | HAWK / JARVIS | ☐ |

## 9. Hotkeys (`useEditorHotkeys.ts`, JARVIS; the `?` sheet is `SHORTCUTS` :66)

All suspended while a dialog, the preview, the guide, the shortcuts sheet, the CSS dialog, an image pick or a picture reposition is open (DesignerEditor.tsx:655), and while typing in an input (`isTypingTarget`).

| ID | Keys | Does | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|---|
| P284 | Ctrl+S | Save now | useEditorHotkeys.ts:129 | S | JARVIS | ☐ |
| P285 | ? (Shift+/) | Shortcut sheet | :133 | S | JARVIS | ☐ |
| P286 | Esc | Deselect | :134 | S | JARVIS | ☐ |
| P287 | Ctrl+A | Select all (unlocked, visible) | :135 | S | JARVIS | ☐ |
| P288 | Ctrl+' | Grid on / off | :136 | P | JARVIS | ☐ |
| P289 | Ctrl+\\ | Hide / show panels | :137 | S | JARVIS | ☐ |
| P290 | Shift+1 / Shift+2 | Zoom to fit / to selection | :138-139 | S | JARVIS | ☐ |
| P291 | Ctrl+0 | Zoom 100 % | :140 | S | JARVIS | ☐ |
| P292 | + / − | Zoom in / out | :141-142 | S | JARVIS | ☐ |
| P293 | Shift+R | Rulers on / off | :143 | P | JARVIS | ☐ |
| P294 | Ctrl+C / Ctrl+X / Ctrl+V | Copy / cut / paste layers | :144, :155-156 | S | JARVIS | ☐ |
| P295 | Enter / Shift+Enter | Select children / parent | :145 | P | JARVIS | ☐ |
| P296 | Tab / Shift+Tab | Next / previous sibling | :146 | P | JARVIS | ☐ |
| P297 | V A P N(Shift+P) H I R O L T U Y K M | Tools (select, direct, pen, pencil, hand, eyedropper, rect, ellipse, line, text, round rect, polygon, frame, image) | :147-148, TOOL_KEYS :59-61 | S | JARVIS | ☐ |
| P298 | Ctrl+Alt+Shift+H / V | Distribute spacing | :152 | P | JARVIS | ☐ |
| P299 | Ctrl+Alt+C / Ctrl+Alt+V | Copy / paste style | :153-154 | P | JARVIS | ☐ |
| P300 | Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y | Undo / redo | :157-158 | S | JARVIS | ☐ |
| P301 | Ctrl+D / Ctrl+Alt+D (physical KeyD for AltGr) | Duplicate | :160-161 | S | JARVIS | ☐ |
| P302 | Ctrl+G / Ctrl+Shift+G | Group / ungroup | :162 | S | JARVIS | ☐ |
| P303 | Ctrl+R | Rename layer | :163 | S | JARVIS | ☐ |
| P304 | Ctrl+Shift+H / Ctrl+Shift+L | Hide / lock toggle | :164-165 | S | JARVIS | ☐ |
| P305 | ] / [ and Ctrl+] / Ctrl+[ | Front / back, forward / backward | :166-167 | S | JARVIS | ☐ |
| P306 | Alt+A D W S H V | Align left / right / top / bottom / h-centre / v-centre | :168, ALIGN_KEYS :63 | P | JARVIS | ☐ |
| P307 | F | Group the selection | :169 | P | JARVIS | ☐ |
| P308 | C | Reposition the picture in the selected frame | :170 | P | JARVIS | ☐ |
| P309 | 1…9, 0 | Opacity 10–90 %, 100 % | :171 | P | JARVIS | ☐ |
| P310 | Delete / Backspace | Delete selection | :172 | S | JARVIS | ☐ |
| P311 | Arrows / Shift+Arrows | Nudge 1 / 10 px | :174-177 | S | JARVIS | ☐ |
| P312 | Space (hold) | Temporary hand tool | DesignerEditor.tsx:762-770 | S | JARVIS | ☐ |
| P313 | Wheel / Shift+wheel | Zoom to cursor / pan sideways | DesignerEditor.tsx:543 | S | JARVIS | ☐ |
| P314 | Alt+drag | Duplicate while dragging | Canvas.tsx:59 | S | JARVIS | ☐ |
| P315 | Shift (while resizing) | Keep proportions once | Canvas.tsx (resize) | S | JARVIS | ☐ |
| P316 | Timeline: Space | Play / pause (timeline focused) | TimelinePanel.tsx onKeyDown; SHORTCUTS :103 | P | MARK | ☐ |
| P317 | Timeline: J / K | Previous / next keyframe | SHORTCUTS :103 | P | MARK | ☐ |
| P318 | Timeline: Home / End | Start / end | SHORTCUTS :103 | P | MARK | ☐ |
| P319 | Timeline: PgUp / PgDn (Shift = 10) | Frame back / forward | SHORTCUTS :104 | P | MARK | ☐ |
| P320 | Timeline: P S R T A | Keyframe move / scale / rotation / opacity / anchor | SHORTCUTS :104 | P | MARK | ☐ |
| P321 | Timeline: F9 (Shift / Ctrl+Shift) | Easy ease (out / in) | SHORTCUTS :105 | P | MARK | ☐ |
| P322 | Timeline: Ctrl+Alt+H | Hold keyframe | SHORTCUTS :105 | P | MARK | ☐ |
| P323 | Timeline: Ctrl+C / Ctrl+V | Copy keyframes / paste at playhead | SHORTCUTS :106 | P | MARK | ☐ |
| P324 | Timeline: Alt+← / Alt+→ (Shift = 100 ms) | Nudge keyframes 10 ms | SHORTCUTS :106 | P | MARK | ☐ |
| P325 | Timeline: B / N | Work area start / end | SHORTCUTS :107 | P | MARK | ☐ |
| P326 | Timeline: U | All animated layers | SHORTCUTS :107 | P | MARK | ☐ |
| P327 | Timeline: Delete | Delete keyframes | SHORTCUTS :107 | P | MARK | ☐ |
| P328 | Code layer dialog: Ctrl+S | Save the code layer | CodeLayerPanel.tsx:157 | P | FRIDAY | ☐ |
| P329 | Stylesheet: Ctrl+Enter | Commit | Inspector.tsx:926 | P | FRIDAY | ☐ |

## 10. Dialogs

| ID | Feature | Where today | Home | Owner | ✓ new shell |
|---|---|---|---|---|---|
| P330 | **Unsaved changes** leave dialog: Stay / Leave without saving / Save and leave | DesignerEditor.tsx:1495-1507 | S | JARVIS | ☐ |
| P331 | **Conflict** dialog ("changed somewhere else"): Compare (diff), Keep editing, Reload server version, Keep mine (overwrite) | dialogs.tsx:56-104; DesignerEditor.tsx:855-872, :1508 | S | JARVIS | ☐ |
| P332 | **Keyboard shortcuts** sheet with search | ShortcutsPanel.tsx:11-37 | S | JARVIS | ☐ |
| P333 | **Quick start** guide ("Build an overlay in four steps") | Help.tsx:108-129 | S | HAWK | ☐ |
| P334 | **Import from CSS** dialog, 3 tabs: HTML + CSS → layer / Code (.ssx) → layer / @keyframes → animation | CssImportDialog.tsx:50-80 | P | MARK (dialog, proposed H1) / FRIDAY (layer + code tabs) | ☐ |
| P335 | CSS ▸ @keyframes tab: paste CSS, Load an example, Reset, problems, preview ▶ / ■, "When it plays", summary | CssImportDialog.tsx:191-262 | P | MARK | ☐ |
| P336 | CSS ▸ @keyframes tab: **Saved in this design** presets (put on a layer), Save as preset, **Assign to layer** (opens the Animate dock) | CssImportDialog.tsx:266-284; DesignerEditor.tsx:1550 | P | MARK | ☐ |
| P337 | HTML + CSS layer panel: name, HTML box, CSS box, Load an example, Split `<style>` into CSS, Reset, live preview, size (W / H, Full stage), data used, problems, Create / Update layer | HtmlCssLayerPanel.tsx:111-240 | P | FRIDAY | ☐ |
| P338 | HTML + CSS ▸ **Add JavaScript** (continue as a code layer) | HtmlCssLayerPanel.tsx:196; CssImportDialog.tsx:76 | P | FRIDAY | ☐ |
| P339 | Code layer panel: reference card, Start from a sample…, Insert a ready piece…, Open file…, Download .ssx, Reset | CodeLayerPanel.tsx:165-193 | P | FRIDAY | ☐ |
| P340 | Code layer panel: sandboxed live preview, size + Full stage, compile problems, run status, Create / Update / Turn into code layer | CodeLayerPanel.tsx:198-243 | P | FRIDAY | ☐ |
| P341 | **Import HTML + CSS** (home): name, canvas size, layer kind, open .html / .css / .ssx / .tsx / .jsx / .js files | ImportHtmlCssDialog.tsx:26-146 | P | JARVIS | ☐ |
| P342 | **Import animated package** (home): .zip, Download example, format help, name, summary, errors, Import | ImportPackageDialog.tsx:55-190 | P | JARVIS | ☐ |
| P343 | **Import theme** (home): .sstheme file, name, summary, Import | ImportThemeDialog.tsx:37-142 | P | JARVIS | ☐ |
| P344 | **Effect gallery** ("Choose an animation": search, grouped previews) | EffectGallery.tsx:74-87 | S | MARK | ☐ |
| P345 | Help card (ⓘ) popover with Close | Help.tsx:64-70 | S | HAWK | ☐ |


## 11. Area inventories adopted from the other agents (R7, K3)

These lists were written in W0 by the agents who own the areas. They count as parity items too, and the W2 walk ticks them alongside the rows above. Where an item repeats a P-row, the P-row is the one that gets ticked.
- **ULTRON**: B1–B9 (every writer of a `bind` entry) and C1–C12 (data that is not a `bind`: visibleWhen, styleWhen, repeater source…), in [simplify-notes-ultron.md](simplify-notes-ultron.md) §1a–1b. They overlap P119–P148 and P213–P215.
- **MARK**: M1–M37 (motion) and S1–S13 (simulation), in [simplify-notes-mark.md](simplify-notes-mark.md) §1b–1c. They overlap P149–P212 and P316–P327.
- **FRIDAY**: the Inspector section inventory in [simplify-notes-friday.md](simplify-notes-friday.md). It overlaps P056–P118.

---

## Test baseline (W0, before JARVIS edited anything)

Command, in `front/` (Git Bash): `CI=true npx react-scripts test --watchAll=false src/graphics`, run 2026-12-24 at 17:14 UTC on the untouched tree.

```
Test Suites: 1 failed, 44 passed, 45 total
Tests:       1 failed, 598 passed, 599 total
Snapshots:   0 total
Time:        20.428 s
```

The one failure was already there and is not on the plan's known list:
- `src/graphics/__tests__/views.test.tsx` › "every DisplayHud view has a template made of editable layers": `AirdropInfo` has no editable template (`expected [] received ["AirdropInfo"]`). It comes from the Airdrop Info overlay, which has a view but no Designer template. It is unrelated to the Simplify program. HAWK treats it as a known failure for every gate in this program.

The plan's known failures (home pricing, TeamLogo ×2, Theme8 Dom kill steal) are outside `src/graphics` and do not show up in this run.

## Perf baseline (render counts)

Test: `front/src/graphics/__tests__/simplify/perfBaseline.test.tsx`. Run it with `CI=true npx react-scripts test --watchAll=false src/graphics/__tests__/simplify`. Add `PERF_REPORT=1` to print the numbers.

**What it measures.** The test mounts the **full** Designer page (`/designer/:id`) in jsdom, with mocked axios and no sockets, the same way `designerUi.test.tsx` does, in its default SIMULATION mode. The document has a text layer, a rect and a 16-row team repeater. `shellCommits` counts the React commits of the whole page (a `<Profiler>` around `DesignerEditorPage`). Each panel is counted by wrapping its module export via `jest.mock`. The count therefore follows the module, whichever shell file renders it. Each number is the count for one action from a quiet start, including what settles within 700 ms (for example the 250 ms settled publish checks).

**How the W0 numbers were taken.** JARVIS had already begun writing `shell/*` and editing `DesignerEditor.tsx`. HAWK therefore measured against a temporary copy of the pre-split `editor/` folder (the scratchpad snapshot, copied into `src/graphics/editor_w0before/` for the run, then deleted). Three runs gave identical numbers:

| Action | shellCommits | LayoutRenderer | Canvas | StepsBar | Inspector | AnimatePanel | LayersPanel | Insert / Data / Timeline |
|---|---|---|---|---|---|---|---|---|
| One sim engine tick (Sim bar ▸ HP 30%) | 2 | 1 | 1 | 1 | **1** | **1** | 0 | 0 / 0 / 0 |
| One element edit (ArrowRight nudge, 1 layer selected) | 3 | 3 | 3 | 3 | 3 | 1 | 1 | 0 / 0 / 0 |
| Selection change (click a Layers row) | 2 | 1 | 1 | 1 | 1 | 1 | 1 | 0 / 0 / 0 |

(Insert, Data and Timeline read 0 because they are not mounted in the default view: the left tab is Layers and the dock shows Simple rules.)

**Findings for the W1 perf work:**
- A sim tick re-renders the **Inspector** and the **AnimatePanel** even though neither shows engine data for a rect. Both take `state` / `scope` props that change on every tick. This is the first target of the `DesignerContext` selector hooks: the goal is 0 for both on a tick.
- One nudge costs 3 commits and 3 Canvas / LayoutRenderer / StepsBar / Inspector renders. The extra two are the settled publish check (250 ms) and the progress recompute that follows it. StepsBar re-renders on every edit and every tick.
- The tests assert **at or below** these numbers. A refactor that stops a panel being counted would read 0, so the selection test also checks that Canvas, Inspector, LayersPanel and LayoutRenderer were counted at least once.

## Published-output baseline

Test: `front/src/graphics/__tests__/simplify/publishedOutput.test.tsx`, with its snapshots in `__tests__/simplify/__snapshots__/publishedOutput.test.tsx.snap` (≈ 438 KB, written 2026-12-24 on W0 code; `renderer/`, `bindings/`, `schema/` and `templates/` are frozen and were untouched).

It renders three built-in templates the way `OverlayRuntime` does: `LayoutRenderer` in runtime mode, with a live event source and `fit=1`. All three use one fixed simulated match (the seeded simulation plus 3 kills, frozen as JSON), with `performance.now` frozen so that timeline clips always draw the same frame:
- `lower-third`: static layout, text bindings, theme refs.
- `live-standings`: team repeater, nested alive-pip repeater, logos, firing / zone parts.
- `rb-live-stats`: a rebuilt theme graphic with timeline clips.

It passed 3 of 3 re-runs in CI mode. A changed snapshot means the published output changed, which breaks hard rule 1. It must never be updated with `-u` without the user's sign-off.

## Gate log

| Wave | Date | Graphics suite | Simplify tests | `npm run build` | Result |
|---|---|---|---|---|---|
| W0 baseline | 2026-12-24 | 598 / 1 (known `views` AirdropInfo), 45 suites | perf 3/3 and published 3/3 on W0 code | n/a | baseline |
| W0 gate (after JARVIS split) | 2026-12-24 | 609 / 1 (same known failure), 48 suites, snapshots 3 passed | perf 3/3 (all counts at or below baseline; edit → Inspector 3 → 1), published 3/3; temporary old-vs-new DOM compare identical in 5 states (useId normalised) | Compiled successfully | ✅ |

Post-split perf numbers (W0 gate): tick 2 / LR 1 / Canvas 1 / StepsBar 1 / Inspector 1 / Animate 1 / Layers 0 · edit 3 / 3 / 3 / 3 / **1** / 1 / 1 · select 2 / 1 / 1 / 1 / 1 / 1 / 1.

### W1 monitoring checks (not a gate)

| Check | Date | Parse | Graphics suite | Build | Notes |
|---|---|---|---|---|---|
| w1a | 2026-12-24 | n/a | 612 / 9 failed of 621 (4 suites) | Compiled successfully | FRIDAY mid-edit (`useInspectorChrome is not defined`). A re-run 4 min later was green, so it was transient. Flag-off DOM is identical to W0 in 7 states. |
| w1b | 2026-12-25 | 234 files, 0 syntax errors | default workers: OOM worker crash. `--maxWorkers=2`: 602 / 3 failed of 605 (5 suites), snapshots 10 passed | **OOM, exit 134 (twice)** | 3 suites fail to load: `isOverlayRoute is not a function` from the out-of-program `Themes/shared/cdnImage.ts` (board H4). Build blocked by memory: C: 1.1 GB free (H5). newShell flag-on: 2 failed (expected while W1 is in progress, H6). Known `views` failure. |

Flag-on (new shell) numbers at w1b: tick 2 / LR 1 / Canvas 1 / StepsBar 0 / Inspector **1** / Animate 0 / Layers 0 / slots:style 0 / slots:motion 0 / slots:test 0 / TestDock **1** · edit 3 / 3 / 3 / 0 / 3 / 0 / 1 / 0 / 0 / 0 / TestDock 3 · select 2 / 1 / 1 / 0 / 1 / 0 / 1 / 0 / 0 / 0 / TestDock 1. The tick targets (Inspector, Motion, TestDock all 0) are not met yet.

Parity rows verified reachable in the new shell: **0 / 345** (none ticked yet; rows are ticked only after a walk verifies them).

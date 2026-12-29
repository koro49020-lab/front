// The Style tab's card list as data (simplify W1, owner FRIDAY), plus the parity map:
// every section of the old Inspector (simplify-notes-friday.md §1.2, ids A and 1–30)
// and the card or tab that now holds it. Pure (no React): register.ts turns CARDS into
// panel slots, and __tests__/simplify/style/* checks that nothing was lost.

import type { LayoutElement } from '../../schema/layoutTypes.ts';
import type { SelectionInfo } from '../shell/slots.ts';

const SHAPES = ['rect', 'ellipse', 'line', 'polygon', 'path'];
const TEXT_SHAPES = ['rect', 'ellipse', 'polygon', 'path'];
const IMAGES = ['image', 'teamLogo', 'playerAvatar', 'flag', 'video'];
const BARS = ['progress', 'healthBar'];

export interface CardDef {
  id: string;
  title: string;
  /** 'simple' = shown in Simple and Pro; 'pro' = Pro only. */
  mode: 'simple' | 'pro';
  /** 'more' = under "More ▸". */
  group: 'main' | 'more';
  order: number;
  help?: string;
  /** What is selected: nothing, several layers, or one layer of these types ('any' = every type). */
  when: 'none' | 'multi' | { single: string[] | 'any'; except?: string[] };
  /** The layer uses this card's feature: Simple mode names it in "This layer also has…". */
  usedBy?(el: LayoutElement): boolean;
  /** Short name in that notice. */
  feature?: string;
}

const single = (types: string[] | 'any', except?: string[]) => ({ single: types, except });

export const CARD_LIST: CardDef[] = [
  // ── one layer ──
  { id: 'style.layer', title: 'Layer', mode: 'simple', group: 'main', order: 0, help: 'element', when: single('any') },
  { id: 'style.text', title: 'Text', mode: 'simple', group: 'main', order: 10, help: 'text', when: single(['text', ...TEXT_SHAPES]) },
  { id: 'style.picture', title: 'Picture', mode: 'simple', group: 'main', order: 12, help: 'image', when: single(IMAGES) },
  { id: 'style.bar', title: 'Bar', mode: 'simple', group: 'main', order: 12, help: 'bar', when: single(BARS) },
  { id: 'style.icon', title: 'Icon', mode: 'simple', group: 'main', order: 12, help: 'icon', when: single(['icon']) },
  { id: 'style.list', title: 'List', mode: 'simple', group: 'main', order: 12, help: 'repeater', when: single(['repeater']) },
  { id: 'style.map', title: 'Map', mode: 'simple', group: 'main', order: 12, help: 'map', when: single(['map']) },
  { id: 'style.builtin', title: 'Built-in graphic', mode: 'simple', group: 'main', order: 12, help: 'builtin', when: single(['builtin']) },
  { id: 'style.css', title: 'HTML + CSS', mode: 'pro', group: 'main', order: 12, help: 'cssImport', when: single(['css']), usedBy: (e) => e.type === 'css', feature: 'HTML + CSS' },
  { id: 'style.code', title: 'Code', mode: 'pro', group: 'main', order: 12, when: single(['code']), usedBy: (e) => e.type === 'code', feature: 'Code' },
  { id: 'style.colour', title: 'Colour', mode: 'simple', group: 'main', order: 20, help: 'fill', when: single(['text', ...SHAPES, 'group', 'repeater']) },
  { id: 'style.size', title: 'Size & position', mode: 'simple', group: 'main', order: 30, help: 'layout', when: single('any') },
  {
    id: 'style.outline', title: 'Outline & shadow', mode: 'pro', group: 'more', order: 50, help: 'textStyle', when: single(['text', ...SHAPES, 'group', 'repeater']),
    usedBy: (e) => !!(e.style?.shadow || e.style?.textShadow || e.style?.textStroke), feature: 'Shadow / outline',
  },
  { id: 'style.transform', title: 'Transform', mode: 'pro', group: 'more', order: 55, help: 'transform', when: single('any'), usedBy: (e) => !!e.xform, feature: 'Transform' },
  { id: 'style.effects', title: 'Effects', mode: 'pro', group: 'more', order: 60, help: 'effects', when: single('any'), usedBy: (e) => !!(e.effects?.length || e.style?.blendMode), feature: 'Effects' },
  { id: 'style.mask', title: 'Mask & clipping', mode: 'pro', group: 'more', order: 65, help: 'mask', when: single('any'), usedBy: (e) => !!(e.mask || e.clipToBelow || e.crop), feature: 'Mask / crop' },
  { id: 'style.styleWhen', title: 'Change style when…', mode: 'pro', group: 'more', order: 70, help: 'styleWhen', when: single('any'), usedBy: (e) => !!e.styleWhen?.length, feature: 'Style rules' },
  { id: 'style.customCss', title: 'Custom CSS', mode: 'pro', group: 'more', order: 75, help: 'customCss', when: single('any', ['builtin']), usedBy: (e) => !!e.customCss, feature: 'Custom CSS' },
  // ── several layers ──
  { id: 'style.multi.size', title: 'Size & position', mode: 'simple', group: 'main', order: 0, help: 'multi', when: 'multi' },
  { id: 'style.multi.colour', title: 'Colour', mode: 'simple', group: 'main', order: 20, help: 'fill', when: 'multi' },
  { id: 'style.multi.text', title: 'Text', mode: 'simple', group: 'main', order: 25, help: 'text', when: 'multi' },
  { id: 'style.multi.more', title: 'Blend, shadow & paste style', mode: 'pro', group: 'more', order: 60, help: 'effects', when: 'multi' },
  // ── nothing selected ──
  { id: 'style.doc.theme', title: 'Theme', mode: 'simple', group: 'main', order: 10, help: 'theme', when: 'none' },
  { id: 'style.doc.canvas', title: 'Canvas', mode: 'simple', group: 'main', order: 20, help: 'canvas', when: 'none' },
  { id: 'style.doc.stylesheet', title: 'Stylesheet', mode: 'pro', group: 'more', order: 70, help: 'stylesheet', when: 'none' },
  { id: 'style.doc.customTheme', title: 'Custom theme', mode: 'pro', group: 'more', order: 80, help: 'customTheme', when: 'none' },
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(CARD_LIST.map((c) => [c.id, c]));

/** Does the card show for this selection? */
export function cardApplies(def: CardDef, sel: SelectionInfo): boolean {
  if (def.when === 'none') return sel.kind === 'none';
  if (def.when === 'multi') return sel.kind === 'multi';
  if (sel.kind !== 'single') return false;
  const type = Array.from(sel.types)[0];
  const { single: types, except } = def.when;
  if (type && except?.includes(type)) return false;
  return types === 'any' || (!!type && types.includes(type));
}

/** Pro features this layer uses (names for Simple mode's "This layer also has…"). */
export function proFeaturesUsed(el: LayoutElement): string[] {
  return CARD_LIST
    .filter((c) => c.mode === 'pro' && c.usedBy && c.feature && cardApplies(c, { kind: 'single', types: new Set([el.type]) }) && c.usedBy(el))
    .map((c) => c.feature!);
}

/**
 * Parity: every old Inspector section → where it lives in the new shell.
 * `card:` = a Style card here; `data:` / `motion:` = another agent's tab (board R3, K1);
 * `topbar` = JARVIS's top bar (the layout name). Ids follow simplify-notes-friday.md §1.2.
 */
export const LEGACY_SECTIONS: Array<{ id: string; title: string; home: string }> = [
  { id: 'A', title: 'Align bar', home: 'card:style.layer' },
  { id: '1', title: 'Layer header (name, parent, repeats note)', home: 'card:style.layer' },
  { id: '2', title: 'Position & size', home: 'card:style.size' },
  { id: '3', title: 'Transform', home: 'card:style.transform' },
  { id: '4', title: 'Attach text', home: 'card:style.layer' },
  { id: '5', title: 'Text inside (add)', home: 'card:style.text' },
  { id: '6', title: 'Text / Text inside', home: 'card:style.text' },
  { id: '7', title: 'Text style: fit → Text, outline + shadow → Outline & shadow, gradient text → Colour', home: 'card:style.text' },
  { id: '8', title: 'Colour & outline (its shadow → Outline & shadow)', home: 'card:style.colour' },
  { id: '9', title: 'Bar', home: 'card:style.bar' },
  { id: '10', title: 'Image', home: 'card:style.picture' },
  { id: '11', title: 'Icon', home: 'card:style.icon' },
  { id: '12', title: 'HTML + CSS', home: 'card:style.css' },
  { id: '13', title: 'Code', home: 'card:style.code' },
  { id: '14', title: 'Map', home: 'card:style.map' },
  { id: '15', title: 'Built-in graphic', home: 'card:style.builtin' },
  { id: '16', title: 'List (repeater)', home: 'card:style.list' },
  { id: '17', title: 'Effects', home: 'card:style.effects' },
  { id: '18', title: 'Mask & clipping', home: 'card:style.mask' },
  { id: '19', title: 'Custom CSS', home: 'card:style.customCss' },
  { id: '20', title: 'Connect to data', home: 'data:data.connect' },
  { id: '21', title: 'Only show when…', home: 'data:data.showWhen' },
  { id: '22', title: 'Change style when…', home: 'card:style.styleWhen' },
  { id: '23', title: 'Animation (+ classic presets)', home: 'motion:motion' },
  { id: '24', title: 'N elements (multi)', home: 'card:style.multi.size' },
  { id: '25', title: 'Document ▸ Layout name', home: 'topbar' },
  { id: '26', title: 'Canvas', home: 'card:style.doc.canvas' },
  { id: '27', title: 'Theme', home: 'card:style.doc.theme' },
  { id: '28', title: 'Stylesheet', home: 'card:style.doc.stylesheet' },
  { id: '29', title: 'Live data', home: 'data:data.source' },
  { id: '30', title: 'Custom theme (documentExtra)', home: 'card:style.doc.customTheme' },
];

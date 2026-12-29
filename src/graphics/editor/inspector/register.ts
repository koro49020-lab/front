// FRIDAY's panel registrations for the new shell (ss.designer.newShell): the right dock's
// Style tab. Imported once by shell/registerPanels.ts; the old shell never imports this.
// The card list (titles, Simple/Pro, More ▸, which selection) is data in ./cards.ts.

import React from 'react';
import { registerPanel } from '../shell/slots.ts';
import { CARD_LIST, cardApplies } from './cards.ts';
import {
  BarCard, BuiltinCard, CanvasCard, CodeLayerCard, ColourCard, CssLayerCard, CustomCssCard, CustomThemeCard, EffectsCard, IconCard,
  LayerCard, ListCard, MapCard, MaskCard, MultiColourCard, MultiMoreCard, MultiSizeCard, MultiTextCard, OutlineShadowCard, PictureCard,
  SizeCard, StyleWhenCard, StylesheetCard, TextCard, ThemeCard, TransformCard,
} from './StyleCards.tsx';

const COMPONENTS: Record<string, React.ComponentType> = {
  'style.layer': LayerCard,
  'style.text': TextCard,
  'style.picture': PictureCard,
  'style.bar': BarCard,
  'style.icon': IconCard,
  'style.list': ListCard,
  'style.map': MapCard,
  'style.builtin': BuiltinCard,
  'style.css': CssLayerCard,
  'style.code': CodeLayerCard,
  'style.colour': ColourCard,
  'style.size': SizeCard,
  'style.outline': OutlineShadowCard,
  'style.transform': TransformCard,
  'style.effects': EffectsCard,
  'style.mask': MaskCard,
  'style.styleWhen': StyleWhenCard,
  'style.customCss': CustomCssCard,
  'style.multi.size': MultiSizeCard,
  'style.multi.colour': MultiColourCard,
  'style.multi.text': MultiTextCard,
  'style.multi.more': MultiMoreCard,
  'style.doc.theme': ThemeCard,
  'style.doc.canvas': CanvasCard,
  'style.doc.stylesheet': StylesheetCard,
  'style.doc.customTheme': CustomThemeCard,
};

export function registerStyleCards(): Array<() => void> {
  return CARD_LIST.map((def) => {
    const Component = COMPONENTS[def.id];
    return registerPanel({
      id: def.id,
      dock: 'right',
      tab: 'style',
      step: 'design',
      mode: def.mode,
      group: def.group,
      title: def.title,
      order: def.order,
      help: def.help,
      defaultOpen: def.group !== 'more',
      appliesTo: (sel) => cardApplies(def, sel),
      usedBy: def.usedBy ? (el) => !!el && def.usedBy!(el as any) : undefined,
      // Prop-less memo components: the dock may call render() on every one of its renders.
      render: () => React.createElement(Component),
    });
  });
}

registerStyleCards();

export {};

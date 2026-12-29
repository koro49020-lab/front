// MARK's panel registrations (owner MARK). Imported once by shell/registerPanels.ts;
// only the new shell (ss.designer.newShell) reads the registry.
//
//   motion.rules     right dock ▸ Motion   Simple + Pro   When ▸ Do cards, On screen, gallery
//   motion.tools     right dock ▸ Motion   Pro, More ▸    keyframe timeline, Import CSS @keyframes
//   motion.classic   right dock ▸ Motion   Pro, More ▸    classic el.anim presets
//   motion.timeline  bottom dock (motion)  Pro            the keyframe timeline
//
// The Test bar is not registered here: shell/TestDock.tsx exports <TestDock>, which the
// shell's own test bar embeds (it keeps the data chip, zoom and counts that are JARVIS's).

import React from 'react';
import type { LayoutElement } from '../../schema/layoutTypes.ts';
import { registerPanel } from '../shell/slots.ts';
import { provideMotionStore } from '../shell/hooks.ts';
import { createMotionStore } from './motionStore.ts';
import { ClassicPresetsCard, MotionTab, MotionToolsCard, TimelineDock } from './MotionTab.tsx';

provideMotionStore(createMotionStore);

const single = (sel: { kind: string }) => sel.kind === 'single';

registerPanel({
  id: 'motion.rules', dock: 'right', tab: 'motion', step: 'motion', mode: 'simple', group: 'main', order: 10,
  title: 'Animations', help: 'animate', render: () => React.createElement(MotionTab),
});
registerPanel({
  id: 'motion.tools', dock: 'right', tab: 'motion', step: 'motion', mode: 'pro', group: 'more', order: 20,
  title: 'Keyframes & CSS', help: 'keyframes', render: () => React.createElement(MotionToolsCard),
});
registerPanel({
  id: 'motion.classic', dock: 'right', tab: 'motion', step: 'motion', mode: 'pro', group: 'more', order: 30,
  title: 'Classic presets', help: 'animation', appliesTo: single,
  usedBy: (el) => !!(el as LayoutElement | null)?.anim && Object.keys((el as LayoutElement).anim || {}).length > 0,
  render: () => React.createElement(ClassicPresetsCard),
});
registerPanel({
  id: 'motion.timeline', dock: 'bottom', step: 'motion', mode: 'pro', order: 10,
  title: 'Keyframe timeline', help: 'keyframes', render: () => React.createElement(TimelineDock),
});

export {};

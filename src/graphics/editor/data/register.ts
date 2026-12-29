// ULTRON's panel registrations for the new shell (ss.designer.newShell). Imported once
// by shell/registerPanels.ts; the old shell never imports this file.
//
//   right ▸ Data   data.connect   Simple  "Show [field] for [whose]"
//                  data.showWhen  Simple  "Only show when…"
//                  data.source    Simple  Sample / Live + live source (nothing selected)
//                  data.check     Simple  connections in this design
//                  data.bindings  Pro     classic binding rows (data addresses)
//                  data.fields    Pro     all fields, searchable
//   left  ▸ Add    data.chips     Simple  everyday fields to drag onto a layer
//   bottom (Test bar): MARK embeds <LiveSourcePicker /> himself (K2 / R5).

import React from 'react';
import { registerPanel } from '../shell/slots.ts';
import { ConnectCard } from './ConnectCard.tsx';
import { ShowWhenCard } from './ShowWhenCard.tsx';
import { AllFields, BindingsPanel, CheckData, DataSourceCard, FieldChips } from './ProPanels.tsx';

const single = (s: { kind: string }) => s.kind === 'single';

registerPanel({ id: 'data.connect', dock: 'right', tab: 'data', step: 'data', mode: 'simple', title: 'Show data', order: 10, help: 'data', appliesTo: (s) => s.kind !== 'none', render: () => React.createElement(ConnectCard) });
registerPanel({ id: 'data.showWhen', dock: 'right', tab: 'data', step: 'data', mode: 'simple', title: 'Only show when…', order: 20, help: 'showWhen', appliesTo: single, usedBy: (el) => !!(el as { visibleWhen?: unknown } | null)?.visibleWhen, render: () => React.createElement(ShowWhenCard) });
registerPanel({ id: 'data.source', dock: 'right', tab: 'data', step: 'data', mode: 'simple', title: 'Where the data comes from', order: 5, help: 'liveData', appliesTo: (s) => s.kind === 'none', render: () => React.createElement(DataSourceCard) });
registerPanel({ id: 'data.check', dock: 'right', tab: 'data', step: 'data', mode: 'simple', title: 'Check data', order: 30, help: 'dataPanel', render: () => React.createElement(CheckData) });
registerPanel({ id: 'data.bindings', dock: 'right', tab: 'data', step: 'data', mode: 'pro', group: 'more', title: 'Data addresses', order: 40, help: 'data', appliesTo: single, render: () => React.createElement(BindingsPanel) });
registerPanel({ id: 'data.fields', dock: 'right', tab: 'data', step: 'data', mode: 'pro', group: 'more', title: 'All fields', order: 50, help: 'dataPanel', render: () => React.createElement(AllFields) });
registerPanel({ id: 'data.chips', dock: 'left', step: 'data', mode: 'simple', title: 'Live data', order: 60, render: () => React.createElement(FieldChips) });

export {};

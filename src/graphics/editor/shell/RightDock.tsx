// Right dock: the Inspector, or Version history (More ▸ Version history).
// W0: moved as-is out of DesignerEditor.tsx — same DOM and classes.
// W1 turns it into the context dock (Style | Data | Motion) fed by slots.ts (JARVIS).

import React from 'react';
import type { LayoutSummary } from '../../api.ts';
import { HistoryPanel } from '../HistoryPanel.tsx';
import { Inspector } from '../Inspector.tsx';
import { cx } from '../ui.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';

export interface RightDockProps {
  hidden: boolean;
  rightTab: 'inspect' | 'history';
  meta: LayoutSummary | null;
  /** Version history, shown when rightTab is 'history'. */
  history: Omit<React.ComponentProps<typeof HistoryPanel>, 'publishedRev' | 'updatedAt'>;
  /** Everything the Inspector gets except what comes from `meta` (name, defaults, assetBase). */
  inspector: Omit<React.ComponentProps<typeof Inspector>, 'name' | 'defaults' | 'assetBase'>;
}

export function RightDock({ hidden, rightTab, meta, history, inspector }: RightDockProps) {
  return (
        <div className={cx('w-80 shrink-0 overflow-y-auto border-l border-white/10 bg-neutral-900/60', hidden && 'hidden')}>
          <PanelBoundary name="Inspector">
            {rightTab === 'history' && meta ? (
              <HistoryPanel
                {...history}
                publishedRev={meta.publishedRev}
                updatedAt={meta.updatedAt}
              />
            ) : meta ? (
              <Inspector
                {...inspector}
                name={meta.name}
                defaults={meta.defaults}
                assetBase={meta.assetBase || undefined}
              />
            ) : null}
          </PanelBoundary>
        </div>
  );
}

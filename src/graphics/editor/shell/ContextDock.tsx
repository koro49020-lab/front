// New-shell right dock (W1): Style | Data | Motion.
// Each tab lists the panels registered for it (slots.ts: dock 'right', tab = the tab),
// filtered by Simple/Pro and the selection (appliesTo). group 'more' panels sit under
// "More ▸"; in Simple, a hidden-Pro count offers the switch to Pro.
// Until an area has registered panels for a tab, that tab shows the classic panel
// (Inspector / Data tab / Animate rules) so nothing is ever unreachable.
// Panels draw their own card chrome; the dock only orders them and catches crashes.

import React, { useState } from 'react';
import { cx } from '../ui.tsx';
import { PanelBoundary } from './PanelBoundary.tsx';
import type { DesignerTab } from './DesignerContext.tsx';
import { getPanels, usePanels, type PanelSlot, type SelectionInfo } from './slots.ts';
import type { UiMode } from './uiMode.ts';

export const CONTEXT_TABS: ReadonlyArray<{ id: DesignerTab; label: string }> = [
  { id: 'style', label: 'Style' },
  { id: 'data', label: 'Data' },
  { id: 'motion', label: 'Motion' },
];

export interface ContextDockProps {
  hidden: boolean;
  tab: DesignerTab;
  setTab(t: DesignerTab): void;
  uiMode: UiMode;
  setUiMode(m: UiMode): void;
  selection: SelectionInfo;
  /** What a tab shows while nobody has registered a panel for it. */
  fallback: Record<DesignerTab, React.ReactNode>;
  /** Version history replaces the tabs while open (▾ ▸ Version history). */
  history: React.ReactNode | null;
}

export function ContextDock({ hidden, tab, setTab, uiMode, setUiMode, selection, fallback, history }: ContextDockProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const registered = usePanels({ dock: 'right', tab });
  const visible = registered.filter((s) => (uiMode === 'pro' || s.mode === 'simple') && (!s.appliesTo || s.appliesTo(selection)));
  const main = visible.filter((s) => (s.group || 'main') === 'main');
  const more = visible.filter((s) => s.group === 'more');
  const hiddenPro = uiMode === 'simple' ? registered.filter((s) => s.mode === 'pro' && (!s.appliesTo || s.appliesTo(selection))).length : 0;
  const render = (list: typeof visible) => list.map((slot) => <SlotItem key={slot.id} slot={slot} />);
  return (
    <div className={cx('flex w-80 shrink-0 flex-col border-l border-white/10 bg-neutral-900/60', hidden && 'hidden')} data-testid="context-dock">
      {history ? (
        <div className="min-h-0 flex-1 overflow-y-auto"><PanelBoundary name="History">{history}</PanelBoundary></div>
      ) : (
        <>
          <div className="flex shrink-0 border-b border-white/10" role="tablist" aria-label="Edit">
            {CONTEXT_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                data-tab={t.id}
                data-testid={`right-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={cx('flex-1 px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.12em]', tab === t.id ? 'border-b-2 border-amber-400 text-amber-100' : 'text-slate-500 hover:text-slate-200')}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {registered.length === 0 ? (
              <PanelBoundary name={tab}>{fallback[tab]}</PanelBoundary>
            ) : (
              <>
                {render(main)}
                {more.length > 0 && (
                  <div className="border-t border-white/5">
                    <button type="button" className="w-full px-3 py-2 text-left text-[11px] text-slate-400 hover:text-slate-100" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)} data-testid="context-more">
                      {moreOpen ? '▾' : '▸'} More ({more.length})
                    </button>
                    {moreOpen && render(more)}
                  </div>
                )}
                {hiddenPro > 0 && (
                  <button type="button" className="w-full px-3 py-2 text-left text-[10px] text-slate-500 hover:text-amber-200" onClick={() => setUiMode('pro')} data-testid="context-pro-hint">
                    {hiddenPro} more setting{hiddenPro === 1 ? '' : 's'} in Pro ▸
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * One registered panel. Memoised on the slot (registry objects are stable), so a redraw of the
 * editor or the dock (e.g. an engine tick) does not call render() again: each panel follows its
 * own store subscriptions instead.
 */
const SlotItem = React.memo(function SlotItem({ slot }: { slot: PanelSlot }) {
  return (
    <PanelBoundary name={slot.title}>
      <div data-panel={slot.id}>{slot.render()}</div>
    </PanelBoundary>
  );
});

/** Tests / tools: the panels a tab would show for a mode and selection. */
export function contextPanels(tab: DesignerTab, uiMode: UiMode, selection?: SelectionInfo) {
  return getPanels({ dock: 'right', tab, uiMode, selection });
}

// Document panel section: which custom theme (Theme9+) and view this layout fills.
// Moved as-is out of DesignerEditor.tsx (W0 shell split).

import React, { useState } from 'react';
import { apiErrorMessage, findThemeSlot, type CustomTheme } from '../../api.ts';
import { ThemeAssign, applyThemeChoice, defaultThemeChoice, type ThemeChoice } from '../ThemeAssign.tsx';
import { viewLabel } from '../../../dashboard/overlayViews.ts';
import { InfoButton } from '../Help.tsx';
import { Btn, cx } from '../ui.tsx';

/** Document panel: which custom theme (Theme9+) and view this layout fills. */
export function ThemeSection({ themes, layoutId, layoutName, published, disabled, onChanged }: {
  themes: CustomTheme[];
  layoutId: string;
  layoutName: string;
  published: boolean;
  disabled?: boolean;
  onChanged(): void;
}) {
  const current = findThemeSlot(themes, layoutId);
  const initial: ThemeChoice = current ? { themeId: current.theme._id, viewKey: current.slot.viewKey } : { ...defaultThemeChoice(themes, layoutId, layoutName), themeId: 'none' };
  const [choice, setChoice] = useState<ThemeChoice>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = choice.themeId !== initial.themeId || (choice.themeId !== 'none' && choice.viewKey !== initial.viewKey);
  const apply = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const t = await applyThemeChoice(choice, layoutId, themes);
      setMsg({ ok: true, text: t ? `Now in ${t.label} as ${viewLabel(choice.viewKey)}.` : 'Removed from its theme.' });
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: apiErrorMessage(err, 'Could not update the theme') });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="border-b border-white/5 px-3 py-3" data-testid="theme-section">
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Custom theme <InfoButton topic="customTheme" /></div>
      <ThemeAssign themes={themes} layoutId={layoutId} value={choice} onChange={setChoice} disabled={disabled} />
      <div className="mt-2 flex items-center gap-2">
        <Btn small active={dirty} disabled={!dirty || busy || disabled} onClick={apply}>{busy ? 'Saving…' : 'Apply'}</Btn>
        {!published && choice.themeId !== 'none' && <span className="text-[10px] text-amber-200/80">Shows in DisplayHud once published.</span>}
      </div>
      {msg && <div className={cx('mt-1 text-[10px]', msg.ok ? 'text-emerald-300' : 'text-red-300')}>{msg.text}</div>}
    </div>
  );
}

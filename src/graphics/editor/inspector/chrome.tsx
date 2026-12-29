// How Inspector sections draw themselves: the old shell's stacked Sections, or the new
// shell's Style cards (simplify W1, owner FRIDAY).
//
// The default value is the old shell, exactly as before: every section keeps its own
// <Section> header, every row shows, and colour swatches copy their hex. The new right
// dock's cards wrap their body in <InspectorChromeContext.Provider value={{ bare: true, … }}>:
// the card draws the header, Simple hides the rows marked <ProRow>, and theme swatches
// store a `{ ref }` so the layer keeps following the theme.

import React, { createContext, useContext } from 'react';
import type { HelpTopic } from '../helpContent.ts';
import { Section } from '../ui.tsx';

export interface InspectorChrome {
  /** The card draws the title: sections render only their body. */
  bare: boolean;
  /** Simple mode: rows wrapped in <ProRow> are hidden. */
  simple: boolean;
  /** Theme / tournament swatches store `{ ref }` instead of the hex. */
  followTheme: boolean;
}

export const OLD_SHELL_CHROME: InspectorChrome = { bare: false, simple: false, followTheme: false };
export const InspectorChromeContext = createContext<InspectorChrome>(OLD_SHELL_CHROME);
export const useInspectorChrome = () => useContext(InspectorChromeContext);

/** A <Section> in the old shell; only its body inside a new-shell card. */
export function SectionWrap({ title, help, right, children }: { title: string; help?: HelpTopic; right?: React.ReactNode; children: React.ReactNode }) {
  const { bare } = useInspectorChrome();
  if (!bare) return <Section title={title} help={help} right={right}>{children}</Section>;
  return (
    <div className="flex flex-col gap-2">
      {right && <div className="flex justify-end">{right}</div>}
      {children}
    </div>
  );
}

/** A row that Simple mode hides (always shown in the old shell and in Pro). */
export function ProRow({ children }: { children?: React.ReactNode }) {
  const { simple } = useInspectorChrome();
  return simple ? null : <>{children}</>;
}

/** Shown only in the old shell: the new shell has this in another tab (Data: ULTRON, Motion: MARK). */
export function OldShellOnly({ children }: { children?: React.ReactNode }) {
  const { bare } = useInspectorChrome();
  return bare ? null : <>{children}</>;
}

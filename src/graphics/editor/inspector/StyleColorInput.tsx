// A colour field for a style VALUE (a hex, or `{ ref }` that follows the theme, the
// tournament or live data). Same look as ui.tsx ColorInput, but a design swatch stores
// its ref — `{ ref: 'theme.colors.primary' }` — so a style kit or a theme edit still
// re-colours the layer (speed-audit finding: swatches used to copy the hex).
// "Detach" keeps the colour it shows now as a plain hex instead of dropping it.

import React, { useCallback, useContext, useState } from 'react';
import type { StyleValue } from '../../schema/layoutTypes.ts';
import { resolvePath } from '../../bindings/resolve.ts';
import { ColorPopover, Swatch, SwatchContext, swatchRef } from '../ColorPicker.tsx';
import { useDataLink } from '../dataLink.tsx';
import { Btn, ColorInput, Field, TextInput } from '../ui.tsx';
import { useInspectorChrome } from './chrome.tsx';

const isRef = (v: unknown): v is { ref: string } => !!v && typeof v === 'object' && typeof (v as any).ref === 'string';

/** "theme.colors.primary" -> "Theme · primary"; "tournament.primaryColor" -> "Tournament · primary"; else "Data · path". */
export function refLabel(ref: string): string {
  const theme = /^theme\.colors\.(.+)$/.exec(ref);
  if (theme) return `Theme · ${theme[1]}`;
  const tour = /^tournament\.(primary|secondary)Color$/.exec(ref);
  if (tour) return `Tournament · ${tour[1]}`;
  return `Data · ${ref}`;
}

/** The colour a ref draws right now: the palette first (theme / tournament), then the data scope. */
export function useResolvedRef(ref: string | undefined): string | undefined {
  const swatches = useContext(SwatchContext);
  const link = useDataLink();
  if (!ref) return undefined;
  const sw = swatches.find((s) => swatchRef(s) === ref);
  if (sw) return sw.color;
  const v = link ? resolvePath(link.scope, ref) : undefined;
  return typeof v === 'string' && v ? v : undefined;
}

export function StyleColorInput({ value, onChange, disabled }: { value: StyleValue | undefined; onChange(v: StyleValue | undefined): void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = isRef(value) ? value.ref : undefined;
  const resolved = useResolvedRef(ref);
  const literal = typeof value === 'string' ? value : undefined;
  const pickRef = (r: string) => onChange({ ref: r });
  return (
    <div className="relative flex items-center gap-1.5" data-testid="style-color-input">
      <Swatch color={ref ? resolved : literal} size={24} title="Open the colour picker" selected={open} onClick={disabled ? undefined : () => setOpen(!open)} />
      {ref ? (
        <>
          <span className="min-w-0 flex-1 truncate rounded border border-sky-400/30 bg-sky-400/10 px-2 py-1 text-[10px] text-sky-200" title={`Follows ${ref}${resolved ? ` (now ${resolved})` : ''}`} data-color-ref={ref}>
            {refLabel(ref)}
          </span>
          <Btn small disabled={disabled} data-testid="detach-color" title="Stop following: keep this colour as a plain value" onClick={() => onChange(resolved)}>Detach</Btn>
        </>
      ) : (
        <TextInput value={literal ?? ''} onChange={(v) => onChange(v || undefined)} placeholder="none" mono />
      )}
      {open && (
        <div className="absolute left-0 right-0 top-full">
          <ColorPopover value={ref ? resolved : literal} currentRef={ref} onChange={onChange} onPickRef={pickRef} onClose={close} />
        </div>
      )}
    </div>
  );
}

/**
 * The Inspector's plain colour row (text colour, bar, icon). Old shell: a ref shows as a
 * chip with ✕, a literal as ColorInput — exactly as before. New-shell cards: StyleColorInput.
 */
export function StyleColor({ label, value, onChange, disabled }: { label: string; value: StyleValue | undefined; onChange(v: StyleValue | undefined): void; disabled?: boolean }) {
  const { followTheme } = useInspectorChrome();
  if (followTheme) return <Field label={label}><StyleColorInput value={value} onChange={onChange} disabled={disabled} /></Field>;
  if (isRef(value)) {
    return (
      <Field label={label}>
        <div className="flex items-center gap-1.5">
          <span className="flex-1 truncate rounded border border-sky-400/30 bg-sky-400/10 px-2 py-1 font-mono text-[10px] text-sky-200" title="Follows the layout theme">{value.ref}</span>
          <Btn small disabled={disabled} onClick={() => onChange(undefined)} title="Detach from theme">✕</Btn>
        </div>
      </Field>
    );
  }
  return (
    <Field label={label}>
      <ColorInput value={typeof value === 'string' ? value : undefined} onChange={(v) => onChange(v)} />
    </Field>
  );
}

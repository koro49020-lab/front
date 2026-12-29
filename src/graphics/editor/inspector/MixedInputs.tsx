// Inputs for a multi-selection (simplify W1, owner FRIDAY): when the layers disagree the
// field says "Mixed" instead of showing one layer's value; typing sets them all.

import React from 'react';
import type { StyleValue } from '../../schema/layoutTypes.ts';
import { Field, cx } from '../ui.tsx';
import type { Mixed } from './multi.ts';
import { StyleColorInput } from './StyleColorInput.tsx';

const inputCls = 'w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-slate-100 outline-none focus:border-amber-400/60';

export function MixedField({ label, hint, children }: { label: string; hint?: string | null; children: React.ReactNode }) {
  return <Field label={label} hint={hint || undefined}>{children}</Field>;
}

export function MixedNumber({ value, onChange, min, max, step = 1, scale = 1 }: {
  value: Mixed<number>; onChange(v: number | undefined): void; min?: number; max?: number; step?: number;
  /** Shown = stored × scale (opacity 0..1 shown as %). */
  scale?: number;
}) {
  const shown = value.kind === 'same' && typeof value.value === 'number' ? Math.round(value.value * scale * 100) / 100 : '';
  return (
    <input
      type="number"
      className={cx(inputCls, value.kind === 'mixed' && 'placeholder:italic')}
      data-mixed={value.kind === 'mixed' ? '1' : undefined}
      placeholder={value.kind === 'mixed' ? 'Mixed' : undefined}
      value={shown}
      step={step}
      min={min}
      max={max}
      onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value) / scale)}
      onKeyDown={(e) => e.stopPropagation()}
    />
  );
}

export function MixedSelect<T extends string>({ value, onChange, options, allowEmpty }: {
  value: Mixed<T>; onChange(v: T | undefined): void; options: ReadonlyArray<T | { value: T; label: string }>; allowEmpty?: string;
}) {
  const v = value.kind === 'same' ? (value.value ?? '') : value.kind === 'mixed' ? '__mixed' : '';
  return (
    <select className={inputCls} value={v as string} data-mixed={value.kind === 'mixed' ? '1' : undefined} onChange={(e) => e.target.value !== '__mixed' && onChange((e.target.value || undefined) as T | undefined)}>
      {value.kind === 'mixed' && <option value="__mixed" disabled>— Mixed —</option>}
      {allowEmpty !== undefined && <option value="">{allowEmpty}</option>}
      {options.map((o) => {
        const ov = typeof o === 'string' ? o : o.value;
        const ol = typeof o === 'string' ? o : o.label;
        return <option key={ov} value={ov}>{ol}</option>;
      })}
    </select>
  );
}

export function MixedColor({ value, onChange }: { value: Mixed<StyleValue>; onChange(v: StyleValue | undefined): void }) {
  if (value.kind === 'mixed') {
    return (
      <div className="flex items-center gap-1.5" data-mixed="1">
        <div className="min-w-0 flex-1"><StyleColorInput value={undefined} onChange={onChange} /></div>
        <span className="shrink-0 text-[10px] italic text-slate-400">Mixed</span>
      </div>
    );
  }
  return <StyleColorInput value={value.kind === 'same' ? value.value ?? undefined : undefined} onChange={onChange} />;
}

/** A tri-state toggle: on, off, or mixed ("–"). A click on mixed turns all on. */
export function MixedToggle({ label, value, onChange, title }: { label: string; value: Mixed<boolean>; onChange(on: boolean): void; title?: string }) {
  const on = value.kind === 'same' && !!value.value;
  const isMixed = value.kind === 'mixed';
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isMixed ? 'mixed' : on}
      title={title}
      onClick={() => onChange(isMixed ? true : !on)}
      className={cx('rounded border px-2 py-0.5 text-[11px]', on ? 'border-amber-400/50 bg-amber-400/15 text-amber-100' : 'border-white/10 text-slate-300 hover:bg-white/5')}
    >
      {isMixed ? '– ' : on ? '✓ ' : ''}{label}
    </button>
  );
}

// The classic per-layer animation presets (el.anim: enter / exit / show on event + hold),
// moved as-is out of Inspector.tsx's "Animation" section. Exported as ClassicAnimEditor
// for MARK's Motion tab (board K1 / F8); the old Inspector renders it inside its
// "Classic presets" <details>, with the same DOM as before.

import React from 'react';
import type { AnimationEvent, AnimationPreset, AnimationStep, LayoutElement } from '../../schema/layoutTypes.ts';
import { ANIMATION_EVENTS, ANIMATION_PRESETS } from '../../schema/layoutSchema.js';
import { Field, Grid2, NumberInput, Select } from '../ui.tsx';

type Edit = (field: string, fn: (e: LayoutElement) => LayoutElement, label?: string) => void;

export function StepEditor({ label, step, onChange }: { label: string; step: AnimationStep | undefined; onChange(s: AnimationStep | undefined): void }) {
  return (
    <Grid2>
      <Field label={label}>
        <Select<AnimationPreset>
          value={step?.preset}
          allowEmpty="none"
          options={(ANIMATION_PRESETS as AnimationPreset[]).filter((p) => p !== 'none')}
          onChange={(preset) => onChange(preset ? { ...(step || {}), preset } : undefined)}
        />
      </Field>
      <Field label="ms">
        <NumberInput value={step?.duration} min={0} max={60000} onChange={(d) => step && onChange({ ...step, duration: d })} />
      </Field>
    </Grid2>
  );
}

export function withAnim(e: LayoutElement, key: 'enter' | 'exit' | 'onEvent', step: any): LayoutElement {
  const anim = { ...(e.anim || {}) } as any;
  if (step) anim[key] = step; else delete anim[key];
  const next = { ...e, anim };
  if (!Object.keys(anim).length) delete next.anim;
  return next;
}

/** Enter / Exit presets, "Show on event" and its hold. `edit` is the Inspector's per-field edit (one undo step per field). */
export function ClassicAnimEditor({ el, edit }: { el: LayoutElement; edit: Edit }) {
  return (
    <>
      <StepEditor label="Enter" step={el.anim?.enter} onChange={(st) => edit('anim.enter', (e) => withAnim(e, 'enter', st))} />
      <StepEditor label="Exit" step={el.anim?.exit} onChange={(st) => edit('anim.exit', (e) => withAnim(e, 'exit', st))} />
      <Grid2>
        <Field label="Show on event">
          <Select<AnimationEvent>
            value={el.anim?.onEvent?.event}
            allowEmpty="always shown"
            options={ANIMATION_EVENTS as AnimationEvent[]}
            onChange={(ev) => edit('anim.onEvent', (e) => withAnim(e, 'onEvent', ev ? { preset: 'slideLeft', duration: 400, hold: 3000, ...(e.anim?.onEvent || {}), event: ev } : undefined))}
          />
        </Field>
        {el.anim?.onEvent && (
          <Field label="Hold ms">
            <NumberInput value={el.anim.onEvent.hold} min={0} max={60000} onChange={(h) => edit('anim.onEvent.hold', (e) => withAnim(e, 'onEvent', { ...e.anim!.onEvent!, hold: h }))} />
          </Field>
        )}
      </Grid2>
    </>
  );
}

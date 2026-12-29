// New-shell StepRail (W1): ① Template ② Design ③ Data ④ Motion ⑤ Publish.
// Click = jump (never a wizard). Progress comes from progress.ts designProgress(); the
// 8 progress steps fold into the 5 rail steps. Step id `data` and the progress hints
// (including "Connect to live data") are kept as-is (ULTRON R8).

import React from 'react';
import { nextStep, type DesignStep, type StepId } from '../progress.ts';
import { cx } from '../ui.tsx';
import type { DesignerStep } from './slots.ts';

export const RAIL: ReadonlyArray<{ id: DesignerStep; label: string; from: StepId[] }> = [
  { id: 'template', label: 'Template', from: ['start'] },
  { id: 'design', label: 'Design', from: ['size'] },
  { id: 'data', label: 'Data', from: ['data'] },
  { id: 'motion', label: 'Motion', from: ['animate'] },
  { id: 'publish', label: 'Publish', from: ['preview', 'check', 'save', 'publish'] },
];

/** Rail state from the progress steps: done when every folded step is done; optional when all of them are. */
export function railSteps(steps: DesignStep[]): Array<{ id: DesignerStep; label: string; done: boolean; optional: boolean; hint: string }> {
  const next = nextStep(steps);
  return RAIL.map((r) => {
    const parts = steps.filter((s) => r.from.includes(s.id));
    const open = parts.filter((s) => !s.done);
    return {
      id: r.id,
      label: r.label,
      done: parts.length > 0 && open.length === 0,
      optional: parts.length > 0 && parts.every((s) => s.optional),
      // Where the beginner should look next inside this step, else what was found.
      hint: (next && r.from.includes(next.id) ? next : open[0] || parts[parts.length - 1])?.hint || '',
    };
  });
}

export function StepRail({ steps, active, onStep }: { steps: DesignStep[]; active: DesignerStep; onStep(id: DesignerStep): void }) {
  const rail = railSteps(steps);
  const next = nextStep(steps);
  const nextRail = next ? RAIL.find((r) => r.from.includes(next.id))?.id : null;
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-white/5 bg-neutral-900/40 px-4 py-1 text-[11px]" data-testid="step-rail" role="tablist" aria-label="Steps">
      {rail.map((s, i) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={active === s.id}
          data-step={s.id}
          data-done={s.done ? '1' : '0'}
          title={s.hint}
          onClick={() => onStep(s.id)}
          className={cx(
            'flex items-center gap-1.5 rounded px-2 py-[2px]',
            active === s.id ? 'bg-white/10 text-slate-100' : s.done ? 'text-emerald-300/90 hover:bg-emerald-400/10' : nextRail === s.id ? 'text-amber-200 hover:bg-amber-400/10' : 'text-slate-400 hover:bg-white/5',
          )}
        >
          <span aria-hidden className={cx('flex h-4 w-4 items-center justify-center rounded-full text-[9px]', s.done ? 'bg-emerald-400/20' : nextRail === s.id ? 'bg-amber-400/25 ring-1 ring-amber-400/50' : 'bg-white/10')}>{s.done ? '✓' : i + 1}</span>
          {s.label}
          {s.optional && !s.done && <span className="text-slate-500">(optional)</span>}
        </button>
      ))}
      <span className="ml-3 min-w-0 flex-1 truncate text-slate-400" data-testid="steps-next">
        {next ? `Next: ${next.hint}` : 'Ready: everything is on air.'}
      </span>
    </div>
  );
}

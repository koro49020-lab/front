// New-shell StepRail: three steps, in the order a beginner builds an overlay:
//   ① Design     add boxes, text and pictures, and style them
//   ② Link data  pick a box, choose the live data it shows
//   ③ Animate    pick a box, choose when it moves; try it with the test bar
// Each step shows only its own panels (DesignerEditor / AddDock / ContextDock / NewBottomDock
// read `activeStep`). Click = jump, never a locked wizard; "Next" walks forward, and on the
// last step it opens Publish. Templates live inside Design, Publish stays in the top bar.
// Done ticks come from progress.ts designProgress().

import React from 'react';
import type { DesignStep, StepId } from '../progress.ts';
import { cx } from '../ui.tsx';
import type { DesignerStep } from './slots.ts';

export type RailStep = 'design' | 'data' | 'motion';

export const RAIL: ReadonlyArray<{ id: RailStep; label: string; from: StepId[]; doing: string }> = [
  { id: 'design', label: 'Design', from: ['start'], doing: 'Add boxes, text and pictures from the left, then style them on the right.' },
  { id: 'data', label: 'Link data', from: ['data'], doing: 'Click a box, then choose what live data it shows. Or drag a field from the left onto a box.' },
  { id: 'motion', label: 'Animate', from: ['animate'], doing: 'Click a box, then choose when it moves. Test it with the bar at the bottom.' },
];

/** The rail step a shell step belongs to (the old 5-step ids fold in: template → design, publish → motion). */
export function railOf(step: DesignerStep): RailStep {
  if (step === 'data' || step === 'motion') return step;
  if (step === 'publish') return 'motion';
  return 'design';
}

/** Rail state from the progress steps: done when every folded step is done; optional when all of them are. */
export function railSteps(steps: DesignStep[]): Array<{ id: RailStep; label: string; done: boolean; optional: boolean; hint: string }> {
  return RAIL.map((r) => {
    const parts = steps.filter((s) => r.from.includes(s.id));
    return {
      id: r.id,
      label: r.label,
      done: parts.length > 0 && parts.every((s) => s.done),
      optional: parts.length > 0 && parts.every((s) => s.optional),
      hint: parts.find((s) => !s.done)?.hint || parts[parts.length - 1]?.hint || r.doing,
    };
  });
}

export function StepRail({ steps, active, onStep, onFinish }: {
  steps: DesignStep[];
  active: DesignerStep;
  onStep(id: DesignerStep): void;
  /** After the last step: Preview & publish. */
  onFinish?(): void;
}) {
  const rail = railSteps(steps);
  const cur = railOf(active);
  const at = RAIL.findIndex((r) => r.id === cur);
  const next = RAIL[at + 1];
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-white/10 bg-neutral-900/70 px-4 py-2" data-testid="step-rail" role="tablist" aria-label="Steps">
      {rail.map((s, i) => (
        <React.Fragment key={s.id}>
          {i > 0 && <span aria-hidden className="text-slate-600">›</span>}
          <button
            type="button"
            role="tab"
            aria-selected={cur === s.id}
            data-step={s.id}
            data-done={s.done ? '1' : '0'}
            title={s.hint}
            onClick={() => onStep(s.id)}
            className={cx(
              'flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold',
              cur === s.id ? 'bg-amber-400/20 text-amber-100 ring-1 ring-amber-400/50' : s.done ? 'text-emerald-300/90 hover:bg-emerald-400/10' : 'text-slate-400 hover:bg-white/5',
            )}
          >
            <span aria-hidden className={cx('flex h-5 w-5 items-center justify-center rounded-full text-[10px]', cur === s.id ? 'bg-amber-400 text-neutral-950' : s.done ? 'bg-emerald-400/20' : 'bg-white/10')}>
              {s.done && cur !== s.id ? '✓' : i + 1}
            </span>
            {s.label}
            {s.optional && !s.done && <span className="font-normal text-slate-500">(optional)</span>}
          </button>
        </React.Fragment>
      ))}
      <span className="ml-3 min-w-0 flex-1 truncate text-[11px] text-slate-400" data-testid="steps-next">{RAIL[at].doing}</span>
      {at > 0 && (
        <button type="button" className="rounded px-2 py-1 text-[11px] text-slate-400 hover:bg-white/5 hover:text-slate-100" onClick={() => onStep(RAIL[at - 1].id)} data-testid="step-back">
          ← Back
        </button>
      )}
      {next ? (
        <button type="button" className="rounded bg-amber-400/90 px-3 py-1 text-[11px] font-semibold text-neutral-950 hover:bg-amber-300" onClick={() => onStep(next.id)} data-testid="step-next">
          Next: {next.label} →
        </button>
      ) : onFinish ? (
        <button type="button" className="rounded bg-amber-400/90 px-3 py-1 text-[11px] font-semibold text-neutral-950 hover:bg-amber-300" onClick={onFinish} data-testid="step-next">
          Preview &amp; publish →
        </button>
      ) : null}
    </div>
  );
}

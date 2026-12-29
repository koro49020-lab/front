// Browse the ready-made animations: search, grouped by family, and each one
// plays in its own little thumbnail when you point at it — so 180 presets can
// be chosen by look, not by name.
//
// Simplify W1 (all optional, the old call sites behave as before):
//   • category tabs when the rule fits several groups,
//   • a "Suggested / All" switch (Simple mode opens on the short list),
//   • thumbnails shaped like the layer (`aspect`),
//   • ▶ "Preview on this layer" per tile (`onPreview`): applies it and plays it on the canvas.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LayoutElement, TimelineClip } from '../schema/layoutTypes.ts';
import { applyFrame } from '../renderer/useTimeline.ts';
import { clipTime, sampleClip } from '../renderer/timeline.ts';
import { CURATED_SET, DEFAULT_OPTIONS, EFFECT_GROUP_LABEL, type EffectDef, type EffectGroup } from './animationEffects.ts';

// The thumbnail is a 320×180 "stage" drawn at 22 %: presets move in real pixels.
const STAGE = { w: 320, h: 180, scale: 0.22 };

/** The demo layer: 120×60 by default, or the selected layer's shape (w/h clamped 0.25–4). */
function demoFor(aspect: number | undefined): LayoutElement {
  const a = aspect && Number.isFinite(aspect) ? Math.max(0.25, Math.min(4, aspect)) : 2;
  const area = 7200;
  let w = Math.sqrt(area * a);
  let h = w / a;
  if (w > 260) { w = 260; h = w / a; }
  if (h > 140) { h = 140; w = h * a; }
  w = Math.round(w); h = Math.round(h);
  return { id: 'demo', type: 'rect', x: Math.round((STAGE.w - w) / 2), y: Math.round((STAGE.h - h) / 2), w, h, style: { fill: '#fbbf24' } };
}

function Thumb({ effect, playing, demo }: { effect: EffectDef; playing: boolean; demo: LayoutElement }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const base = useMemo(() => ({ x: demo.x, y: demo.y, w: demo.w, h: demo.h, rotation: 0, opacity: 1 }), [demo]);
  const clip = useMemo<TimelineClip>(() => {
    const built = effect.build(demo, { ...DEFAULT_OPTIONS, hold: 700 });
    return { id: 't', duration: built.duration, trigger: { type: 'enter' }, tracks: built.tracks, ...(built.loop ? { loop: true } : null) };
  }, [effect, demo]);
  useEffect(() => {
    const node = boxRef.current;
    if (!node) return;
    if (!playing) {
      // at rest: show the layer as it normally looks ("out" effects start from it, "in" effects end on it)
      applyFrame(node, base, effect.group === 'in' || effect.group === 'popup' ? sampleClip(clip, effect.group === 'popup' ? clip.duration / 2 : clip.duration, null) : null);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      // play, pause briefly at the end, and go again
      const total = clip.duration + 500;
      const e = (performance.now() - start) % total;
      const { t } = clipTime({ ...clip, loop: undefined }, Math.min(e, clip.duration));
      applyFrame(node, base, sampleClip(clip, clip.loop ? e % clip.duration : t, null));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, clip, effect.group, base]);
  return (
    <div className="relative shrink-0 overflow-hidden rounded bg-black/50" style={{ width: STAGE.w * STAGE.scale, height: STAGE.h * STAGE.scale }} aria-hidden>
      <div style={{ position: 'absolute', left: 0, top: 0, width: STAGE.w, height: STAGE.h, transform: `scale(${STAGE.scale})`, transformOrigin: '0 0' }}>
        <div ref={boxRef} style={{ position: 'absolute', left: demo.x, top: demo.y, width: demo.w, height: demo.h, borderRadius: 8, background: 'var(--tl-fill, #fbbf24)' }} />
      </div>
    </div>
  );
}

/** A tile: plain (old dialog), or wrapped so the ▶ preview button can sit on it. */
function Tile({ wrap, children }: { wrap: boolean; children?: React.ReactNode }) {
  return wrap ? <div className="relative">{children}</div> : <>{children}</>;
}

export function EffectGallery({ groups, value, onPick, onClose, startSuggested, aspect, onPreview }: {
  /** The effects that fit the rule's trigger, by group. */
  groups: Array<{ group: EffectGroup; effects: EffectDef[] }>;
  value: string | null;
  onPick(effectId: string): void;
  onClose(): void;
  /** Open on the short "Suggested" list (Simple mode). Default: all. */
  startSuggested?: boolean;
  /** The selected layer's width / height, for the thumbnails. */
  aspect?: number;
  /** ▶ on a tile: apply it and play it on the real layer (the gallery stays open). */
  onPreview?(effectId: string): void;
}) {
  const [query, setQuery] = useState('');
  const [hover, setHover] = useState<string | null>(null);
  const [tab, setTab] = useState<EffectGroup | 'all'>('all');
  const hasCurated = groups.some((g) => g.effects.some((e) => CURATED_SET.has(e.id)));
  const [suggested, setSuggested] = useState(!!startSuggested && hasCurated);
  const demo = useMemo(() => demoFor(aspect), [aspect]);
  // The tabs and the Suggested switch are the new shell's; the old Browse… dialog stays as it was.
  const enhanced = startSuggested !== undefined;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const shown = groups
    .filter((g) => tab === 'all' || g.group === tab)
    .map((g) => ({ ...g, effects: g.effects.filter((e) => (!suggested || CURATED_SET.has(e.id) || e.id === value) && (!q || `${e.label} ${e.family} ${EFFECT_GROUP_LABEL[e.group]}`.toLowerCase().includes(q))) }))
    .filter((g) => g.effects.length > 0);
  const total = groups.reduce((n, g) => n + g.effects.length, 0);
  const tabBtn = (id: EffectGroup | 'all', label: string) => (
    <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
      className={`rounded px-2 py-0.5 text-[11px] ${tab === id ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400 hover:bg-white/5'}`}>{label}</button>
  );

  return (
    <div className="fixed inset-0 z-[112] flex items-center justify-center bg-black/60 p-4" onMouseDown={onClose} data-testid="effect-gallery">
      <div className="flex max-h-[86vh] w-full max-w-5xl flex-col rounded-lg border border-white/10 bg-neutral-900 text-slate-200 shadow-2xl" role="dialog" aria-label="Choose an animation" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <div className="text-sm font-semibold text-slate-100">Choose an animation</div>
          <span className="text-[11px] text-slate-500">{total} that fit this rule · point at one to see it move</span>
          <input
            autoFocus
            className="ml-auto w-64 rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-slate-100 outline-none focus:border-amber-400/60"
            placeholder="Search — slide, bounce, wipe, flip…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
          />
          <button type="button" className="text-slate-500 hover:text-slate-200" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        {enhanced && (groups.length > 1 || hasCurated) && (
          <div className="flex flex-wrap items-center gap-1 border-b border-white/5 px-4 py-1.5" data-testid="effect-gallery-tabs">
            {groups.length > 1 && <div className="flex flex-wrap gap-1" role="tablist" aria-label="Kind of animation">{[tabBtn('all', 'All kinds'), ...groups.map((g) => tabBtn(g.group, EFFECT_GROUP_LABEL[g.group]))]}</div>}
            {hasCurated && (
              <div className="ml-auto flex overflow-hidden rounded border border-white/10" role="group" aria-label="How many to show">
                {([[true, 'Suggested'], [false, `All ${total}`]] as const).map(([v, label]) => (
                  <button key={String(v)} type="button" aria-pressed={suggested === v} onClick={() => setSuggested(v)}
                    className={`px-2 py-0.5 text-[11px] ${suggested === v ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400 hover:bg-white/5'}`}>{label}</button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {shown.length === 0 && <div className="text-xs text-slate-500">Nothing matches “{query}”.</div>}
          {shown.map((g) => {
            const families = Array.from(new Set(g.effects.map((e) => e.family)));
            return (
              <div key={g.group} className="mb-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-200/90">{EFFECT_GROUP_LABEL[g.group]} <span className="text-slate-600">· {g.effects.length}</span></div>
                {families.map((fam) => (
                  <div key={fam} className="mb-2">
                    <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">{fam}</div>
                    <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {g.effects.filter((e) => e.family === fam).map((e) => (
                        <Tile key={e.id} wrap={!!onPreview}>
                          <button
                            type="button"
                            data-effect={e.id}
                            onMouseEnter={() => setHover(e.id)}
                            onMouseLeave={() => setHover((h) => (h === e.id ? null : h))}
                            onFocus={() => setHover(e.id)}
                            onClick={() => { onPick(e.id); onClose(); }}
                            className={`flex ${onPreview ? 'w-full pr-8 ' : ''}items-center gap-2 rounded border p-1.5 text-left text-[11px] ${value === e.id ? 'border-amber-400/70 bg-amber-400/10 text-amber-100' : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-amber-400/40 hover:bg-white/[0.06]'}`}
                          >
                            <Thumb effect={e} playing={hover === e.id} demo={demo} />
                            <span className="min-w-0 flex-1 leading-tight">{e.label}</span>
                          </button>
                          {onPreview && (
                            <button type="button" data-preview-effect={e.id} title="Preview on this layer (applies it; Ctrl+Z undoes)" aria-label={`Preview ${e.label} on this layer`}
                              onClick={() => onPreview(e.id)}
                              className="absolute right-1 top-1/2 -translate-y-1/2 rounded border border-white/10 bg-black/40 px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-amber-400/60">▶</button>
                          )}
                        </Tile>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

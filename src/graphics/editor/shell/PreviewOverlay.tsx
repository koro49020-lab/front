// Full-window preview of the draft. Moved as-is out of DesignerEditor.tsx (W0 shell split).

import React, { useEffect, useRef, useState } from 'react';
import type { LayoutDocument } from '../../schema/layoutTypes.ts';
import { LayoutRenderer } from '../../renderer/LayoutRenderer.tsx';
import { Btn, cx } from '../ui.tsx';

/** Which engine feeds the canvas: the live match, or the scripted sample match. */
export type PreviewMode = 'live' | 'sim';

type PreviewBackdrop = 'checker' | 'black' | 'white' | 'green';
const BACKDROPS: Record<PreviewBackdrop, { label: string; style: React.CSSProperties }> = {
  checker: { label: 'Transparent', style: { backgroundColor: '#1a1a1f', backgroundImage: 'linear-gradient(45deg,#232329 25%,transparent 25%),linear-gradient(-45deg,#232329 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#232329 75%),linear-gradient(-45deg,transparent 75%,#232329 75%)', backgroundSize: '24px 24px', backgroundPosition: '0 0,0 12px,12px -12px,-12px 0' } },
  black: { label: 'Black', style: { backgroundColor: '#000000' } },
  white: { label: 'White', style: { backgroundColor: '#ffffff' } },
  green: { label: 'Green', style: { backgroundColor: '#00b140' } },
};

/**
 * Full-window preview of the draft, with no editing chrome. "With animation"
 * is the runtime renderer (what OBS gets); "Still" is the same layout at rest.
 * The data is whatever the editor is on (live or simulation) and can be
 * switched here; simulated data is always labelled.
 */
export function PreviewOverlay({ doc, state, engine, assetBase, publishedUrl, onClose, mode, liveReady, onMode }: {
  doc: LayoutDocument; state: any; engine: any; assetBase?: string; publishedUrl: string | null; onClose(): void;
  mode: PreviewMode; liveReady: boolean; onMode(m: PreviewMode): void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [animated, setAnimated] = useState(true);
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>('checker');
  const [actual, setActual] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    // Esc leaves full screen first (the browser does that itself), then closes the preview.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) onClose(); };
    const onFull = () => setFull(!!document.fullscreenElement);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFull);
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    };
  }, [onClose]);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    else void root.current?.requestFullscreen?.().catch(() => {});
  };
  const seg = 'px-2 py-0.5 text-[11px]';
  const on = 'bg-amber-400/20 text-amber-100';
  const off = 'text-slate-400 hover:bg-white/5';
  return (
    <div ref={root} className="fixed inset-0 z-[90] flex flex-col bg-black" data-testid="preview-overlay">
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-2 bg-neutral-900 px-3 py-1 text-xs text-slate-300">
        <span className="font-semibold text-slate-100">Preview</span>
        <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Animation">
          <button type="button" aria-pressed={animated} className={cx(seg, animated ? on : off)} onClick={() => setAnimated(true)} title="As OBS plays it: entrances, exits, event popups on real events">With animation</button>
          <button type="button" aria-pressed={!animated} className={cx(seg, !animated ? on : off)} onClick={() => setAnimated(false)} title="Every layer at rest, nothing moving">Still</button>
        </div>
        <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Data">
          <button type="button" aria-pressed={mode === 'sim'} className={cx(seg, mode === 'sim' ? 'bg-violet-500/60 text-white' : off)} onClick={() => onMode('sim')}>Simulation</button>
          <button type="button" aria-pressed={mode === 'live'} className={cx(seg, mode === 'live' ? 'bg-red-500/70 text-white' : off)} onClick={() => onMode('live')} title={liveReady ? 'The live match' : 'Choose a tournament and round first (Live data, in the Document panel)'}>Live</button>
        </div>
        <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Background">
          {(Object.keys(BACKDROPS) as PreviewBackdrop[]).map((b) => (
            <button key={b} type="button" aria-pressed={backdrop === b} className={cx(seg, backdrop === b ? on : off)} onClick={() => setBackdrop(b)}>{BACKDROPS[b].label}</button>
          ))}
        </div>
        <div className="flex overflow-hidden rounded border border-white/10" role="group" aria-label="Size">
          <button type="button" aria-pressed={!actual} className={cx(seg, !actual ? on : off)} onClick={() => setActual(false)}>Fit</button>
          <button type="button" aria-pressed={actual} className={cx(seg, actual ? on : off)} onClick={() => setActual(true)} title={`Actual pixels: ${doc.stage.width} × ${doc.stage.height}`}>100 %</button>
        </div>
        <Btn small active={full} onClick={toggleFull}>{full ? 'Exit full screen' : 'Full screen'}</Btn>
        {mode === 'sim'
          ? <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200" data-testid="preview-data-label">SIMULATED DATA</span>
          : <span className={cx('rounded px-1.5 py-0.5 text-[10px] font-semibold', liveReady ? 'bg-red-500/20 text-red-200' : 'bg-amber-500/20 text-amber-200')} data-testid="preview-data-label">{liveReady ? 'LIVE DATA' : 'LIVE: NO ROUND CHOSEN'}</span>}
        {publishedUrl && <Btn small onClick={() => window.open(`${publishedUrl}${publishedUrl.includes('?') ? '&' : '?'}debug=1`, '_blank', 'noopener')}>Open published output</Btn>}
        <Btn small className="ml-auto" onClick={onClose}>Back to editing (Esc)</Btn>
      </div>
      <div className={cx('relative min-h-0 flex-1', actual && 'overflow-auto')} style={BACKDROPS[backdrop].style}>
        <div style={actual ? { width: doc.stage.width, height: doc.stage.height, position: 'relative' } : { position: 'absolute', inset: 0 }}>
          {animated
            ? <LayoutRenderer key="run" layout={doc} state={state} events={engine} assetBase={assetBase} fit={actual ? 1 : 'contain'} />
            : <LayoutRenderer key="still" layout={doc} state={state} events={null} mode="editor" playTimelines={false} assetBase={assetBase} fit={actual ? 1 : 'contain'} />}
        </div>
      </div>
    </div>
  );
}

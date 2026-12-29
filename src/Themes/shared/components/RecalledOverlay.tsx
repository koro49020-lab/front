import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface RecalledOverlayProps {
  playerName: string;
  rowHeight?: number;
  /** Text size in px. Default: 0.55 × row height (min 18), so it is big on every theme. */
  fontSize?: number;
  onDone: () => void;
}

const RECALL_GRADIENT: React.CSSProperties = {
  background: 'linear-gradient(135deg, #0dd10d, #067d06)',
};

export const recalledFontSize = (rowHeight?: number, fontSize?: number): number =>
  fontSize ?? (rowHeight ? Math.max(18, Math.round(rowHeight * 0.55)) : 32);

const RecalledOverlay = memo(({ playerName, rowHeight, fontSize, onDone }: RecalledOverlayProps) => {
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const [expanded, setExpanded] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(1);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => setExpanded(true));
    // rAF can be held back (hidden OBS source gate, busy page); start the wipe anyway
    const startTimer = setTimeout(() => setExpanded(true), 50);
    const outTimer = setTimeout(() => setPhase('out'), 2500);
    const doneTimer = setTimeout(() => onDone(), 3300);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(startTimer);
      clearTimeout(outTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  const size = recalledFontSize(rowHeight, fontSize);
  const label = `RECALLED - ${String(playerName || '').toUpperCase()}`;

  // Shrink only when a long name would overflow the row (measured against
  // the full row width, not the animating wipe).
  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;
    const avail = box.clientWidth - 16;
    const need = text.scrollWidth;
    setFit(avail > 0 && need > avail ? Math.max(0.5, avail / need) : 1);
  }, [label, size]);

  const isExpanded = phase === 'in' && expanded;

  return (
    <div
      ref={boxRef}
      style={{
        position: 'absolute',
        inset: 0,
        height: rowHeight ? `${rowHeight}px` : '100%',
        zIndex: 21,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          ...RECALL_GRADIENT,
          position: 'absolute',
          top: 0,
          left: 0,
          height: '100%',
          width: isExpanded ? '100%' : '0%',
          transition:
            phase === 'in' ? 'width 1.5s cubic-bezier(0.22, 1, 0.36, 1)' : 'width 0.6s cubic-bezier(0.55, 0, 1, 0.45)',
          overflow: 'hidden',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          ref={textRef}
          style={{
            fontFamily: 'AGENCYB, sans-serif',
            fontSize: `${Math.round(size * fit)}px`,
            fontWeight: 'bold',
            lineHeight: 1,
            letterSpacing: '0.06em',
            color: '#ffffff',
            textShadow: '0 2px 8px rgba(0,0,0,0.75), 0 0 2px rgba(0,0,0,0.9)',
            opacity: isExpanded ? 1 : 0,
            transition: phase === 'in' ? 'opacity 0.4s ease 0.8s' : 'opacity 0.3s ease',
            whiteSpace: 'nowrap',
            padding: '0 8px',
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
});

RecalledOverlay.displayName = 'RecalledOverlay';

export default RecalledOverlay;

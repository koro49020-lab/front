import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toKeyframes, type LogoEffect } from '../Themes/shared/logoEffects';

// DisplayHud SWITCH FLAGS EFFECT preview: a small "logo" and "flag" tile
// swapping with the picked effect, played the same way the overlays play it
// (hooks/logoFlagSwitch.ts: out half, swap, in half; 350 ms each).

const HALF_MS = 350;
const HOLD_MS = 1100;
const TILES = [
  { label: 'L', background: '#E11D2E', color: '#fff' },
  { label: 'F', background: '#F4F2EE', color: '#0B0C0E' },
];

const LogoEffectPreview: React.FC<{ effect: LogoEffect; size?: number }> = ({ effect, size = 28 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const swapped = useRef(false);

  useEffect(() => {
    let out: Animation | null = null;
    const timer = setTimeout(() => {
      const el = ref.current;
      if (!el || typeof el.animate !== 'function' || effect === 'none') { setIndex((i) => 1 - i); return; }
      out = el.animate(toKeyframes(effect, 'out'), { duration: HALF_MS, fill: 'forwards' });
      out.onfinish = () => { swapped.current = true; setIndex((i) => 1 - i); };
    }, HOLD_MS);
    return () => { clearTimeout(timer); out?.cancel(); };
  }, [effect, index]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!swapped.current || !el) return;
    swapped.current = false;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(toKeyframes(effect, 'in'), { duration: HALF_MS });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const tile = TILES[index];
  return (
    <span style={{ display: 'inline-flex', width: size, height: size, overflow: 'hidden', border: '1px solid #3a3c42', borderRadius: 4, background: '#111215', flexShrink: 0 }} aria-hidden>
      <div
        ref={ref}
        style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: tile.background, color: tile.color, fontSize: size * 0.45, fontWeight: 800 }}
      >
        {tile.label}
      </div>
    </span>
  );
};

export default LogoEffectPreview;

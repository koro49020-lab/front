// Result controller under the Info link's stage (1920×1080, scaled to the window). Never rendered
// inside OBS (window.obsstudio), and it sits below the stage, outside the source;
// open the controller link (the Info link + &controls=1) in a browser tab on the show PC and scroll below
// the picture: the rotation's items with the one on screen lit, Prev / Next /
// Pause / Restart. A click goes to the local relay (showState.ts sendInfoCtl),
// which pushes it to every Info source — OBS included. No server traffic.
//
// Rendered only on the controller link (?controls=1), never inside OBS.

import React, { useEffect, useState } from 'react';
import { getRotationNow, useOverlayInfo, type RotationNow } from './overlayInfo.ts';
import { sendInfoCtl, useShowState } from './showState.ts';

const FRAME_H = 1080;

/** OBS Browser Sources (and OBS docks) expose window.obsstudio. */
export const IN_OBS = typeof window !== 'undefined' && !!(window as unknown as { obsstudio?: unknown }).obsstudio;

const label = (view: string, page: number | null) =>
  view.replace(/([a-z])([A-Z])/g, '$1 $2') + (page !== null ? ` · page ${page + 1}` : '');

const btn: React.CSSProperties = {
  font: '600 18px system-ui, sans-serif', padding: '10px 18px', borderRadius: 8,
  border: '1px solid #3a3f4b', background: '#1d2129', color: '#e8eaf0', cursor: 'pointer',
};

function Strip({ top }: { top: number }): React.ReactElement {
  const info = useOverlayInfo();
  const { showState } = useShowState();
  const [now, setNow] = useState<RotationNow | null>(() => getRotationNow());
  // Re-read on every change the store publishes, and once a second for the countdown.
  useEffect(() => { setNow(getRotationNow()); }, [info.view, info.theme, info.rotating, showState]);
  useEffect(() => {
    const id = setInterval(() => setNow(getRotationNow()), 1000);
    return () => clearInterval(id);
  }, []);

  const wrap: React.CSSProperties = {
    position: 'absolute', top, left: 0, width: '100%', minHeight: 200, boxSizing: 'border-box',
    padding: '16px 24px', background: '#0f1115', borderTop: '2px solid #2b6cff', color: '#e8eaf0',
    font: '500 18px system-ui, sans-serif', display: 'flex', flexDirection: 'column', gap: 12, zIndex: 10,
  };

  const status = showState?.inGame
    ? (showState.blackInfo ? 'Game running — Auto-result is black (no data, no load)' : 'Game running')
    : 'Result / between games';

  if (!now) {
    return (
      <div style={wrap}>
        <div><b>Result controller</b> · {status}</div>
        <div style={{ opacity: 0.75 }}>
          Showing one view: {info.view ? label(info.view, null) : '—'}. Set a rotation on the website (DisplayHud → Auto-result → Scene) to control it from here.
        </div>
      </div>
    );
  }

  const { rotation, slot, order, starts, counts, total, page, paused } = now;
  const ms = rotation.intervalSec * 1000;
  const loop = Math.floor(slot / total);
  const pos = slot % total;
  const goSlot = (target: number, pause = paused) => {
    const s = Math.max(0, target);
    sendInfoCtl({ anchor: Date.now() - s * ms, paused: pause, slot: s });
  };

  return (
    <div style={wrap}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <b>Result controller</b>
        <span style={{ opacity: 0.75 }}>{status}</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={btn} onClick={() => goSlot(0, false)}>⟲ Restart</button>
        <button type="button" style={btn} onClick={() => goSlot(slot - 1)}>◀ Prev</button>
        <button type="button" style={btn} onClick={() => goSlot(slot, !paused)}>{paused ? '▶ Resume' : '❚❚ Pause'}</button>
        <button type="button" style={btn} onClick={() => goSlot(slot + 1)}>Next ▶</button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {order.map((itemIndex, i) => {
          const it = rotation.items[itemIndex];
          const on = pos >= starts[i] && pos < starts[i] + counts[i];
          return (
            <button
              key={`${itemIndex}-${i}`}
              type="button"
              onClick={() => goSlot(loop * total + starts[i])}
              style={{ ...btn, background: on ? '#2b6cff' : btn.background, borderColor: on ? '#2b6cff' : '#3a3f4b' }}
            >
              {i + 1}. {label(it.view, it.page)}{it.theme ? ` (${it.theme})` : ''}
              {counts[i] > 1 && ` · ${on && page !== null ? `page ${page + 1}/` : ''}${counts[i]} pages`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const InfoControlStrip: React.FC<{ enabled: boolean; top?: number }> = ({ enabled, top = FRAME_H }) => {
  if (!enabled || IN_OBS) return null;
  return <Strip top={top} />;
};

export default InfoControlStrip;

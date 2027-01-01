// The Info link's background (overlayInfo.ts scene.background): a picture, or
// a muted looping video, filling its parent. A failed load is retried 5 s, 10 s, 20 s … up to 5 min,
// like public/asset.html, so a CDN hiccup never needs an OBS refresh.
// On an overlay page the first load goes through the desktop relay's disk
// cache (relayMedia), so OBS reloads and end-of-game remounts never download
// it again; if the relay can't answer, the direct CDN link is used instead.

import React, { useEffect, useState } from 'react';
import { backgroundFilter, type InfoBackground } from './overlayInfo.ts';
import { relayMedia } from '../Themes/shared/cdnImage';

const SceneBackground: React.FC<{ background: InfoBackground; style?: React.CSSProperties }> = ({ background, style }) => {
  const [attempt, setAttempt] = useState(0);
  const [failedAt, setFailedAt] = useState<number | null>(null);
  useEffect(() => { setAttempt(0); setFailedAt(null); }, [background.url]);
  useEffect(() => {
    if (failedAt === null) return undefined;
    const id = setTimeout(() => { setFailedAt(null); setAttempt((a) => a + 1); }, Math.min(300000, 5000 * 2 ** Math.min(6, attempt)));
    return () => clearTimeout(id);
  }, [failedAt, attempt]);

  const base = background.url;
  const cached = relayMedia(base);
  // attempt 0: the relay copy (when there is one); after a failure, the CDN.
  const src = attempt === 0 ? cached : (cached !== base && attempt === 1 ? base : `${base}${base.includes('?') ? '&' : '?'}r=${attempt}`);
  const media: React.CSSProperties = {
    position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: background.fit, display: 'block',
    // Hue / saturation / lightness from the tournament form, applied here (the file is untouched).
    filter: backgroundFilter(background),
  };
  const onError = () => {
    // A relay miss goes straight to the CDN, without the retry wait.
    if (attempt === 0 && cached !== base) { setAttempt(1); return; }
    setFailedAt(Date.now());
  };
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', ...style }}>
      {background.kind === 'video' ? (
        <video key={src} src={src} style={media} autoPlay muted loop playsInline preload="auto" onError={onError} />
      ) : (
        <img key={src} src={src} style={media} alt="" decoding="async" onError={onError} />
      )}
    </div>
  );
};

export default SceneBackground;

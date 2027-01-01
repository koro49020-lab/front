// A built-in theme's own full-screen background (DisplayHud DEFAULT BACKGROUND).
// It sits behind the theme's full-screen views (post-match, awards, pre-match,
// prize pool, match report, schedule), never behind on-air overlays. Off =
// transparent, as before.
//
// It follows the tournament's colours: the video plays in grey (its light and
// dark kept), and a primary → secondary gradient on top with mix-blend-mode
// `color` gives it the tournament's hues. A tournament with its own uploaded
// background (Tournaments → Overlay background) shows that one instead, as
// uploaded (the caller decides; see PublicThemeRenderer).
//
// The file is one of the website's own static files (front/public/backgrounds),
// so it comes from the site host, never the Render API server, and OBS keeps
// it in its cache after the first load.

import React, { useEffect, useRef } from 'react';
import { isPaused as gatePaused, subscribePause } from '../../dashboard/visibilityGate';

/**
 * Play the video only while someone can actually see it; pause it otherwise.
 * Hidden means any of: the browser tab is hidden, OBS says the Browser Source
 * is not visible in any scene / preview / projector, the desktop hide hotkey
 * has faded the overlay out (the overlay visibility gate), or the video is
 * scrolled / laid out off-screen. Shown again → it plays again.
 */
function usePlayWhenSeen(ref: React.RefObject<HTMLVideoElement>, enabled: boolean) {
  useEffect(() => {
    const v = ref.current;
    if (!enabled || !v || typeof window === 'undefined') return;
    let obsHidden = false;
    let inView = true;
    const update = () => {
      const docHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const hidden = docHidden || obsHidden || !inView || gatePaused();
      if (hidden) {
        if (!v.paused) v.pause();
      } else if (v.paused) {
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => { /* autoplay refused; retried on next show */ });
      }
    };
    const onObs = (e: Event) => {
      const visible = (e as CustomEvent<{ visible?: boolean }>).detail?.visible;
      if (typeof visible === 'boolean') { obsHidden = !visible; update(); }
    };
    window.addEventListener('obsSourceVisibleChanged', onObs);
    document.addEventListener('visibilitychange', update);
    const unsubGate = subscribePause(update);
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((entries) => {
        const last = entries[entries.length - 1];
        if (last) { inView = last.isIntersecting; update(); }
      });
      io.observe(v);
    }
    update();
    return () => {
      window.removeEventListener('obsSourceVisibleChanged', onObs);
      document.removeEventListener('visibilitychange', update);
      unsubGate();
      io?.disconnect();
    };
  }, [ref, enabled]);
}

/** The default background of each built-in theme that has one. */
export const THEME_DEFAULT_BACKGROUNDS: Record<string, { url: string; kind: 'video' | 'image' }> = {
  Theme10: { url: '/backgrounds/theme10-default.mp4', kind: 'video' },
  Theme13: { url: '/backgrounds/theme13-default.mp4', kind: 'video' },
};

/** Views that are full-screen screens (the DisplayHud groups Post match, Awards,
 *  Pre-match, Prize pool, Match report, Schedule): the default background goes
 *  behind these only. */
export const BACKDROP_VIEWS: ReadonlySet<string> = new Set([
  // Post match — overall
  'OverAllData', 'OverallFrags',
  // Post match — this match
  'mvp', 'Achive', 'WwcdStats', 'WwcdSummary', 'MatchSummary', 'MatchData', 'MatchFragrs', 'playerH2H', 'TeamH2H',
  // Awards
  'Champions', '1stRunnerUp', '2ndRunnerUp', 'EventMvp',
  // Pre-match
  'CommingUpNext', 'highlightPoints', 'slots', 'RosterShowCase', 'PlayerSwitch',
  // Prize pool, Match report
  'PrizePool', 'FinishDamage',
  // Schedule
  'Schedule', 'HighlightSchedule',
]);

/** The theme's default background for this view, or null (no default, or not a full-screen view). */
export function themeDefaultBackground(theme: string | null | undefined, view: string | null | undefined) {
  if (!theme || !view || !BACKDROP_VIEWS.has(view)) return null;
  return THEME_DEFAULT_BACKGROUNDS[theme] || null;
}

const ThemeDefaultBackground: React.FC<{
  url: string;
  kind: 'video' | 'image';
  primary?: string;
  secondary?: string;
}> = ({ url, kind, primary, secondary }) => {
  const p = primary || '';
  const s = secondary || p;
  const tinted = !!p;
  const videoRef = useRef<HTMLVideoElement>(null);
  usePlayWhenSeen(videoRef, kind === 'video');
  const media: React.CSSProperties = {
    position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block',
    // grey first, so the tint below decides the colours; a touch more contrast keeps the waves crisp
    filter: tinted ? 'grayscale(1) contrast(1.12)' : undefined,
  };
  return (
    <div data-testid="theme-default-bg" style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, overflow: 'hidden', pointerEvents: 'none', background: '#05050A' }}>
      {kind === 'video'
        ? <video ref={videoRef} src={url} style={media} muted loop playsInline preload="auto" />
        : <img src={url} style={media} alt="" decoding="async" />}
      {tinted && (
        <div
          data-testid="theme-default-bg-tint"
          style={{ position: 'absolute', inset: 0, background: `linear-gradient(120deg, ${p} 0%, ${s} 100%)`, mixBlendMode: 'color' }}
        />
      )}
    </div>
  );
};

export default ThemeDefaultBackground;

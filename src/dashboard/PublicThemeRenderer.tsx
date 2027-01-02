import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  readCachedStatic,
  writeCachedStatic,
  publicCacheBustKey,
  PUBLIC_CACHE_INVALIDATION_EVENT,
} from './publicCache.ts';
import { registerOverlaySW } from './registerOverlaySW.ts';
import { useOverlaySyncTarget } from './overlaySync.ts';
import { useOverlayEngine, useEngineEvent } from '../overlayClient/react.ts';
import { createAppTransport } from '../overlayClient/appTransport.ts';
import { viewNeedsLiveTier } from '../overlayClient/viewTiers.ts';
import type { EngineOptions } from '../overlayClient/engineTypes.ts';

// Theme component registry (require.context over Themes/ThemeN/{on,off}-screen)
// lives in Themes/registry.ts, shared with the Designer's built-in graphics.
import { AVAILABLE_THEMES } from '../Themes/registry.ts';
import { PLACEHOLDER_STYLE, renderThemeView } from './themeViews.tsx';
import TeamSlotsObserver from '../Themes/shared/components/TeamSlotsObserver.tsx';
import { useRankingReplay } from '../Themes/shared/hooks/rankingPager.ts';
import { isOnAirView, useRelayOverlayHidden } from './overlayHidden.ts';
import { INFO_LINK_VIEW, INFO_STAGE_H, INFO_STAGE_W, cleanBackground, enableInfoPageLearning, layoutCrop, layoutSy, useOverlayInfo, type InfoLayout } from './overlayInfo.ts';
import SceneBackground from './SceneBackground.tsx';
import ThemeDefaultBackground, { themeDefaultBackground } from '../Themes/shared/ThemeDefaultBackground';
import { useDefaultBgOn } from '../Themes/shared/hooks/logoFlagSwitch';
import { useShowState } from './showState.ts';
import { STUDIO_LINK_VIEW, useStudioItem } from './studioState.ts';
import InfoControlStrip from './InfoControlStrip.tsx';
import { loadPlayerPhotos, reshufflePlayerPhotos, usePlayerPhotosVersion } from '../Themes/shared/playerPhoto.ts';
import { useDefaultCharactersVersion, withDefaultCharacters } from '../Themes/shared/defaultCharacter.ts';


// ============================================================================
// Live data
// ============================================================================
// Everything protocol-related — bulk hydration, socket join/rejoin, protobuf
// delta merge, seq-gap/stall snapshot recovery, the publicRev gate, structure
// and invalidation refetches, the followSelected match boundary — is the
// shared overlay engine (overlayClient/engine.ts), the SAME code the external
// SDK and the Designer run. This component only adds what is specific to the
// built-in themes: the localStorage shell cache, "swap the view only once its
// data is in hand", and the public-cache invalidation listeners.
//
// Backpack info (Upper / mvp) is not fetched: the backend route is a stub that
// always returns an empty list, and the old per-tick fetch was already
// disabled behind BACKPACK_ENABLED=false. Themes receive `backpackInfo: null`,
// exactly as before.

// Opt-in cache/live-boundary diagnostics — add ?debug=1 to the overlay URL.
// Off by default so a production OBS source's console isn't spammed every tick.
const DEBUG_PUBLIC_CACHE =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('debug') === '1';

const PublicThemeRenderer: React.FC = () => {
  // /public/live/:overlayKey is a permanent link: no tournament, round or
  // match in the URL, only the account's overlay key.
  const { tournamentId: urlTournamentId, roundId: urlRoundId, matchId: urlMatchId, overlayKey } = useParams<{
    tournamentId: string;
    roundId: string;
    matchId: string;
    overlayKey: string;
  }>();
  const [searchParams] = useSearchParams();
  // An Info link (DisplayHud's Info tile, view=Info) shows whatever view the
  // tile's dropdown picked last, in the theme picked on the website
  // (overlayInfo.ts). A change is an ordinary view/theme switch: the engine
  // refetches for it and the old frame stays up until the new data is in hand.
  const urlView = searchParams.get('view') || 'Lower';
  const infoLink = urlView === INFO_LINK_VIEW;
  if (infoLink) enableInfoPageLearning();
  const overlayInfo = useOverlayInfo();
  // While a match is played (desktop app, local relay: showState.ts) an Info
  // link is a plain black frame: no theme mounted, no engine, no data.
  const { showState } = useShowState();
  // A 3D Studio link (view=Studio): the page on the desktop app's 3D studio
  // wall (studioState.ts). Its view and theme follow the studio's current item,
  // pushed by the local relay; black during a game like the Info link.
  const studioLink = urlView === STUDIO_LINK_VIEW;
  const studio = useStudioItem(studioLink);
  const gameBlack = (infoLink && !!showState?.inGame && showState.blackInfo !== false)
    || (studioLink && !!showState?.inGame && studio.state?.blackInGame !== false);
  const view = infoLink ? (overlayInfo.view || 'OverAllData') : studioLink ? (studio.item?.view || 'OverAllData') : urlView;
  const linkTheme = infoLink ? (overlayInfo.theme || searchParams.get('theme')) : studioLink ? (studio.item?.theme || searchParams.get('theme')) : searchParams.get('theme');
  const requestedTheme = linkTheme || 'Theme1';
  // Observer panel (DisplayHud's Team Slots tile): not a theme view. Its link
  // carries view=LiveStats so the backend and relay send it exactly the
  // LiveStats feed, with no new view key to mirror in their tier lists.
  const teamSlotsPanel = searchParams.get('panel') === 'teamSlots';

  // SYNC OVERLAY: if this link's account has a sync target set, render that
  // round instead of the one in the URL (overlaySync.ts). Everything below
  // works off these effective ids; with no target they ARE the URL's ids.
  const sync = useOverlaySyncTarget(urlTournamentId, urlRoundId, overlayKey);
  const { tournamentId, roundId } = sync;
  // A redirected link's match id / schedule picks belong to the URL's round,
  // not the one being shown — follow the target round's own selection.
  const matchId = sync.redirected ? undefined : urlMatchId;
  const followSelected = sync.redirected
    || (searchParams.get('followSelected') || 'false').toLowerCase() === 'true';
  // Same list → same array, so the views it's passed to don't re-render on every tick.
  const scheduleParam = searchParams.get('scheduleMatches') || '';
  const urlScheduleMatchIds = useMemo(() => (scheduleParam ? scheduleParam.split(',') : []), [scheduleParam]);
  const selectedScheduleMatchIds = sync.redirected ? sync.scheduleMatches : urlScheduleMatchIds;

  // Silently fall back to Theme1 for an unknown/unbuilt theme (e.g. a stale
  // ?theme=Theme2 link) rather than rendering nothing.
  const theme = AVAILABLE_THEMES.includes(requestedTheme) ? requestedTheme : 'Theme1';

  // What's actually rendered right now — deliberately decoupled from the
  // `view`/`theme` TARGET above. It only follows once the engine has applied
  // a fetch made for the new target (the bulkApplied handler below), so a
  // switch never shows a blank/loading frame or a wrong-shaped render: the old
  // view stays up, unchanged, until the new one is ready, then both flip.
  const [displayedView, setDisplayedView] = useState(view);
  const [displayedTheme, setDisplayedTheme] = useState(theme);
  // Changes when a page is picked on DisplayHud: the ranking is mounted again
  // and plays its animation on that page (rankingPager.ts).
  const rankingReplay = useRankingReplay(displayedView);
  // Extra player poses (Themes/shared/playerPhoto.ts): the pose list is loaded
  // once per tournament, and every view change picks new random poses.
  useEffect(() => { loadPlayerPhotos(tournamentId); }, [tournamentId]);
  const photosVersion = usePlayerPhotosVersion();
  // Players with no photo get one of the default characters each (defaultCharacter.ts).
  const charactersVersion = useDefaultCharactersVersion();
  const posesView = useRef(displayedView);
  if (posesView.current !== displayedView) {
    posesView.current = displayedView;
    reshufflePlayerPhotos();
  }
  // The hide hotkey (Ctrl+Shift+F8 by default) in the desktop app fades this page out (through the local
  // relay), but only while it shows an On-air view.
  useRelayOverlayHidden(isOnAirView(displayedView));

  // Info link placement on its 1920×1080 stage. It follows the view that is
  // on screen, not the target: while the old view stays up waiting for the new
  // one's data, it keeps the old placement, so nothing jumps early.
  const [shownLayout, setShownLayout] = useState<InfoLayout>(overlayInfo.layout);
  useEffect(() => {
    if (displayedView === view && displayedTheme === theme) setShownLayout(overlayInfo.layout);
  }, [displayedView, displayedTheme, view, theme, overlayInfo.layout]);
  // The stage is drawn at 1920×1080 and fitted whole into the window (a
  // 1920×1080 OBS source shows it 1:1), with no scroll bars: exactly the
  // picture the Scene editor shows. The controller link (&controls=1) fits
  // the width instead and scrolls down to the controls under the picture.
  const controlsLink = infoLink && searchParams.get('controls') === '1';
  // The Scene editor's live preview (controls=0): never a scroll bar inside it.
  const editorPreview = !infoLink && searchParams.get('controls') === '0';
  useEffect(() => {
    if (!editorPreview && !studioLink) return undefined;
    const html = document.documentElement.style.overflow;
    const body = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = html; document.body.style.overflow = body; };
  }, [editorPreview, studioLink]);
  const fitZoom = () => (controlsLink
    ? window.innerWidth / INFO_STAGE_W
    : Math.min(window.innerWidth / INFO_STAGE_W, window.innerHeight / INFO_STAGE_H));
  const [stageZoom, setStageZoom] = useState(() => (typeof window !== 'undefined' ? fitZoom() : 1));
  useEffect(() => {
    if (!infoLink) return undefined;
    const onResize = () => setStageZoom(fitZoom());
    window.addEventListener('resize', onResize);
    onResize();
    if (controlsLink) return () => window.removeEventListener('resize', onResize);
    const html = document.documentElement.style.overflow;
    const body = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('resize', onResize);
      document.documentElement.style.overflow = html;
      document.body.style.overflow = body;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infoLink, controlsLink]);

  // Static shell (tournament / round / matches list) from localStorage, read
  // once per round (mount, or a SYNC OVERLAY redirect), so header/branding
  // paint on the first frame after a hard OBS reload. Never live data — see
  // publicCache.ts.
  const initialStaticCache = useMemo(() => {
    if (!tournamentId || !roundId) return null;
    return readCachedStatic(tournamentId, roundId);
  }, [tournamentId, roundId]);

  // Register the overlay service worker (front/public/overlay-sw.js). It
  // cache-firsts the app shell + <img>/font assets so a hard OBS Browser
  // Source reload paints branding/logos/art from disk even offline. It never
  // touches the data path (/api, /public/bulk, /socket.io).
  useEffect(() => {
    registerOverlaySW();
  }, []);

  const engineOptions = useMemo<EngineOptions | null>(() => {
    if (!tournamentId || !roundId || gameBlack) return null;
    return {
      tournamentId,
      roundId,
      matchId: matchId || null,
      followSelected,
      view,
      // Echoed back on bulkApplied: the theme that fetch was made for.
      tag: theme,
      verbose: true,
      debug: DEBUG_PUBLIC_CACHE,
      initial: initialStaticCache
        ? {
            tournament: initialStaticCache.tournamentData,
            round: initialStaticCache.roundData,
            matches: initialStaticCache.matchesList,
          }
        : undefined,
    };
  }, [tournamentId, roundId, matchId, followSelected, view, theme, initialStaticCache, gameBlack]);

  const makeTransport = useCallback(() => createAppTransport(), []);
  // Off-screen views (results, standings, winners…) are not re-rendered while
  // OBS hides them; On-air views keep rendering (Alerts/Dom find their events by
  // comparing one list with the next, which must not jump across a hidden gap).
  const { state, engine } = useOverlayEngine(engineOptions, makeTransport, {}, { dataOnly: true, holdWhileUnseen: !isOnAirView(displayedView) });

  // A bulk fetch landed (past the engine's generation + revision guards):
  // write the static shell through, then flip what's on screen to the
  // view/theme that fetch was for.
  useEngineEvent(engine, 'bulkApplied', (ev) => {
    if (!engine || !tournamentId || !roundId) return;
    const s = engine.getState();
    // Identity check: around a SYNC OVERLAY redirect the engine can still be
    // holding the previous round for a moment — never file that under the new ids.
    if (s.round?._id == null || String(s.round._id) === String(roundId)) {
      writeCachedStatic(tournamentId, roundId, {
        tournamentData: s.tournament ?? null,
        roundData: s.round ?? null,
        matchesList: s.matches ?? [],
      });
    }
    if (ev.payload?.view) setDisplayedView(ev.payload.view);
    if (typeof ev.payload?.tag === 'string') setDisplayedTheme(ev.payload.tag);
  });

  // Cross-component / cross-tab public-cache invalidation (a polling toggle,
  // PollingManager -> this overlay): the CustomEvent on the same document and
  // the `storage` event from a sibling tab. A separate-process OBS source gets
  // neither and self-heals via readCachedStatic's guard + the engine's own
  // socket/HTTP stream. Drops all live state and re-hydrates quietly.
  useEffect(() => {
    if (!engine || !tournamentId || !roundId) return;
    const onInvalidated = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      if (String(detail.tournamentId) === String(tournamentId) && String(detail.roundId) === String(roundId)) {
        engine.hardReset();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === publicCacheBustKey(tournamentId, roundId)) engine.hardReset();
    };
    window.addEventListener(PUBLIC_CACHE_INVALIDATION_EVENT, onInvalidated as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PUBLIC_CACHE_INVALIDATION_EVENT, onInvalidated as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, [engine, tournamentId, roundId]);

  // Until the engine has published, paint from the static shell.
  const tournament = state?.tournament ?? initialStaticCache?.tournamentData ?? null;
  const round = state?.round ?? initialStaticCache?.roundData ?? null;
  const matches = state?.matches ?? initialStaticCache?.matchesList ?? [];
  const match = state?.match ?? null;
  const rawMatchData = state?.matchData ?? null;
  const rawOverallData = state?.overallData ?? null;
  const rawMatchDatas = state?.matchDatas;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const matchData = useMemo(() => withDefaultCharacters(rawMatchData), [rawMatchData, charactersVersion]);
  const deadTeamList = state?.deadTeamList ?? [];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const overallData = useMemo(() => withDefaultCharacters(rawOverallData), [rawOverallData, charactersVersion]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const matchDatas = useMemo(() => (rawMatchDatas ?? []).map(withDefaultCharacters), [rawMatchDatas, charactersVersion]);
  const backpackInfo = null;

  // Placeholder until the first fetch settles — UNLESS the static shell is
  // cached and this view needs no live-tier data (Lower / CommingUpNext),
  // which renders fully from static state immediately.
  const firstFetchPending = !state || state.status.loading;
  const loading = firstFetchPending && (!initialStaticCache || viewNeedsLiveTier(displayedView));
  const error = state?.status.error ? 'Failed to load tournament data' : null;

  // DisplayHud DEFAULT BACKGROUND (stored + pushed with SWITCH FLAGS): the
  // theme's own full-screen background behind its post-match / awards /
  // pre-match / prize pool / report / schedule views, in the tournament's
  // colours. Off = transparent. A tournament's own uploaded background wins.
  const defaultBgOn = useDefaultBgOn();
  const themeBg = defaultBgOn ? themeDefaultBackground(displayedTheme, displayedView) : null;
  const tournamentBg = cleanBackground((tournament as { overlayBackground?: unknown } | null)?.overlayBackground);
  const tColors = tournament as { primaryColor?: string; secondaryColor?: string } | null;
  const renderBackdrop = () => (themeBg
    ? (tournamentBg
      ? <SceneBackground background={tournamentBg} style={{ width: 1920, height: 1080, right: 'auto', bottom: 'auto' }} />
      : <ThemeDefaultBackground url={themeBg.url} kind={themeBg.kind} primary={tColors?.primaryColor} secondary={tColors?.secondaryColor} />)
    : null);

  const renderView = () => {
    if (loading) return <div style={PLACEHOLDER_STYLE} />;

    if (error) {
      return <div style={{ ...PLACEHOLDER_STYLE, color: '#ff0000' }}>{error}</div>;
    }

    if (!tournament) {
      return <div style={PLACEHOLDER_STYLE}>No tournament data found</div>;
    }

    // Keyed by the pose list's version: the view mounts once more when the
    // list arrives, so player cards already on screen can show a pose.
    return (
      <React.Fragment key={photosVersion}>
        {renderThemeView(displayedView, displayedTheme, {
          tournament, round, match, matchData, matches, matchDatas, overallData, deadTeamList, backpackInfo,
          selectedScheduleMatchIds, rankingReplay, loading, error,
        })}
      </React.Fragment>
    );
  };

  // Fills its tab / OBS dock instead of the fixed 1920px overlay canvas.
  if (teamSlotsPanel) {
    return (
      <TeamSlotsObserver
        round={round}
        matchData={matchData}
        overallData={overallData}
        transparent={searchParams.get('transparent') === '1'}
      />
    );
  }

  // The result controller (Prev / Next / Pause) is only on the controller
  // link (&controls=1, DisplayHud Info → Scene → "Open controller"): the
  // plain Info link is the clean final picture, in OBS and in a browser.
  const showStrip = controlsLink;
  if (infoLink) {
    const zoom = stageZoom > 0 ? stageZoom : 1;
    // The tournament's background (Tournaments → edit → Overlay background);
    // the older Info scene one only until DisplayHud has moved it over.
    const bg = cleanBackground((tournament as { overlayBackground?: unknown } | null)?.overlayBackground) || overlayInfo.background;
    // Centred in a window that is not 16:9 (a browser tab); 0 in OBS.
    const left = controlsLink ? 0 : Math.max(0, (window.innerWidth - INFO_STAGE_W * zoom) / 2);
    const top = controlsLink ? 0 : Math.max(0, (window.innerHeight - INFO_STAGE_H * zoom) / 2);
    const crop = layoutCrop(shownLayout);
    const sy = layoutSy(shownLayout);
    return (
      <div style={{
        position: 'relative', width: '100%', height: controlsLink ? INFO_STAGE_H * zoom + 400 : '100vh',
        margin: 0, padding: 0, overflow: 'hidden',
      }}
      >
        <div style={{
          position: 'absolute', top, left, width: INFO_STAGE_W, height: INFO_STAGE_H, overflow: 'hidden',
          transform: `scale(${zoom})`, transformOrigin: '0 0', background: gameBlack ? '#000' : undefined,
        }}
        >
          {/* During a game: black, no background (a video would cost CPU/GPU in OBS for nothing). */}
          {!gameBlack && bg && <SceneBackground background={bg} />}
          {/* No background of its own: the theme's default one (DEFAULT BACKGROUND), when on. */}
          {!gameBlack && !bg && renderBackdrop()}
          {!gameBlack && (
            // The part left after the crop, at x/y; the overlay is shifted
            // inside it so the cut-off sides fall outside (overflow hidden).
            <div style={{
              position: 'absolute', left: shownLayout.x, top: shownLayout.y, overflow: 'hidden',
              width: (1920 - crop.l - crop.r) * shownLayout.s, height: (1080 - crop.t - crop.b) * sy,
            }}
            >
              <div style={{
                position: 'absolute', top: 0, left: 0, width: 1920, height: 1080,
                transform: `translate(${-crop.l * shownLayout.s}px, ${-crop.t * sy}px) scale(${shownLayout.s}, ${sy})`, transformOrigin: '0 0',
              }}
              >
                {renderView()}
              </div>
            </div>
          )}
        </div>
        <InfoControlStrip enabled={showStrip} top={INFO_STAGE_H * zoom} />
      </div>
    );
  }
  // The studio wall is exactly one 1920×1080 picture: no strip, no scroll bars.
  if (studioLink) {
    return (
      <div style={{ position: 'relative', width: 1920, height: 1080, margin: 0, padding: 0, overflow: 'hidden', background: gameBlack ? '#000' : undefined }}>
        {!gameBlack && renderView()}
      </div>
    );
  }
  return (
    <div style={{ width: '1920px', height: '1400px', top: 0, left: 0, margin: 0, padding: 0, overflow: 'hidden' }}>
      {gameBlack
        ? <div style={{ position: 'absolute', top: 0, left: 0, width: 1920, height: 1080, background: '#000' }} />
        : themeBg
          // The view above its background (a view root without position would
          // otherwise paint under the absolutely placed background).
          ? <>{renderBackdrop()}<div style={{ position: 'relative', zIndex: 1 }}>{renderView()}</div></>
          : renderView()}
      <InfoControlStrip enabled={showStrip} />
    </div>
  );
};

export default PublicThemeRenderer;

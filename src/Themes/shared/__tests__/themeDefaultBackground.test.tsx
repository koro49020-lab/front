import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { act, render, screen } from '@testing-library/react';
import ThemeDefaultBackground, { themeDefaultBackground, BACKDROP_VIEWS } from '../ThemeDefaultBackground';
import { applyLogoFlagSetting, useDefaultBgOn } from '../hooks/logoFlagSwitch';
import { VIEW_GROUPS } from '../../../dashboard/overlayViews';

// jsdom has no media playback: stub play/pause so `paused` tracks the calls.
let playSpy: jest.SpyInstance;
let pauseSpy: jest.SpyInstance;
beforeEach(() => {
  const state = new WeakMap<HTMLMediaElement, boolean>();
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return state.get(this) ?? true; } });
  playSpy = jest.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) { state.set(this, false); return Promise.resolve(); });
  pauseSpy = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { state.set(this, true); });
});
afterEach(() => { playSpy.mockRestore(); pauseSpy.mockRestore(); });

const setDocHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
};

test('the video plays only while seen: hidden tab or hidden OBS source pauses it, shown again plays', () => {
  const { container } = render(<ThemeDefaultBackground url="/x.mp4" kind="video" />);
  const video = container.querySelector('video')!;
  expect(video.paused).toBe(false); // visible on mount → playing
  act(() => setDocHidden(true));
  expect(video.paused).toBe(true);
  act(() => setDocHidden(false));
  expect(video.paused).toBe(false);
  act(() => { window.dispatchEvent(new CustomEvent('obsSourceVisibleChanged', { detail: { visible: false } })); });
  expect(video.paused).toBe(true);
  act(() => { window.dispatchEvent(new CustomEvent('obsSourceVisibleChanged', { detail: { visible: true } })); });
  expect(video.paused).toBe(false);
});

test('Theme10 has the wave video behind full-screen views only', () => {
  expect(themeDefaultBackground('Theme10', 'OverAllData')?.url).toBe('/backgrounds/theme10-default.mp4');
  expect(themeDefaultBackground('Theme10', 'HighlightSchedule')?.kind).toBe('video');
  expect(themeDefaultBackground('Theme10', 'LiveStats')).toBeNull(); // on-air: never
  expect(themeDefaultBackground('Theme13', 'PrizePool')?.url).toBe('/backgrounds/theme13-default.mp4');
  expect(themeDefaultBackground('Theme13', 'LiveStats')).toBeNull();
  expect(themeDefaultBackground('Theme2', 'OverAllData')).toBeNull(); // no default for this theme
});

test('every view of the seven DisplayHud groups is a backdrop view; on-air and manual are not', () => {
  const groups = ['overall', 'h2h', 'awards', 'broadcast', 'prize', 'report'];
  VIEW_GROUPS.filter((g) => groups.includes(g.id)).flatMap((g) => g.views).forEach((v) => expect(BACKDROP_VIEWS.has(v.key)).toBe(true));
  VIEW_GROUPS.filter((g) => g.id === 'match' || g.id === 'manual').flatMap((g) => g.views).forEach((v) => expect(BACKDROP_VIEWS.has(v.key)).toBe(false));
  expect(BACKDROP_VIEWS.has('Schedule') && BACKDROP_VIEWS.has('HighlightSchedule')).toBe(true);
});

test('tinted to the tournament colours: grey video + colour-blend gradient', () => {
  const { container } = render(<ThemeDefaultBackground url="/x.mp4" kind="video" primary="#12B5A6" secondary="#FFE227" />);
  const video = container.querySelector('video')!;
  expect(video.getAttribute('src')).toBe('/x.mp4');
  expect(video.muted).toBe(true);
  expect(video.loop).toBe(true);
  expect(video.style.filter).toContain('grayscale(1)');
  const tint = screen.getByTestId('theme-default-bg-tint');
  expect(tint.style.mixBlendMode).toBe('color');
  // jsdom drops gradients from style; the server markup keeps them
  expect(renderToStaticMarkup(<ThemeDefaultBackground url="/x.mp4" kind="video" primary="#12B5A6" secondary="#FFE227" />)).toContain('linear-gradient(120deg, #12B5A6 0%, #FFE227 100%)');
});

test('no tournament colour → the video as it is', () => {
  const { container } = render(<ThemeDefaultBackground url="/x.mp4" kind="video" />);
  expect(container.querySelector('video')!.style.filter).toBe('');
  expect(screen.queryByTestId('theme-default-bg-tint')).toBeNull();
});

test('DEFAULT BACKGROUND rides the SWITCH FLAGS push (default on; false switches it off)', () => {
  const Probe = () => <span data-testid="bg">{String(useDefaultBgOn())}</span>;
  render(<Probe />);
  expect(screen.getByTestId('bg').textContent).toBe('true');
  act(() => applyLogoFlagSetting({ on: true, mode: 'switch', defaultBg: false, stamp: Date.now() }));
  expect(screen.getByTestId('bg').textContent).toBe('false');
  act(() => applyLogoFlagSetting({ on: true, mode: 'switch', stamp: Date.now() + 1 })); // older server: no field = on
  expect(screen.getByTestId('bg').textContent).toBe('true');
});

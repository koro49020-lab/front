// useOverlayEngine({ holdWhileUnseen }): while OBS hides the page the engine's
// publishes do not re-render React; the latest one is rendered once on show.

import { act, renderHook } from '@testing-library/react';

type Listener = (s: any) => void;
const listeners: Listener[] = [];
jest.mock('../engine.ts', () => ({
  createOverlayEngine: () => ({
    subscribe: (fn: Listener) => { listeners.push(fn); return () => { listeners.splice(listeners.indexOf(fn), 1); }; },
    update: () => {},
    destroy: () => {},
    getState: () => null,
    on: () => () => {},
  }),
}));

// The gate only installs on overlay routes.
window.history.pushState({}, '', '/public/live/abc');
// eslint-disable-next-line import/first
import { installVisibilityGate, isUnseen } from '../../dashboard/visibilityGate.ts';
// eslint-disable-next-line import/first
import { useOverlayEngine } from '../react.ts';

installVisibilityGate();
const obs = (visible: boolean) => act(() => { window.dispatchEvent(new CustomEvent('obsSourceVisibleChanged', { detail: { visible } })); });
const publish = (s: any) => act(() => { listeners.forEach((l) => l(s)); });
const opts = { tournamentId: 't', roundId: 'r' } as any;

test('an off-screen view holds renders while OBS hides it, then shows the latest state once', () => {
  let renders = 0;
  const hook = renderHook(() => { renders++; return useOverlayEngine(opts, () => ({}) as any, {}, { holdWhileUnseen: true }); });
  publish({ n: 1 });
  expect(hook.result.current.state).toEqual({ n: 1 });

  obs(false);
  expect(isUnseen()).toBe(true);
  const before = renders;
  publish({ n: 2 });
  publish({ n: 3 });
  expect(renders).toBe(before);
  expect(hook.result.current.state).toEqual({ n: 1 });

  obs(true);
  expect(hook.result.current.state).toEqual({ n: 3 });
  expect(renders).toBe(before + 1);
  hook.unmount();
});

test('an on-air view (no hold) keeps rendering while hidden', () => {
  const hook = renderHook(() => useOverlayEngine(opts, () => ({}) as any, {}, {}));
  obs(false);
  publish({ n: 7 });
  expect(hook.result.current.state).toEqual({ n: 7 });
  obs(true);
  hook.unmount();
});

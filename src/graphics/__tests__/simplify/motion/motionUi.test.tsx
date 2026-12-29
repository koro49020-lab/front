// MARK (Designer Simplify W1): the Motion tab, the Test bar and their render budget.
// Each mounts the real component inside a DesignerProvider with a real store, jest.fn
// actions and a real MotionStore; the old shell is not involved.
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createEmptyLayout } from '../../../schema/layoutSchema.js';
import type { LayoutDocument, LayoutElement } from '../../../schema/layoutTypes.ts';
import { DesignerProvider, createDesignerStore, type DesignerActions, type DesignerSnapshot } from '../../../editor/shell/DesignerContext.tsx';
import { createMotionStore } from '../../../editor/motion/motionStore.ts';
import type { SimulationControls } from '../../../editor/simulation.ts';
import { editorReducer, initEditor } from '../../../editor/store.ts';

function docWith(elements: LayoutElement[]): LayoutDocument {
  const doc = createEmptyLayout() as LayoutDocument;
  doc.elements = elements;
  return doc;
}

function snap(over: Partial<DesignerSnapshot> = {}): DesignerSnapshot {
  return {
    doc: docWith([]), selection: [], scope: {} as any, engine: null, engineState: null, lastEvents: {}, feed: {} as any, sim: null, mode: 'sim',
    readOnly: false, assets: {} as any, assetBase: undefined, fontLibrary: {} as any, uiMode: 'pro', defaults: null, liveReady: false,
    connected: false, phase: undefined, staleForMs: undefined, previewMatchId: null, distort: false, documentExtra: null,
    newShell: true, activeStep: 'motion', contextTab: 'motion', ...over,
  } as DesignerSnapshot;
}

function mockSim(): SimulationControls & { calls: string[] } {
  const calls: string[] = [];
  const names = ['kill', 'eliminate', 'recall', 'knock', 'revive', 'heal', 'milestone', 'setFiring', 'pulseFiring', 'setOutsideZone', 'setHealth', 'setAliveTeams', 'rankShuffle', 'matchStart', 'matchEnd', 'reset', 'setTeamCount'];
  const o: any = { calls, teamCount: () => 4 };
  for (const n of names) o[n] = (...a: any[]) => { calls.push(a.length ? `${n}(${a.join(',')})` : n); };
  return o;
}

function setup(initial: Partial<DesignerSnapshot> = {}) {
  const store = createDesignerStore(snap(initial));
  const motion = createMotionStore();
  let editor = initEditor(store.get().doc) as any;
  const actions = {
    dispatch: jest.fn(),
    exec: jest.fn((cmd: any) => {
      if (!cmd) return;
      editor = editorReducer(editor, { type: 'exec', cmd });
      store.set({ ...store.get(), doc: editor.doc });
    }),
    select: jest.fn((ids: string[]) => store.set({ ...store.get(), selection: ids })),
    getSnapshot: () => store.get(),
    getDoc: () => store.get().doc,
    getScope: jest.fn(() => store.get().scope),
    setMode: jest.fn((m: any) => store.set({ ...store.get(), mode: m })),
    setDefaults: jest.fn(), setPreviewMatchId: jest.fn(), openTab: jest.fn(), openMotion: jest.fn(), openKeyframes: jest.fn(), openCssImport: jest.fn(),
    adjustImage: jest.fn(() => false), setDistort: jest.fn(), renameLayout: jest.fn(), setBanner: jest.fn(),
    getMotionStore: () => motion as any, isNewShell: () => true,
  } as unknown as DesignerActions;
  const wrap = (children: React.ReactNode) => <DesignerProvider store={store} actions={actions}>{children}</DesignerProvider>;
  return { store, motion, actions, wrap };
}

// eslint-disable-next-line import/first
import { MotionTab, TimelineDock } from '../../../editor/motion/MotionTab.tsx';
// eslint-disable-next-line import/first
import { TestDock } from '../../../editor/shell/TestDock.tsx';
// eslint-disable-next-line import/first
import { SIMPLE_TRIGGERS, ruleToClip, DEFAULT_OPTIONS } from '../../../editor/animationLibrary.ts';
// eslint-disable-next-line import/first
import { __resetUiModeForTests, setUiMode } from '../../../editor/shell/uiMode.ts';
// eslint-disable-next-line import/first
import { Profiler } from 'react';

const rect = (over: any = {}): LayoutElement => ({ id: 'r1', type: 'rect', name: 'Bar', x: 0, y: 0, w: 200, h: 50, style: { fill: '#ff0000' }, ...over });
const teamList = (child: LayoutElement): LayoutElement => ({ id: 'list', type: 'repeater', x: 0, y: 0, w: 400, h: 400, repeater: { source: 'live.teams', limit: 16, gap: 4, direction: 'column' }, children: [child] } as any);

beforeEach(() => { localStorage.clear(); __resetUiModeForTests(); });

describe('Motion tab', () => {
  test('Simple: plain-word triggers, the short effect list, no Keyframes; Pro shows everything', () => {
    setUiMode('simple');
    const el = rect({ timeline: { clips: [ruleToClip(rect(), { trigger: 'appear', effect: 'fadeIn', options: DEFAULT_OPTIONS }, 'c1')] } });
    const { wrap } = setup({ doc: docWith([el]), selection: ['r1'] });
    const view = render(wrap(<MotionTab />));
    const when = screen.getByLabelText('When') as HTMLSelectElement;
    const labels = Array.from(when.options).map((o) => o.textContent);
    expect(labels).toContain('Appears');
    expect(labels).not.toContain('it appears');
    expect(Array.from(when.options).every((o) => o.value in SIMPLE_TRIGGERS)).toBe(true);
    const doOpts = Array.from((screen.getByLabelText('Do') as HTMLSelectElement).options).map((o) => o.value);
    expect(doOpts.length).toBeLessThanOrEqual(12); // 5 appear + 5 attention, of 73 in Pro
    expect(doOpts).toContain('fadeIn');
    expect(screen.queryByText('Keyframes')).toBeNull();
    act(() => setUiMode('pro'));
    expect(screen.getByText('Keyframes')).toBeTruthy();
    expect((screen.getByLabelText('When') as HTMLSelectElement).options.length).toBeGreaterThan(20);
    view.unmount();
  });

  test('a saved rule outside the Simple list is still shown and editable in Simple', () => {
    setUiMode('simple');
    const el = rect({ timeline: { clips: [ruleToClip(rect(), { trigger: 'anyDamage', effect: 'popInOut', options: DEFAULT_OPTIONS }, 'c1')] } });
    const { wrap, actions } = setup({ doc: docWith([el]), selection: ['r1'] });
    render(wrap(<MotionTab />));
    const when = screen.getByLabelText('When') as HTMLSelectElement;
    expect(when.value).toBe('anyDamage');
    fireEvent.change(when, { target: { value: 'anyKill' } });
    expect(actions.exec).toHaveBeenCalled();
  });

  test('+ Add opens the quick picker; a team-row layer gets "This team" triggers; picking one adds the rule and previews it', () => {
    setUiMode('simple');
    const child = rect({ id: 'row' });
    const { wrap, store, motion } = setup({ doc: docWith([teamList(child)]), selection: ['row'], scope: { item: { teamId: 'team1', teamName: 'A', players: [] } } as any });
    const seen: any[] = [];
    motion.previewStore.subscribe(() => seen.push(motion.previewStore.get()));
    jest.useFakeTimers();
    render(wrap(<MotionTab />));
    fireEvent.click(screen.getByTestId('add-animation'));
    const quick = screen.getByTestId('quick-add');
    expect(within(quick).getByText('This team')).toBeTruthy();
    fireEvent.click(quick.querySelector('[data-quick-trigger="teamJustEliminated"]')!);
    const clips = (store.get().doc.elements[0] as any).children[0].timeline.clips;
    expect(clips).toHaveLength(1);
    expect(clips[0].preset).toMatch(/^themeSweep_.*_tteamJustEliminated$/);
    act(() => { jest.advanceTimersByTime(50); });
    expect(seen.some((p) => p && p.elementId === 'row')).toBe(true);
    jest.useRealTimers();
  });

  test('the gallery opens on Suggested in Simple, switches to All, and ▶ applies + previews on the layer', () => {
    setUiMode('simple');
    const el = rect({ timeline: { clips: [ruleToClip(rect(), { trigger: 'anyKill', effect: 'pop', options: DEFAULT_OPTIONS }, 'c1')] } });
    const { wrap, store, motion } = setup({ doc: docWith([el]), selection: ['r1'] });
    const seen: any[] = [];
    motion.previewStore.subscribe(() => seen.push(motion.previewStore.get()));
    jest.useFakeTimers();
    render(wrap(<MotionTab />));
    fireEvent.click(screen.getAllByText('Browse…').slice(-1)[0]);
    const gallery = screen.getByTestId('effect-gallery');
    const few = gallery.querySelectorAll('[data-effect]').length;
    fireEvent.click(within(gallery).getByText(/^All \d+$/));
    expect(gallery.querySelectorAll('[data-effect]').length).toBeGreaterThan(few);
    fireEvent.click(gallery.querySelector('[data-preview-effect="shake"]')!);
    expect(screen.getByTestId('effect-gallery')).toBeTruthy(); // stays open
    expect((store.get().doc.elements[0] as any).timeline.clips[0].preset).toMatch(/^shake_/);
    act(() => { jest.advanceTimersByTime(50); });
    expect(seen.some((p) => p && p.elementId === 'r1' && p.clipId === 'c1')).toBe(true);
    jest.useRealTimers();
  });

  test('render budget: engine ticks do not re-render the Motion tab or the timeline', () => {
    const el = rect({ timeline: { clips: [ruleToClip(rect(), { trigger: 'appear', effect: 'fadeIn', options: DEFAULT_OPTIONS }, 'c1')] } });
    const { wrap, store } = setup({ doc: docWith([el]), selection: ['r1'], scope: { item: undefined } as any });
    const commits: Record<string, number> = { tab: 0, tl: 0 };
    render(wrap(<>
      <Profiler id="tab" onRender={() => { commits.tab++; }}><MotionTab /></Profiler>
      <Profiler id="tl" onRender={() => { commits.tl++; }}><TimelineDock /></Profiler>
    </>));
    const base = { ...commits };
    jest.useFakeTimers();
    for (let i = 0; i < 20; i++) act(() => store.set({ ...store.get(), engineState: { tick: i } as any, lastEvents: {}, scope: { item: undefined, tick: i } as any }));
    expect(commits.tab - base.tab).toBe(0);
    act(() => { jest.advanceTimersByTime(1100); });
    // the timeline's data pickers refresh at most once a second
    expect(commits.tl - base.tl).toBeLessThanOrEqual(2);
    jest.useRealTimers();
  });
});

describe('Test bar (TestDock)', () => {
  test('Sample | Live, teams, situation, quick fire and every More item call the sample match', () => {
    const sim = mockSim();
    const { wrap, actions } = setup({ sim, mode: 'sim' });
    render(wrap(<TestDock />));
    fireEvent.change(screen.getByLabelText('Teams shown'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('Sample situation'), { target: { value: 'start' } });
    for (const id of ['kill', 'knock', 'eliminate', 'recall']) fireEvent.click(document.querySelector(`[data-sim="${id}"]`)!);
    fireEvent.click(screen.getByTestId('test-more-button'));
    const more = screen.getByTestId('test-more');
    for (const id of ['heal', 'pulseFiring', 'teamsLeft4', 'ms-killSteal', 'zoneOut', 'shuffle']) fireEvent.click(more.querySelector(`[data-sim="${id}"]`)!);
    expect(sim.calls).toEqual(expect.arrayContaining(['setTeamCount(8)', 'reset', 'kill', 'knock', 'eliminate', 'recall', 'heal', 'pulseFiring(3000)', 'setAliveTeams(4)', 'milestone(killSteal)', 'setOutsideZone(true)', 'rankShuffle']));
    expect(JSON.parse(localStorage.getItem('ss.designer.sim')!).teams).toBe(8);
    fireEvent.click(within(screen.getByTestId('test-dock-mode')).getByText('Live'));
    expect(actions.setMode).toHaveBeenCalledWith('live');
  });

  test('Live shows the live source slot instead of the sample controls', () => {
    const { wrap } = setup({ mode: 'live', sim: null });
    render(wrap(<TestDock liveSource={<span data-testid="picker">picker</span>} />));
    expect(screen.getByTestId('picker')).toBeTruthy();
    expect(screen.queryByLabelText('Teams shown')).toBeNull();
  });

  test('On air is remembered; the log lists what played and a click selects that layer', () => {
    const sim = mockSim();
    const { wrap, motion, actions } = setup({ sim, mode: 'sim' });
    render(wrap(<TestDock />));
    const onAir = screen.getByLabelText('On air') as HTMLInputElement;
    fireEvent.click(onAir);
    expect(JSON.parse(localStorage.getItem('ss.designer.sim')!).onAir).toBe(onAir.checked ? 1 : 0);
    act(() => motion.log.push({ elementId: 'r1', elementName: 'Eliminated sweep', clipName: 'this team has just been eliminated → Theme sweep', row: '#1 Alpha' }));
    expect(screen.getByTestId('sim-log-button').textContent).toContain('Eliminated sweep · #1 Alpha');
    fireEvent.click(screen.getByTestId('sim-log-button'));
    fireEvent.click(screen.getByTestId('sim-log').querySelector('[data-log-element="r1"]')!);
    expect(actions.select).toHaveBeenCalledWith(['r1']);
  });

  test('⚡ chips fire the selected layer\'s own rules', () => {
    const sim = mockSim();
    const el = rect({ timeline: { clips: [ruleToClip(rect(), { trigger: 'anyElimination', effect: 'popInOut', options: DEFAULT_OPTIONS }, 'c1')] } });
    const { wrap } = setup({ sim, mode: 'sim', doc: docWith([el]), selection: ['r1'] });
    render(wrap(<TestDock />));
    fireEvent.click(screen.getByTestId('test-layer-chips').querySelector('[data-test-trigger="anyElimination"]')!);
    expect(sim.calls).toContain('eliminate');
  });

  test('⚙ toggles act on the MotionStore', () => {
    const { wrap, motion } = setup({ sim: mockSim(), mode: 'sim' });
    render(wrap(<TestDock />));
    fireEvent.click(screen.getByTestId('test-settings-button'));
    fireEvent.click(within(screen.getByTestId('test-settings')).getByLabelText('Autoplay animations'));
    expect(motion.playTimelines.get()).toBe(false);
  });

  test('render budget: engine ticks re-render the Test bar only when the phase text changes', () => {
    const { wrap, store } = setup({ sim: mockSim(), mode: 'sim', phase: 'IN_GAME' });
    let commits = 0;
    render(wrap(<Profiler id="dock" onRender={() => { commits++; }}><TestDock /></Profiler>));
    const base = commits;
    for (let i = 0; i < 20; i++) act(() => store.set({ ...store.get(), engineState: { tick: i } as any, scope: { tick: i } as any }));
    expect(commits - base).toBe(0);
    act(() => store.set({ ...store.get(), phase: 'MATCH_END' }));
    expect(commits - base).toBe(1);
  });
});

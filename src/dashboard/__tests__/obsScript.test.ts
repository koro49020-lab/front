import { overlayKeyOf, buildScriptPlan, buildObsLuaScript, ObsScene } from '../obsScript';

const live = (q: string) => `https://site.example/public/live/KEY123?${q}`;

test('overlay key ignores theme, round and host, keeps view / panel / layout', () => {
  expect(overlayKeyOf(live('theme=Theme2&view=Lower&followSelected=true')))
    .toBe(overlayKeyOf('http://localhost:3001/public/tournament/a/round/b/match/c?theme=Theme9&view=Lower'));
  expect(overlayKeyOf(live('theme=Theme1&view=LiveStats&panel=teamSlots'))).toBe('LiveStats|teamSlots|');
  expect(overlayKeyOf('https://site.example/o/abc?k=1')).toBe('||abc');
  expect(overlayKeyOf('https://twitch.tv/x?view=Lower')).toBe('');
  expect(overlayKeyOf('not a url')).toBe('');
});

test('one source per link, shared across scenes; missing links listed', () => {
  const scenes: ObsScene[] = [
    { name: 'Game 1', items: [
      { groupId: 'match', viewKey: 'Lower', theme: 'Theme2', label: 'Lower Third' },
      { groupId: 'match', viewKey: 'Dom', theme: 'Theme2', label: 'Dominator' },
    ] },
    { name: 'Game 2', items: [
      { groupId: 'match', viewKey: 'Lower', theme: 'Theme2', label: 'Lower Third' },
      { groupId: 'match', viewKey: 'Lower', theme: 'Theme9', label: 'Lower Third' },
    ] },
  ];
  const { scenes: plan, missing } = buildScriptPlan(scenes, (it) =>
    it.viewKey === 'Dom' ? null : live(`theme=${it.theme}&view=${it.viewKey}`));
  expect(missing).toEqual(['Game 1: Dominator']);
  expect(plan[0].sources.map((s) => s.name)).toEqual(['SS Lower Third (Theme2)']);
  expect(plan[1].sources.map((s) => s.name)).toEqual(['SS Lower Third (Theme2)', 'SS Lower Third (Theme9)']);
});

test('the script embeds the plan with Lua-safe strings', () => {
  const lua = buildObsLuaScript([{ name: 'Game "1"', sources: [{ name: 'SS A', url: 'https://x/public/live/k?view=A&t=1', key: 'A||' }] }], { title: 'Cup\nFinal' });
  expect(lua).toContain('scene = "Game \\"1\\""');
  expect(lua).toContain('url = "https://x/public/live/k?view=A&t=1"');
  expect(lua).toContain('function script_properties()');
  expect(lua.split('\n')[0]).toBe('-- ScoreSync OBS scenes: Cup Final');
});

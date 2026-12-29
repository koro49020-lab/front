import { loopPlan, loopWeight, LOOP_FADE, MAX_VIDEO_SECONDS } from '../videoCompress';

describe('seamless loop plan', () => {
  test('a long clip: 5 s out of the first 5 + fade s', () => {
    expect(loopPlan(30)).toEqual({ duration: MAX_VIDEO_SECONDS, fade: LOOP_FADE });
  });
  test('a short clip loses only the fade, a tiny one is not faded', () => {
    expect(loopPlan(3)).toEqual({ duration: 2.25, fade: 0.75 });
    expect(loopPlan(0.5)).toEqual({ duration: 0.5, fade: 0 });
  });
  test('the fade runs 0 → 1 over the last F s, so the end meets the start', () => {
    const D = 5; const F = 0.8;
    expect(loopWeight(4.9, D, F)).toBe(0);   // source 4.9 s = output 4.1 s: before the fade
    expect(loopWeight(5, D, F)).toBe(0);
    expect(loopWeight(5.4, D, F)).toBeCloseTo(0.5);
    expect(loopWeight(5.8, D, F)).toBeCloseTo(1);  // the last frame = the loop's first frame
    expect(loopWeight(5.4, D, 0)).toBe(0);
  });
});

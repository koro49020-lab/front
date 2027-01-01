import { clampView, coverScale, initialView, sourceRect, zoomAt } from '../SquareCropModal';

const F = 420;

describe('square crop math', () => {
  it('centres a landscape picture at zoom 1 and crops its middle square', () => {
    const v = initialView(2000, 1000, F);
    expect(v.zoom).toBe(1);
    expect(v.y).toBeCloseTo(0);
    const r = sourceRect(v, 2000, 1000, F);
    expect(r.size).toBeCloseTo(1000);
    expect(r.sx).toBeCloseTo(500);
    expect(r.sy).toBeCloseTo(0);
  });

  it('never leaves an empty edge', () => {
    const v = clampView({ x: 100, y: -5000, zoom: 0.5 }, 1000, 1500, F);
    expect(v.zoom).toBe(1);
    expect(v.x).toBe(0);
    const s = coverScale(1000, 1500, F);
    expect(v.y).toBeCloseTo(F - 1500 * s);
    const r = sourceRect(v, 1000, 1500, F);
    expect(r.sy + r.size).toBeCloseTo(1500);
  });

  it('zooms around the frame centre', () => {
    const v0 = initialView(1080, 1080, F);
    const v = zoomAt(v0, 2, F / 2, F / 2, 1080, 1080, F);
    const r = sourceRect(v, 1080, 1080, F);
    expect(r.size).toBeCloseTo(540);
    expect(r.sx).toBeCloseTo(270);
    expect(r.sy).toBeCloseTo(270);
  });
});

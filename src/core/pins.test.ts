import { describe, expect, it } from 'vitest';
import { PIN_STEP, pinPulse, pinSites, pinTip } from './pins';

describe('Touch', () => {
  it('spaces the glass pins evenly and centres the field on the pearl', () => {
    const sites = pinSites();
    expect(sites).toHaveLength(265);
    expect(sites).toContainEqual({ x: 0, y: 0 });
    for (const axis of ['x', 'y'] as const) {
      expect(sites.reduce((sum, p) => sum + p[axis], 0)).toBeCloseTo(0);
    }
    for (const p of sites) {
      let nearest = Infinity;
      for (const q of sites) {
        if (p !== q) nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.y - q.y));
      }
      expect(nearest).toBeCloseTo(PIN_STEP);
    }
  });

  it('raises successive pins as the wave travels, then settles', () => {
    expect(pinPulse(0, -.01)).toBe(0);
    expect(pinPulse(0, 0)).toBeGreaterThan(.3);
    const distance = .525;
    expect(pinPulse(distance, 0)).toBeCloseTo(0);
    expect(pinPulse(distance, .5)).toBeGreaterThan(.19);
    expect(pinPulse(distance, .65)).toBeLessThan(0);
    expect(pinPulse(distance, 4)).toBe(0);
  });

  it('repeats a frozen pose exactly while allowing the standing wave to travel', () => {
    const heights = (t: number) => pinSites().map(p => pinTip(p.x, p.y, t));
    const still = heights(1.85);
    expect(heights(3).some((z, i) => Math.abs(z - still[i]!) > .2)).toBe(true);
    expect(heights(1.85)).toEqual(still);
  });
});

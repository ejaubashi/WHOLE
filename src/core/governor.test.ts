import { describe, expect, it } from 'vitest';
import { DEFAULT_GOVERNOR, Governor, type GovernorConfig, type GovernorSample } from './governor';

const config = (over: Partial<GovernorConfig> = {}): GovernorConfig => ({
  ...DEFAULT_GOVERNOR,
  levels: [0.4, 0.5, 0.6, 0.8, 1],
  startLevel: 2,
  settleFrames: 2,
  upAfterMs: 500,
  probationMs: 400,
  ...over,
});

const GOOD = 16.7;
const DROP = 33.4;
const BUDGET = 1000 / 60;

const run = (g: Governor, frames: number, sample: GovernorSample): number => {
  let level = g.level;
  for (let i = 0; i < frames; i += 1) level = g.sample(sample);
  return level;
};

const drive = (g: Governor, frames: number, device: (level: number) => { gpuMs?: number; dropped: boolean }): number => {
  let drops = 0;
  for (let i = 0; i < frames; i += 1) {
    const state = device(g.level);
    if (state.dropped) drops += 1;
    g.sample({ dtMs: state.dropped ? DROP : GOOD, gpuMs: state.gpuMs });
  }
  return drops;
};

describe('Governor', () => {
  it('validates levels and clamps the start level', () => {
    expect(() => new Governor(config({ levels: [] }))).toThrow(RangeError);
    expect(() => new Governor(config({ levels: [0.5, 0.5] }))).toThrow(RangeError);
    expect(new Governor(config({ startLevel: 99 })).level).toBe(4);
    expect(new Governor(config({ startLevel: -3 })).scale).toBe(0.4);
  });

  it('steps down after sustained dropped frames', () => {
    const g = new Governor(config());
    expect(run(g, 3, { dtMs: DROP })).toBe(2);
    expect(run(g, 1, { dtMs: DROP })).toBe(1);
  });

  it('forgives isolated hitches', () => {
    const g = new Governor(config({ upAfterMs: 1e9 }));
    for (let i = 0; i < 20; i += 1) {
      run(g, 1, { dtMs: 40 });
      run(g, 40, { dtMs: GOOD });
    }
    expect(g.level).toBe(2);
  });

  it('never goes below the lowest level', () => {
    const g = new Governor(config({ startLevel: 0 }));
    expect(run(g, 200, { dtMs: DROP })).toBe(0);
  });

  it('steps up after a stable period, one level at a time', () => {
    const g = new Governor(config());
    expect(run(g, 29, { dtMs: GOOD })).toBe(2);
    expect(run(g, 2, { dtMs: GOOD })).toBe(3);
    expect(run(g, 40, { dtMs: GOOD })).toBe(4);
    expect(run(g, 200, { dtMs: GOOD })).toBe(4);
  });

  it('without GPU timing, finds the highest level that holds and probes less and less often', () => {
    const g = new Governor(config());
    const device = (level: number) => ({ dropped: level >= 3 });
    const early = drive(g, 3000, device);
    const late = drive(g, 3000, device);
    expect(g.level).toBe(2);
    expect(early).toBeGreaterThan(0);
    expect(late).toBeLessThan(early);
    expect(late).toBeLessThanOrEqual(8);
  });

  it('with GPU timing, steps down before frames drop', () => {
    const g = new Governor(config({ upAfterMs: 1e9 }));
    let frame = 0;
    const base = [5, 7, 9];
    const drops = drive(g, 400, (level) => {
      frame += 1;
      const gpuMs = (base[level] ?? 9) + Math.min(frame * 0.05, 7.5);
      return { gpuMs, dropped: gpuMs > BUDGET };
    });
    expect(drops).toBe(0);
    expect(g.level).toBeLessThan(2);
  });

  it('with GPU timing, never probes into a level it predicts will not fit', () => {
    const g = new Governor(config());
    const load = [4, 6, 9, 16, 25];
    const drops = drive(g, 3000, (level) => ({ gpuMs: load[level] ?? 0, dropped: (load[level] ?? 0) > BUDGET }));
    expect(drops).toBe(0);
    expect(g.level).toBe(2);
  });

  it('with GPU timing, climbs while there is headroom', () => {
    const g = new Governor(config());
    const load = [1, 1.6, 2.3, 4, 6.3];
    drive(g, 400, (level) => ({ gpuMs: load[level] ?? 0, dropped: false }));
    expect(g.level).toBe(4);
  });

  it('can be paused across a resize or a warm-up', () => {
    const g = new Governor(config());
    g.pause(10);
    expect(run(g, 10, { dtMs: DROP })).toBe(2);
    expect(run(g, 4, { dtMs: DROP })).toBe(1);
  });

  it('ignores gaps from a hidden tab and bad samples', () => {
    const g = new Governor(config());
    expect(run(g, 10, { dtMs: 2000 })).toBe(2);
    expect(g.sample({ dtMs: Number.NaN })).toBe(2);
    expect(g.sample({ dtMs: 0 })).toBe(2);
  });

  it('reports GPU load as a share of the budget', () => {
    const g = new Governor(config());
    expect(g.gpuLoad).toBeNull();
    g.sample({ dtMs: GOOD, gpuMs: 8 });
    expect(g.gpuLoad).toBeCloseTo(8 / BUDGET);
  });
});

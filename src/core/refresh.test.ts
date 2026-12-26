import { describe, expect, it } from 'vitest';
import { TARGET_MS, framePlan, refreshIntervalMs } from './refresh';

describe('refreshIntervalMs', () => {
  it('falls back to 60 Hz without samples', () => {
    expect(refreshIntervalMs([])).toBeCloseTo(TARGET_MS);
    expect(refreshIntervalMs([Number.NaN, -1, 0])).toBeCloseTo(TARGET_MS);
  });

  it('ignores hitches while shaders compile', () => {
    expect(refreshIntervalMs([16.6, 16.7, 50, 16.7, 120, 16.8, 16.7, 33.4])).toBeCloseTo(16.7, 1);
  });

  it('sees a browser that caps frames at 30 per second', () => {
    expect(refreshIntervalMs([33.2, 33.4, 33.3, 66.7, 33.3, 33.4])).toBeCloseTo(33.3, 1);
  });

  it('clamps absurd values', () => {
    expect(refreshIntervalMs([0.5, 0.5, 0.5])).toBe(4);
    expect(refreshIntervalMs([900, 900])).toBe(100);
  });
});

describe('framePlan', () => {
  it('renders every frame at 60 Hz', () => {
    expect(framePlan(16.67)).toEqual({ stride: 1, budgetMs: TARGET_MS });
    expect(framePlan(16.9).budgetMs).toBe(TARGET_MS);
  });

  it('renders every second frame on 120 and 144 Hz screens', () => {
    expect(framePlan(8.33)).toEqual({ stride: 2, budgetMs: TARGET_MS });
    expect(framePlan(6.94).stride).toBe(2);
  });

  it('renders every frame at 90 Hz', () => {
    expect(framePlan(11.1)).toEqual({ stride: 1, budgetMs: TARGET_MS });
  });

  it('accepts a 30 fps cap as the budget instead of fighting it', () => {
    const plan = framePlan(33.3);
    expect(plan.stride).toBe(1);
    expect(plan.budgetMs).toBeCloseTo(33.3);
  });
});

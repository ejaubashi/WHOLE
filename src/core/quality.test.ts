import { describe, expect, it } from 'vitest';
import { MAX_PARTICLES, MIN_PARTICLES, pickTier, radiusCellsFor, restDensityFor, roundParticles } from './quality';

describe('roundParticles', () => {
  it('rounds up to a whole workgroup and clamps', () => {
    expect(roundParticles(100000)).toBe(100032);
    expect(roundParticles(1)).toBe(MIN_PARTICLES);
    expect(roundParticles(1e9)).toBe(MAX_PARTICLES);
    expect(roundParticles(Number.NaN)).toBe(MIN_PARTICLES);
  });
});

describe('density and radius', () => {
  it('are inverse of each other inside the clamp', () => {
    const rho = restDensityFor(102400, 20);
    expect(rho).toBeGreaterThan(2.9);
    expect(rho).toBeLessThan(3.2);
    expect(radiusCellsFor(102400, rho)).toBeCloseTo(20);
  });

  it('clamps density to a stable range', () => {
    expect(restDensityFor(4096, 20)).toBe(1.5);
    expect(restDensityFor(262144, 10)).toBe(8);
  });
});

describe('pickTier', () => {
  it('gives the desktop fluid 100k+ particles', () => {
    const t = pickTier({ backend: 'webgpu', mobile: false });
    expect(t.name).toBe('fluid-desktop');
    expect(t.particles).toBeGreaterThanOrEqual(100000);
    expect(t.particles % 64).toBe(0);
    expect(t.bodyRadiusCells).toBeCloseTo(20);
  });

  it('gives phones a lighter fluid that starts at a lower resolution', () => {
    const desktop = pickTier({ backend: 'webgpu', mobile: false });
    const phone = pickTier({ backend: 'webgpu', mobile: true });
    expect(phone.particles).toBeLessThan(desktop.particles);
    expect(phone.startLevel).toBeLessThan(desktop.startLevel);
  });

  it('has no particles on the fallback', () => {
    const t = pickTier({ backend: 'webgl', mobile: true });
    expect(t.name).toBe('body-mobile');
    expect(t.particles).toBe(0);
    expect(t.maxDpr).toBeLessThan(2);
  });

  it('honours an override and keeps the body inside the grid', () => {
    const t = pickTier({ backend: 'webgpu', mobile: false }, 250000);
    expect(t.particles).toBe(250048);
    expect(t.bodyRadiusCells).toBeLessThanOrEqual(64 * 0.36);
  });

  it('keeps resolution levels ascending and the start level valid', () => {
    for (const backend of ['webgpu', 'webgl'] as const) {
      for (const mobile of [true, false]) {
        const t = pickTier({ backend, mobile });
        expect([...t.levels].sort((a, b) => a - b)).toEqual([...t.levels]);
        expect(t.levels[t.startLevel]).toBeDefined();
      }
    }
  });
});

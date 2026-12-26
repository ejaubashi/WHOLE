import { describe, expect, it } from 'vitest';
import { cameraBasis, dot, fitDistance, length, rayDirection, worldToDomain, type Vec3 } from './camera';

const close = (a: Vec3, b: Vec3): void => {
  for (let i = 0; i < 3; i += 1) expect(a[i]).toBeCloseTo(b[i] ?? 0, 6);
};

describe('cameraBasis', () => {
  it('builds an orthogonal basis scaled by field of view and aspect', () => {
    const b = cameraBasis([0, 0, 4], [0, 0, 0], 90, 2);
    close(b.forward, [0, 0, -1]);
    close(b.right, [2, 0, 0]);
    close(b.up, [0, 1, 0]);
    expect(dot(b.right, b.up)).toBeCloseTo(0);
  });

  it('survives looking straight down', () => {
    const b = cameraBasis([0, 5, 0], [0, 0, 0], 60, 1);
    expect(length(b.right)).toBeGreaterThan(0.1);
    expect(dot(b.forward, b.right)).toBeCloseTo(0);
  });
});

describe('rayDirection', () => {
  it('points forward at the centre and is unit length everywhere', () => {
    const b = cameraBasis([0, 0, 4], [0, 0, 0], 40, 1.6);
    close(rayDirection(b, 0, 0), [0, 0, -1]);
    expect(length(rayDirection(b, 1, -1))).toBeCloseTo(1);
  });

  it('reaches the frustum edge at ndc 1', () => {
    const b = cameraBasis([0, 0, 4], [0, 0, 0], 90, 1);
    const d = rayDirection(b, 0, 1);
    expect(d[1] / -d[2]).toBeCloseTo(1);
  });
});

describe('fitDistance', () => {
  it('fits a sphere to the narrower field of view', () => {
    const wide = fitDistance(1, 60, 2);
    const tall = fitDistance(1, 60, 0.5);
    expect(wide).toBeCloseTo(2);
    expect(tall).toBeGreaterThan(wide);
    expect(fitDistance(1, 60, 2, 1.5)).toBeCloseTo(3);
  });
});

describe('worldToDomain', () => {
  it('maps the world box to the unit cube', () => {
    close(worldToDomain([-1, 0, 1], 1), [0, 0.5, 1]);
    close(worldToDomain([0.5, 0.5, 0.5], 2), [0.625, 0.625, 0.625]);
  });
});

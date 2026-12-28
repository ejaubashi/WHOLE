import { describe, expect, it } from 'vitest';
import { sweep, type Form } from './sculpture';

const forms: Form[] = ['fold', 'solar', 'wave', 'orbit', 'bloom', 'silk'];

describe('sculpted ribbons', () => {
  it.each(forms)('closes both seams of the %s mesh with consistent winding', form => {
    const rings = 120, sides = 12;
    const { indices, rest, flexed } = sweep(form, rings, sides);
    const count = rings * sides;
    expect(indices).toHaveLength(count * 6);
    expect(rest).toHaveLength(count * 3);
    expect(flexed).toHaveLength(rest.length);

    // Every directed edge has exactly one mate, running the other way.
    const edges = new Set<number>();
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j]!;
        const b = indices[i + (j + 1) % 3]!;
        edges.add(a * count + b);
      }
    }
    expect(edges.size).toBe(indices.length);
    const paired = [...edges].every(key => {
      const a = Math.floor(key / count), b = key % count;
      return a < count && a !== b && edges.has(b * count + a);
    });
    expect(paired).toBe(true);
    expect(rest.every(v => Math.abs(v) < 1)).toBe(true);
    expect(flexed.every(v => Math.abs(v) < 1)).toBe(true);
    expect(flexed.some((v, i) => Math.abs(v - rest[i]!) > 0.01)).toBe(true);
  });

  it('opens the two layers of Bloom without closing the central aperture', () => {
    const { rest, flexed } = sweep('bloom', 180, 24);
    const innerRadius = (points: Float32Array) => {
      let r = Infinity;
      for (let i = 0; i < points.length; i += 3) r = Math.min(r, Math.hypot(points[i]!, points[i + 1]!));
      return r;
    };
    expect(innerRadius(rest)).toBeGreaterThan(0.1);
    expect(innerRadius(flexed)).toBeGreaterThan(innerRadius(rest) + 0.08);
  });
});

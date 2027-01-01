import { describe, expect, it } from 'vitest';
import { MARK } from './mark';
import { sweep, type Form } from './sculpture';

const forms: Form[] = ['fold', 'orbit', 'bloom', 'mantle', 'silk'];

// A closed mesh can still face inward, particularly on a mirrored wing.
// Sum the signed volumes of the tetrahedra between each face and the origin.
// combine() emits contiguous components and shares vertices within each one.
function checkOutward(indices: Uint16Array, p: Float32Array) {
  let end = -1, volume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 3, b = indices[i + 1]! * 3, c = indices[i + 2]! * 3;
    if (i && Math.min(a, b, c) > end) {
      expect(volume).toBeGreaterThan(0);
      volume = 0;
    }
    end = Math.max(end, a, b, c);
    volume += p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!)
      + p[a + 1]! * (p[b + 2]! * p[c]! - p[b]! * p[c + 2]!)
      + p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
  }
  expect(volume).toBeGreaterThan(0);
}

describe('gallery forms', () => {
  it.each(forms)('closes every component of the %s mesh with consistent winding', form => {
    const { indices, rest, flexed, held, open } = sweep(form);
    const count = rest.length / 3;
    expect(count).toBeLessThan(65536);
    expect(new Set(indices).size).toBe(count);
    // Each capped component has Euler characteristic two. The closed
    // loops contribute zero, including the rings in Orbit.
    const capped = { fold: 0, orbit: 60, bloom: 26, mantle: 83, silk: 44 };
    expect(count - indices.length / 6).toBe(2 * capped[form]);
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
    checkOutward(indices, rest);
    checkOutward(indices, flexed);
    if (held) checkOutward(indices, held);
    if (open) checkOutward(indices, open);
    expect(rest.every(v => Math.abs(v) < 1)).toBe(true);
    expect(flexed.every(v => Math.abs(v) < 1)).toBe(true);
    expect(flexed.some((v, i) => Math.abs(v - rest[i]!) > 0.01)).toBe(true);
  });

  it('aligns the seven principal ribbons with the WHOLE mark when held', () => {
    const { rest, held } = sweep('fold');
    if (!held) throw new Error('Missing held pose');
    expect(held).toHaveLength(rest.length);
    expect(held.every(v => Math.abs(v) < 1)).toBe(true);
    const stride = held.length / (MARK.angles.length * 2 - 1);
    for (const [i, angle] of MARK.angles.entries()) {
      // Undo the SVG rotation and measure the extents of the bevelled ellipse.
      const a = angle * Math.PI / 180;
      let rx = 0, ry = 0;
      for (let j = 2 * i * stride; j < (2 * i + 1) * stride; j += 3) {
        const x = held[j]!, y = held[j + 1]!;
        rx = Math.max(rx, Math.abs(x * Math.cos(a) - y * Math.sin(a)));
        ry = Math.max(ry, Math.abs(x * Math.sin(a) + y * Math.cos(a)));
      }
      expect(rx).toBeCloseTo(MARK.rx * .042 + .029, 3);
      expect(ry).toBeCloseTo(MARK.ry * .042 + .029, 3);
    }
  });

  it('opens the two layers of Bloom without closing the central aperture', () => {
    const { rest, flexed } = sweep('bloom');
    const innerRadius = (points: Float32Array) => {
      let r = Infinity;
      for (let i = 0; i < points.length; i += 3) r = Math.min(r, Math.hypot(points[i]!, points[i + 1]!));
      return r;
    };
    expect(innerRadius(rest)).toBeGreaterThan(0.1);
    expect(innerRadius(flexed)).toBeGreaterThan(innerRadius(rest) + 0.08);
  });
});

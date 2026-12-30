import { describe, expect, it } from 'vitest';
import { sampleOpenings, type Point } from './aperture';
import { example, frameCount, makeCast, smoothGesture } from './cast';
import { card, cells, printArt } from './optical';

describe('The Ninth', () => {
  const profiles = sampleOpenings();
  const cast = makeCast(profiles, example);

  it('finds a bounded opening throughout the hold', () => {
    expect(profiles.radii).toHaveLength(49);
    expect(profiles.radii.every(r => r.length === 144 && r.every(d => d > 0 && d < 50000))).toBe(true);
  });

  it('seals the two ends of the cast and slices every frame in both directions', () => {
    const edges = new Set<number>();
    const length = cast.vertices.length;
    for (const [a, b, c] of cast.tri) {
      for (const [i, j] of [[a, b], [b, c], [c, a]] as const) {
        if (!edges.delete(j * length + i)) edges.add(i * length + j);
      }
    }
    expect(edges.size).toBe(0);
    let multiple = 0;
    for (let i = 0; i < frameCount; i++) {
      expect(cast.film(0, i)[0]).toBe(cast.frames[i]!.p);
      const loops = cast.film(1, i);
      expect(loops.length).toBeGreaterThan(0);
      if (loops.length > 1) multiple++;
      expect(loops.flat(2).every(Number.isFinite)).toBe(true);
    }
    expect(multiple).toBeGreaterThan(0);
  });

  it('preserves a one-second pause as a straight stretch of the cast', () => {
    const path = example.map((p, i): Point => i >= 36 && i < 60 ? [0.5, 0] : p);
    const held = makeCast(profiles, smoothGesture(path));
    const repeated = held.frames.filter(f => f.center[0] === 0.235 && f.center[1] === 0);
    expect(repeated).toHaveLength(18);
    expect(repeated[0]!.p).toEqual(repeated.at(-1)!.p);
  });

  it('keeps eight independent exposures registered to the mask', () => {
    const data = card(cast);
    expect(data.bits).toHaveLength(cells * cells * 8);
    expect(data.counts).toEqual([441, 692, 482, 545, 203, 616, 1249, 1399]);
    expect(printArt(data, true).match(/h44v96/g)).toHaveLength(cells * cells);
    expect(printArt(data, false).match(/h60v120/g)).toHaveLength(data.counts.reduce((a, b) => a + b, 0));
  });
});

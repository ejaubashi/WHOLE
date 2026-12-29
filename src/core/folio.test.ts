import { describe, expect, it } from 'vitest';
import { gesture, SAMPLES } from './between';
import {
  CAMERA_Z, LEAF_SIZE, closedLeaf, folio, framing, leafGrid, openLeaf, pageMotion, silhouette, turnPage, view,
} from './folio';

const first = { word: 'STILL', stroke: gesture(0, false) };
const reply = { word: 'HERE', stroke: gesture(0, true) };
const wave = Array.from({ length: SAMPLES }, (_, i) => i % 2 ? -1 : 1);
const marks = [first, { ...first, stroke: wave }, ...[-1, 1].map(n => ({ ...first, stroke: Array(SAMPLES).fill(n) }))];

describe('Between Us glass letter', () => {
  it('gives each sample one leaf and responds to both the line and the letter order', () => {
    const original = folio(first, reply);
    expect(original).toHaveLength(2 * SAMPLES);
    const changed = folio({ ...first, word: 'TILLS' }, { ...reply, stroke: wave });
    for (const [i, leaf] of original.entries()) {
      expect(leaf.f).toBe((i % SAMPLES) / (SAMPLES - 1));
      expect(leaf.side).toBe(i < SAMPLES ? -1 : 1);
      expect(closedLeaf(leaf, .65, .25)).not.toEqual(closedLeaf(changed[i]!, .65, .25));
    }
    expect(folio({ ...first, word: 'NEW' }, reply).slice(SAMPLES)).toEqual(original.slice(SAMPLES));
    expect(folio(first, { ...reply, stroke: wave }).slice(0, SAMPLES)).toEqual(original.slice(0, SAMPLES));
  });

  it('supports an unanswered invitation and empty inputs during editing', () => {
    const blank = { ...reply, word: '' };
    expect(folio(first, blank)).toEqual(folio(first, first));
    expect(folio(blank, reply)).toEqual(folio(reply, reply));
    expect(silhouette(folio(blank, blank)).flat().every(Number.isFinite)).toBe(true);
  });

  it('sweeps the leaves in sequence and returns to the same endpoints', () => {
    for (const { f } of folio(first, reply)) {
      expect(turnPage(0, f)).toBe(0);
      expect(turnPage(1, f)).toBe(1);
      expect(turnPage(.5, f)).toBeCloseTo(1 - turnPage(.5, 1 - f));
    }
    expect(turnPage(.5, 0)).toBeGreaterThan(turnPage(.5, 1));
  });

  it('uses the same roots for particle sampling and the mesh in both poses', () => {
    const grid = leafGrid();
    for (const mark of [first, reply]) {
      const leaves = folio(mark, reply);
      grid.update(leaves);
      for (const [i, leaf] of leaves.entries()) {
        const k = i * LEAF_SIZE * 3;
        expect(grid.closed.slice(k, k + 3)).toEqual(new Float32Array(closedLeaf(leaf, 0, -1)));
        expect(grid.open.slice(k, k + 3)).toEqual(new Float32Array(openLeaf(leaf, 0, -1)));
      }
    }
  });

  it('retraces the spiral exactly when the pull reverses', () => {
    const motion = pageMotion();
    motion.seek(.63);
    const middle = motion.arc.slice();
    motion.seek(1);
    expect(Array.from(motion.arc.slice(-4), Math.abs)).toEqual([0, 0, 1, 0]);
    motion.seek(.63);
    expect(motion.arc).toEqual(middle);
    motion.seek(0);
    expect(Array.from(motion.arc.slice(0, 4), Math.abs)).toEqual([1, 0, 0, 0]);
  });

  it('keeps the open sheets above and below the writing, including extreme gestures', () => {
    let edge = 0, gap = 1;
    for (const mark of marks) {
      for (const leaf of folio(mark, mark)) {
        for (let i = 0; i <= 16; i++) {
          for (const v of [-1, 0, 1]) {
            const [x, y, z] = openLeaf(leaf, i / 16, v);
            const scale = CAMERA_Z / (CAMERA_Z - z);
            gap = Math.min(gap, -leaf.side * y * scale);
            edge = Math.max(edge, Math.abs(x * scale), Math.abs(y * scale));
          }
        }
      }
    }
    expect(gap).toBeGreaterThan(.17);
    expect(edge).toBeLessThan(.47);
  });

  it('frames the closed sheets at steep tilts and extreme strokes', () => {
    for (const mark of marks) {
      const edges = silhouette(folio(mark, reply));
      for (const degrees of [19, 27, 45, 54, 71]) {
        for (const tilt of [-.86, 0, .86]) {
          const { rotation: m } = view(degrees, tilt);
          let extent = 0;
          for (const [x, y, z] of edges) {
            const axis = (i: number) => x * m[i]! + y * m[i + 3]! + z * m[i + 6]!;
            const p = CAMERA_Z / (CAMERA_Z - axis(2));
            extent = Math.max(extent, Math.abs(axis(0) * p), Math.abs(axis(1) * p));
          }
          expect(framing(edges, m) * extent).toBeLessThan(.43);
        }
      }
    }
  });

  it('gathers both words onto the sheets before the solid appears', () => {
    for (const end of [0, 90]) expect(view(end, 0)).toMatchObject({ shape: 0, solid: 0 });
    expect(view(45, 0)).toMatchObject({ shape: 1, solid: 1 });
    for (let angle = 0; angle <= 90; angle++) {
      const { solid, shape } = view(angle, 0);
      if (solid > 0) expect(shape).toBe(1);
    }
  });
});

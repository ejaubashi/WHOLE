import { describe, expect, it } from 'vitest';
import { gesture, SAMPLES } from './between';
import { CAMERA_Z, framing, section, SECTIONS, view } from './ribbon';

const first = { word: 'STILL', stroke: gesture(0, false) };
const reply = { word: 'HERE', stroke: gesture(0, true) };
const frame = (u: number) => section(u, first, reply, .23, .21);

describe('Between Us ribbon', () => {
  it('closes the frame and the weave even when the ends of the drawing disagree', () => {
    const stroke = Array.from({ length: SAMPLES }, (_, i) => i < SAMPLES / 2 ? -1 : 1);
    const at = (u: number) => section(u, { ...first, stroke }, reply, .3, .22);
    const values = (u: number) => {
      const { center, across, up, width, hue } = at(u);
      return [...center, ...across, ...up, width, hue];
    };
    const start = values(0), end = values(1);
    const left = values(1 - 1e-6), right = values(1e-6);
    start.forEach((v, i) => {
      expect(end[i]).toBeCloseTo(v, 10);
      expect(right[i]! - v).toBeCloseTo(v - left[i]!, 8);
    });
  });

  it('maintains an orthonormal frame through all three crossings', () => {
    for (let i = 0; i < SECTIONS; i++) {
      const { across, up } = frame(i / SECTIONS);
      expect(Math.hypot(...across)).toBeCloseTo(1, 10);
      expect(Math.hypot(...up)).toBeCloseTo(1, 10);
      expect(across.reduce((sum, value, j) => sum + value * up[j]!, 0)).toBeCloseTo(0, 10);
    }
  });

  it('responds independently to each hand and each word', () => {
    const u = .41, original = frame(u);
    const raised = Array(SAMPLES).fill(1);
    const a = section(u, { ...first, stroke: raised }, reply, .23, .21);
    const b = section(u, first, { ...reply, stroke: raised }, .23, .21);
    for (const altered of [a, b, section(u, first, reply, .4, .21), section(u, first, reply, .23, .4)]) {
      expect(altered.across).not.toEqual(original.across);
      expect(altered.width).not.toBeCloseTo(original.width, 6);
    }
    expect(a.across).not.toEqual(b.across);
  });

  it('keeps the edges inside the camera at steep tilts and extreme strokes', () => {
    const wave = Array.from({ length: SAMPLES }, (_, i) => i % 2 ? -1 : 1);
    const marks = [first, { ...first, stroke: wave }, { ...first, stroke: Array(SAMPLES).fill(1) }];
    for (const mark of marks) {
      const frames = Array.from({ length: SECTIONS }, (_, i) => section(i / SECTIONS, mark, reply, .29, .21));
      for (const degrees of [19, 27, 45, 54, 71]) {
        for (const tilt of [-.86, 0, .86]) {
          const { rotation: m } = view(degrees, tilt);
          const { x, y, scale } = framing(frames, m);
          let extent = 0;
          for (const { center, across, width } of frames) {
            for (const h of [-1.16, 1.16]) {
              const coords = center.map((v, i) => v + across[i]! * width * h);
              const axis = (i: number) => coords.reduce((s, v, j) => s + v * m[3 * j + i]!, 0);
              const p = CAMERA_Z / (CAMERA_Z - axis(2));
              extent = Math.max(extent, Math.abs(axis(0) * p - x), Math.abs(axis(1) * p - y));
            }
          }
          expect(scale * extent).toBeLessThan(.45);
        }
      }
    }
  });

  it('gathers both words onto the same sheet before the solid appears', () => {
    for (const end of [0, 90]) {
      expect(view(end, 0)).toMatchObject({ shape: 0, solid: 0 });
    }
    expect(view(45, 0)).toMatchObject({ shape: 1, solid: 1 });
    for (let angle = 0; angle <= 90; angle++) {
      const { solid, shape } = view(angle, 0);
      if (solid > 0) expect(shape).toBe(1);
    }
  });
});

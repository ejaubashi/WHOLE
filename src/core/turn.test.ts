import { describe, expect, it } from 'vitest';
import { ribbons, SIDES } from './ribbons';
import { dragAngle, START_ANGLE, STUDY_DURATION, turnLayout, turnShot } from './turn';
import { MARK } from './mark';
import views from '../turn/views.json';

describe('Quarter Turn', () => {
  it('keeps the original letter and the seven rings on a single mesh', () => {
    const { positions, indices, bevel } = ribbons();
    const length = positions.length / (3 * (2 * MARK.angles.length - 1));
    expect(positions.every(Number.isFinite)).toBe(true);
    expect(indices.every(i => i < positions.length / 3)).toBe(true);
    expect(indices.length).toBe(6 * bevel.length);
    // Each pair shares its side projection, with opposite X for the O.
    for (let ring = 1; ring < MARK.angles.length; ring++) {
      for (let k = 0; k < length; k += 13 * SIDES) {
        const a = 3 * ((2 * ring - 1) * length + k),
          b = a + 3 * length;
        expect(positions[a]).toBe(-positions[b]!);
        expect(positions[a + 1]).toBe(positions[b + 1]);
        expect(positions[a + 2]).toBe(positions[b + 2]);
      }
    }
  });

  it('holds both views and returns to the opening angle after twelve seconds', () => {
    expect(turnShot(0).angle).toBe(START_ANGLE);
    expect(turnShot(3).angle).toBe(0);
    expect(turnShot(9).angle).toBe(90);
    expect(turnShot(STUDY_DURATION).angle).toBe(START_ANGLE);
    expect(dragAngle(34, -390, 390)).toBe(0);
    expect(dragAngle(34, 900, 1200)).toBe(90);
  });

  it('keeps the glass on screen and the O on the same baseline as WH and LE', () => {
    for (const [w, h] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [900, 600],
      [1440, 900],
    ] as const) {
      for (const view of views) {
        const { wh, le, plate } = turnLayout(w, h, view.angle, view);
        const x = plate.left + plate.width / 2;
        const radius = (plate.width * view.rx) / 3;
        expect(x - radius).toBeGreaterThan(0);
        expect(x + radius).toBeLessThan(w);
        if (!view.angle) expect(wh.top).toBeCloseTo(le.top);
        else if (w < h) expect(wh.top).toBeLessThan(le.top);
      }
    }
  });
});

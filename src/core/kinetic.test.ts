import { describe, expect, it } from 'vitest';
import { DROPS, LENSES, WAVE_LIFE, dropAt, lensAt, rippleAt } from './kinetic';

describe('Light', () => {
  it('changes the pitch of the helix without inverting the order of the lenses', () => {
    for (const drag of [-1, 0, 1]) {
      const poses = Array.from({ length: LENSES }, (_, i) => lensAt(i, 1.85, drag));
      expect(poses.every((p, i) => p.width > 0 && (!i || p.y > poses[i - 1]!.y))).toBe(true);
      expect(poses[0]!.y).toBeCloseTo(-poses.at(-1)!.y);
      expect(poses.at(-1)!.a - poses[0]!.a).toBeCloseTo(2 * (4.72 + 2.9 * drag));
    }
  });
});

describe('Touch', () => {
  it('keeps both streams in opposite halves of the sculpture', () => {
    for (const t of [0, 1.85, 7, 42]) {
      for (let i = 0; i < DROPS; i += 2) {
        const lower = dropAt(i, t), upper = dropAt(i + 1, t);
        expect(lower.y).toBeLessThan(0);
        expect(upper.y).toBeGreaterThan(0);
        expect(Math.hypot(lower.x, lower.z)).toBeCloseTo(Math.hypot(upper.x, upper.z));
      }
    }
  });

  it('sends a crest and trough through each drop in sync with the refracted rings', () => {
    const distance = .525;
    expect(rippleAt(0, -.01)).toBe(0);
    expect(rippleAt(0, 0)).toBe(1);
    expect(rippleAt(distance, 0)).toBeCloseTo(0);
    expect(rippleAt(distance, .5)).toBeGreaterThan(.5);
    expect(rippleAt(distance, .65)).toBeLessThan(0);
    expect(rippleAt(distance, WAVE_LIFE)).toBe(0);
  });
});

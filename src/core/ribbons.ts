import { inner, outer } from './bodoni-o.json';
import { MARK } from './mark';

export const SIDES = 20;
const STEPS = 240;
const { PI, cos, sin } = Math;
const ratio = MARK.rx / MARK.ry;
const radius = (angle: number) => Math.hypot(cos(angle), ratio * sin(angle));

// The right half of Bodoni Moda 500's O, sampled by height from bottom to
// top (SIL OFL, public/bodoni-moda-license.txt). Denser near the two tips.
function profile(widths: number[], y: number) {
  const x = (widths.length - 1) * (0.5 + Math.asin(Math.max(-1, Math.min(1, y))) / PI);
  const i = Math.min(widths.length - 2, Math.floor(x));
  return widths[i]! + (widths[i + 1]! - widths[i]!) * (x - i);
}

// Both projections share Y. X traces the letter and Z traces the rotated
// ellipses of the mark. The tallest ellipse runs all the way around the O.
// Each shorter ellipse has a left and a right ribbon at the same depth.
export function ribbons() {
  const count = (MARK.angles.length * 2 - 1) * STEPS * SIDES;
  const positions = new Float32Array(count * 3);
  const bevel = new Float32Array(count);
  const indices = new Uint16Array(count * 6);
  const height = radius((MARK.angles[0]! * PI) / 180);
  let cursor = 0;
  MARK.angles.forEach((angle, index) => {
    const a = (angle * PI) / 180,
      b = radius(a);
    for (const side of index === 0 ? [0] : [-1, 1]) {
      const start = cursor;
      const at = (u: number, v: number) => start + (u % STEPS) * SIDES + (v % SIDES);
      for (let j = 0; j < STEPS; j++) {
        const u = ((j + 0.125) * 2 * PI) / STEPS;
        const y = (b * sin(u)) / height;
        const z = ((ratio * ratio - 1) * cos(a) * sin(a) * sin(u) + ratio * cos(u)) / (b * height);
        const leftOrRight = side || Math.sign(cos(u));
        const inside = profile(inner, y),
          outside = profile(outer, y);
        for (let l = 0; l < SIDES; l++) {
          const v = (l * 2 * PI) / SIDES;
          const weight = 0.5 + 0.5 * cos(v);
          const scale = (734 + 36 * weight) / 770;
          const edge = side ? 0.009 * side : 0.008 * sin(u + 0.4);
          positions[3 * cursor] = leftOrRight * (inside + (outside - inside) * weight) + edge * sin(v);
          positions[3 * cursor + 1] = y * scale;
          positions[3 * cursor + 2] = z * scale + 0.019 * sin(v) * cos(u);
          bevel[cursor] = cos(v);
          const opposite = at(j + 1, l + 1);
          indices.set([cursor, at(j + 1, l), opposite, cursor, opposite, at(j, l + 1)], cursor * 6);
          cursor++;
        }
      }
    }
  });
  return { positions, indices, bevel };
}

export const WAVE_SPEED = 1.05;
export const WAVE_LIFE = 3.2;
export const LENSES = 66;
export const DROPS = 378;

const { sin, cos, PI, sqrt, abs } = Math;
const goldenAngle = PI * (3 - sqrt(5));

export function lensAt(i: number, t: number, drag: number) {
  const u = 2 * i / (LENSES - 1) - 1;
  const phase = t * .46;
  const a = u * (4.72 + 2.9 * drag) + phase;
  const width = .17 + .431 * cos(u * PI / 2);
  const reach = .253 + .128 * drag + .049 * sin(phase + 2 * u);
  const x = reach * cos(a) + .069 * sin(u * PI);
  const y = .651 * u + Math.sign(u) * (.088 + .047 * abs(drag));
  const z = reach * sin(a);
  return { a, x, y, z, width };
}

export function rippleAt(distance: number, age: number) {
  if (age < 0 || age >= WAVE_LIFE) return 0;
  const phase = distance - age * WAVE_SPEED;
  return cos(phase * 17) * Math.exp(-34 * phase * phase - age * 1.24);
}

export function dropAt(i: number, t: number) {
  const side = i % 2 ? 1 : -1;
  const q = Math.floor(i / 2) / (DROPS / 2 - 1);
  const a = goldenAngle * Math.floor(i / 2) + side * (.72 * t + q * 1.4);
  const r = .127 + .663 * sqrt(q);
  const phase = 3 * a + 8 * r - 1.58 * t;
  const crest = .5 + .5 * cos(phase);
  const y = side * (.178 + .371 * r + .132 * crest + .097 * sin(2 * a + 1.7 * t));
  const height = .031 + .049 * crest ** 2 + .156 * (1 - q) ** 2;
  const width = .026 + .019 * crest + .012 * cos(i * 35);
  return { x: r * cos(a), y, z: r * sin(a), height, width, side };
}

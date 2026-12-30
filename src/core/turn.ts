import { smooth } from './film';

export const START_ANGLE = 34;
export const STUDY_DURATION = 12;
const { max, min, sin, cos, PI } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => smooth(0, 1, t);

export function turnShot(seconds: number) {
  const camera = (t: number) => ease(0.57 * t + 0.43 * ease(t));
  if (seconds < 2.6) {
    const t = seconds / 2.6;
    return { angle: START_ANGLE * (1 - camera(t)), light: 0.18 * sin(t * PI) };
  }
  if (seconds < 3.65) return { angle: 0, light: mix(0.8, -0.81, smooth(2.6, 3.65, seconds)) };
  if (seconds < 8.23) {
    const t = (seconds - 3.65) / (8.23 - 3.65);
    return { angle: 90 * camera(t), light: -0.81 * cos(PI * t) };
  }
  if (seconds < 9.44) return { angle: 90, light: mix(0.81, -0.92, smooth(8.23, 9.44, seconds)) };
  const t = (seconds - 9.44) / (STUDY_DURATION - 9.44);
  return { angle: mix(90, START_ANGLE, camera(t)), light: -0.92 * (1 - ease(t)) };
}

export function dragAngle(origin: number, distance: number, width: number) {
  return max(0, min(90, origin + (90 * distance) / min(560, width * 0.64)));
}

export interface Bounds {
  rx: number;
  ry: number;
}

// Keep the optical centre of the whole word fixed as the glass turns.
// Coordinates are in CSS pixels. Dimensions of WH and LE are in ems.
export function turnLayout(w: number, h: number, angle: number, { rx, ry }: Bounds) {
  const short = h <= 540 && w > h;
  const phone = w <= 740 && !short;
  const stack = phone && h > w;
  const y = phone ? h * 0.5 - 55 : h * (short ? 0.491 : 0.467);
  const capacity = h - (phone ? 224 : 140);
  const letter = min(w * 0.888, h * 1.86) / 3.62;
  const size = stack
    ? min(w * 0.773, capacity * 0.57)
    : min(w * 0.388, h * (short ? 0.508 : 0.577), capacity * 0.84);
  const away = smooth(0, 24, angle),
    mark = smooth(66, 90, angle);
  const extent = size * (1 - mark * 0.24);
  const d = mix(letter * 0.77, extent / max(ry, rx * 0.93), away);
  const gap = max((rx + 0.063) * d, mix(letter * 0.753, d * (rx + 0.101), away));
  let em = min((w * mix(0.891, 0.912, away) - gap) / 2.879, mix(letter, h * 0.32, away));
  let x = w * 0.5 + em * 0.292;
  let left = x - gap * 0.5 - em * 1.749,
    right = x + gap * 0.5 - em * 0.028;
  let offset = 0;
  if (stack) {
    const shift = smooth(0, 21, angle);
    em = mix(letter, min(w * 0.269, capacity * 0.19), shift);
    x = mix(w * 0.5 + letter * 0.292, w * 0.5, shift);
    left = mix(w * 0.5 - 1.833 * letter, w * 0.074 - em * 0.022, shift);
    right = mix(w * 0.5 + letter * 0.641, w * 0.926 - em * 1.163, shift);
    offset = (d * ry * 0.5 + 0.482 * em) * shift ** 0.43;
  }
  const square = 1.5 * d;
  return {
    wh: { left, top: y - em * 0.375 - offset, width: em * 1.8 },
    le: { left: right, top: y - em * 0.375 + offset, width: em * 1.3 },
    plate: { left: x - square / 2, top: y - square / 2, width: square, height: square },
    shadow: {
      left: x,
      top: y + d * ry * 0.605,
      width: d * rx * 1.14,
      height: d * 0.207,
      opacity: away * (stack ? 0.06 : 1) * (1 - mark * 0.84),
    },
    resolution: 1.5 * max(size, letter * 0.77),
  };
}

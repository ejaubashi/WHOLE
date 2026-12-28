import { clamp, smooth, type Mark } from './between';

const { cos, sin, PI } = Math;
const turn = 2 * PI;
export const SECTIONS = 320;
export const CAMERA_Z = 2.35;

type Vector = [number, number, number];
export type Frame = {
  center: Vector;
  across: Vector;
  up: Vector;
  width: number;
  phase: number;
  hue: number;
};

function cross([x, y, z]: Vector, [a, b, c]: Vector): Vector {
  return [y * c - z * b, z * a - x * c, x * b - y * a];
}

function unit(v: Vector): Vector {
  const size = Math.hypot(...v);
  return [v[0] / size, v[1] / size, v[2] / size];
}

// A drawing is an open line. Wrap it around the knot with a smooth window
// on either side of the join, so even opposite endpoints meet tangentially.
function trace(stroke: number[], u: number) {
  const p = u * stroke.length, radius = 7;
  let sum = 0;
  for (let i = Math.ceil(p - radius); i < p + radius; i++) {
    const weight = 1 + cos((i - p) * PI / radius);
    sum += stroke[(i + stroke.length) % stroke.length]! * weight;
  }
  return sum / (2 * radius);
}

// Sweep an arched cross section around a trefoil. Its tangent has a nonzero
// XY projection throughout, so the frame closes without a flip at the seam.
export function section(u: number, first: Mark, reply: Mark, inkA: number, inkB: number): Frame {
  const t = u * turn, s = sin(t), c = cos(t), k = sin(2 * t), h = cos(2 * t);
  const a = trace(first.stroke, u), b = trace(reply.stroke, u);
  const center: Vector = [
    .106 * s + .263 * k + .011 * h - .01 * sin(5 * t),
    .11 * c - .249 * h + .011 * k + .01 * cos(5 * t),
    -.168 * sin(3 * t + .025) + .015 * k,
  ];
  const tangent = unit([
    .106 * c + .526 * h - .022 * k - .05 * cos(5 * t),
    -.11 * s + .498 * k + .022 * h - .05 * sin(5 * t),
    -.504 * cos(3 * t + .025) + .03 * h,
  ]);
  const side = unit([-tangent[1], tangent[0], 0]), normal = cross(tangent, side);
  const twist = .725 + .105 * sin(2 * t + .2) + .16 * cos(3 * t)
    + .56 * a - .49 * b + (inkA - inkB) * .5 * c;
  const ct = cos(twist), st = sin(twist);
  const across: Vector = [
    side[0] * ct + normal[0] * st,
    side[1] * ct + normal[1] * st,
    normal[2] * st,
  ];
  // Ease the width toward its limits to keep neighbouring folds apart.
  const width = .096 - .007 * cos(3 * t) + .002 * k
    + .008 * a + .008 * b + .016 * ((inkA - .23) * s + (inkB - .21) * c);
  return {
    center, across, up: cross(tangent, across), width: .093 + .015 * Math.tanh((width - .093) / .015),
    phase: 2.06 + .14 * a + .12 * b, hue: sin(3 * t) + .65 * (a + b),
  };
}

// The text particles and the solid surface use the same curved profile.
export const arch = (h: number) => .174 * (1 - h * h);

export function view(degrees: number, tilt: number) {
  const angle = (degrees - 45) * .038;
  const pitch = .032 + tilt + .23 * sin(1.7 * angle);
  const yaw = .026 + angle;
  const roll = .33 - .09 * sin(angle);
  const sx = sin(pitch), cx = cos(pitch), sy = sin(yaw), cy = cos(yaw), sz = sin(roll), cz = cos(roll);
  // Column-major transform shared by the particle projector and vertex shader.
  const rotation = [
    cz * cy, sz * cy, -sy,
    cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx,
    cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx,
  ];
  // Finish gathering the letters before the woven surface catches the light.
  const distance = Math.min(degrees, 90 - degrees);
  const shape = smooth(clamp(distance / 19));
  const solid = smooth(clamp((distance - 19) / 5));
  return { rotation, shape, solid };
}

// Keep the projected silhouette centred through the turn. Use a constant
// camera distance, allowing a small step back only for the widest gestures.
export function framing(frames: Frame[], rotation: number[]) {
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  for (let i = 0; i < frames.length; i += 4) {
    const { center, across, width } = frames[i]!;
    for (const sign of [-1, 1]) {
      const w = sign * width * 1.12;
      const x = center[0] + w * across[0], y = center[1] + w * across[1], z = center[2] + w * across[2];
      const depth = rotation[2]! * x + rotation[5]! * y + rotation[8]! * z;
      const p = CAMERA_Z / (CAMERA_Z - depth);
      const u = (rotation[0]! * x + rotation[3]! * y + rotation[6]! * z) * p;
      const v = (rotation[1]! * x + rotation[4]! * y + rotation[7]! * z) * p;
      left = Math.min(left, u);
      right = Math.max(right, u);
      bottom = Math.min(bottom, v);
      top = Math.max(top, v);
    }
  }
  const scale = Math.min(1, .84 / (right - left), .815 / (top - bottom));
  return { x: (right + left) * .5, y: (top + bottom) * .5, scale };
}

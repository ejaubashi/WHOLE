export type Vec3 = readonly [number, number, number];

export interface CameraBasis {
  position: Vec3;
  forward: Vec3;
  right: Vec3;
  up: Vec3;
}

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a);
  return l > 0 ? scale(a, 1 / l) : [0, 0, 0];
};

export function cameraBasis(position: Vec3, target: Vec3, fovYDeg: number, aspect: number): CameraBasis {
  const forward = normalize(sub(target, position));
  const worldUp: Vec3 = Math.abs(forward[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0];
  const right = normalize(cross(forward, worldUp));
  const up = cross(right, forward);
  const t = Math.tan((fovYDeg * Math.PI) / 360);
  return { position, forward, right: scale(right, t * aspect), up: scale(up, t) };
}

export function rayDirection(basis: CameraBasis, ndcX: number, ndcY: number): Vec3 {
  return normalize(add(basis.forward, add(scale(basis.right, ndcX), scale(basis.up, ndcY))));
}

export function fitDistance(radius: number, fovYDeg: number, aspect: number, margin = 1): number {
  const halfY = (fovYDeg * Math.PI) / 360;
  const halfX = Math.atan(Math.tan(halfY) * aspect);
  return (radius * margin) / Math.sin(Math.min(halfX, halfY));
}

export function worldToDomain(p: Vec3, halfSize: number): Vec3 {
  const s = 1 / (2 * halfSize);
  return [p[0] * s + 0.5, p[1] * s + 0.5, p[2] * s + 0.5];
}

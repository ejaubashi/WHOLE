import type * as THREE from 'three/webgpu';
import { atan, cos, dot, float, floor, length, max, mix, normalize, sin, sqrt, vec2, vec3, vec4 } from 'three/tsl';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;

const sq = (n: F) => n.mul(n);

// As with the fluid pass, store a normal and the signed square of the
// half-thickness. This keeps fine silhouettes intact after downsampling.
export function ball(point: V2, radius: F) {
  const d = sq(radius).sub(dot(point, point));
  return vec4(normalize(vec3(point, sqrt(max(d, 1e-8)))), d);
}

export function halo(point: V2, fill: F, t: F) {
  const p = point.div(fill);
  const direction = p.div(length(p).max(0.00001));
  const a = atan(direction.y, direction.x.add(1e-7));
  const ripple = a.mul(3).add(t.mul(0.78));
  const edge = a.mul(5).sub(t.mul(0.41));
  const centre = cos(ripple).mul(0.042).add(0.46);
  const tube = sin(edge).mul(0.032).add(0.15);
  const offset = length(p).sub(centre);
  const d = sq(tube).sub(sq(offset));
  // Include the angular slopes of both radii in the normal.
  const tangent = vec2(direction.y.negate(), direction.x);
  const slope = sin(ripple).mul(offset).mul(0.126).sub(cos(edge).mul(tube).mul(0.16));
  const normal = direction.mul(offset).add(tangent.mul(slope.div(length(p).max(0.1))));
  return vec4(normalize(vec3(normal, sqrt(max(d, 1e-8)))), d.mul(sq(fill)));
}

export function flower(point: V2, fill: F, t: F, opening: F) {
  const p = point.div(fill).toVar();
  const a = atan(p.y, p.x.add(1e-7));
  // Each whorl is a set of inclined ellipsoids. Rotational symmetry lets
  // us intersect just the nearest petal in each layer for any given ray.
  function whorl(count: number, scale: number, spin: F) {
    const sector = 2 * Math.PI / count;
    const angle = floor(a.sub(spin).div(sector).add(0.5)).mul(sector).add(spin);
    const axis = vec2(cos(angle), sin(angle));
    const across = vec2(axis.y.negate(), axis.x);
    const radius = mix(0.275, 0.41, opening).mul(scale);
    const width = float(scale * 1.22 / count);
    const height = float(scale * 0.115);
    const x = dot(p, axis).sub(radius.mul(0.95));
    const y = dot(p, across);
    const d = float(1).sub(sq(x.div(radius))).sub(sq(y.div(width))).mul(sq(height));
    const z = sqrt(max(d, 1e-8));
    const nx = x.mul(sq(height.div(radius))).add(z.mul(opening.oneMinus()).mul(0.46));
    const ny = y.mul(sq(height.div(width))).add(z.mul(x).mul(1.3));
    return vec4(normalize(vec3(axis.mul(nx).add(across.mul(ny)), z)), d.mul(sq(fill)));
  }
  const twist = t.mul(0.12).add(opening.mul(0.37));
  const outer = whorl(10, 1, twist);
  const inner = whorl(7, 0.65, twist.negate().add(0.6));
  const seed = ball(point, fill.mul(0.123));
  const petals = inner.w.greaterThan(0).select(inner, outer);
  return seed.w.greaterThan(0).select(seed, petals);
}

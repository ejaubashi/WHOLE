import type * as THREE from 'three/webgpu';
import { dot, exp, length, mix, sin, smoothstep, vec2, vec3 } from 'three/tsl';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;

// Refract the title under the living nucleus. The ribs and streamers
// surrounding it are drawn as a separate three-dimensional mesh.
export function jelly(p: V2, t: F, flow: F, sun: F, power: F) {
  const q = p.sub(vec2(.073, .093));
  const d = length(q);
  const pulse = sin(t.mul(2.16)).mul(.019).add(.123).add(power.mul(.039));
  const cover = smoothstep(.054, .186, d).oneMinus();
  const rim = d.sub(pulse);
  const caustic = exp(rim.mul(rim).mul(-4218));
  const light = exp(dot(q, q).mul(-18)).mul(power.add(.45));
  const side = q.x.add(sun.mul(.17)).add(q.y.mul(flow));
  const tint = mix(vec3(.077, .652, 1), vec3(.938, .582, 1), smoothstep(-.166, .149, side));
  return { emission: tint.mul(light.add(caustic)), cover, lens: q.mul(-.61).mul(cover) };
}

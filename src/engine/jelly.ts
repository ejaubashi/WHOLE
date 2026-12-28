import type * as THREE from 'three/webgpu';
import {
  If, atan, cos, dot, exp, float, max, mix, pow, sin, smoothstep, sqrt, vec2, vec3,
} from 'three/tsl';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
const glow = (x: F) => exp(x.mul(x).negate());
const cyan = vec3(0.08, 0.71, 0.98);
const coral = vec3(1, 0.32, 0.13);

// Project both rims of a pulsing bell. The radial canals follow the
// longitude of the shell, so they bunch up at its silhouette.
export function jelly(p: V2, t: F, flow: F, sun: F, power: F) {
  const pulse = sin(t.mul(2.16));
  const q = vec2(
    p.x.sub(p.y.mul(flow).mul(0.26)).div(pulse.mul(0.037).add(0.555)),
    p.y.add(0.064).div(float(0.465).sub(pulse.mul(0.046))),
  ).toVar();
  const z2 = dot(q, q).oneMinus();
  const z = sqrt(max(z2, 0.000001));
  const rib = atan(q.x, z).mul(18).add(q.y.mul(2)).add(t.mul(0.756));
  const scallop = sin(rib).mul(0.027).add(cos(rib.mul(2)).mul(0.01));
  const edge = z2.add(scallop.mul(0.7));
  const front = q.y.add(z.mul(0.29)).add(scallop);
  const back = q.y.sub(z.mul(0.29)).add(scallop);
  const cover = smoothstep(-0.02, 0.02, edge).mul(smoothstep(-0.025, 0.02, front));
  const lens = q.mul(z).mul(-0.063).mul(cover);
  const rim = glow(front.mul(33)).add(glow(back.mul(30)).mul(0.38));
  const membrane = glow(edge.mul(14)).mul(0.6).add(glow(edge.mul(3.2)).mul(0.31));
  const flecks = sin(q.y.mul(78).add(sin(rib)).add(t)).mul(0.5).add(0.5);
  const lace = glow(sin(rib.mul(0.5)).mul(9)).mul(pow(flecks, 6).mul(0.68).add(0.22));
  const flesh = mix(cyan, coral, glow(q.y.add(0.09).mul(3)).mul(0.84));
  const gleam = glow(q.x.sub(sun).mul(3.2)).mul(glow(q.y.sub(0.81).mul(13))).mul(0.44);
  const emission = flesh.mul(membrane.add(rim).add(lace).add(gleam).add(0.09)).mul(cover)
    .add(coral.mul(glow(q.x.mul(2.5))).mul(glow(q.y.mul(4.5))).mul(power.add(0.8))).toVar();

  const depth = p.y.negate().sub(0.062);
  If(depth.greaterThan(0).and(depth.lessThan(1.65)), () => {
    // The drift and contraction travel down the arms with a phase lag.
    const strands = vec3(0).toVar();
    const drift = sin(depth.mul(4).sub(t)).mul(0.16).add(flow.mul(0.32)).mul(depth);
    const taper = max(float(1).sub(depth.mul(0.6)), 0.16);
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4;
      const arm = i % 4 === 0;
      const end = 0.82 + 0.65 * (0.5 + 0.5 * Math.cos(i * 35));
      const u = depth.mul(7 + i % 4 * 1.8).sub(t.mul(2.16)).add(a);
      const bend = sin(u).mul(0.058).add(cos(u.mul(1.76)).mul(0.024)).mul(depth.add(0.35));
      const position = exp(depth.mul(-0.63)).mul(0.51 * Math.sin(a) * (arm ? 0.46 : 1)).add(bend).add(drift);
      const delta = p.x.sub(position);
      const line = glow(delta.div(taper).mul(arm ? 47 : 230));
      const brightness = sin(u.mul(3.8).add(delta.mul(58))).mul(0.35).add(0.56);
      strands.addAssign((arm ? coral : cyan).mul(line.mul(brightness).add(glow(delta.mul(18)).mul(0.087)))
        .mul(smoothstep(end * 0.47, end, depth).oneMinus()));
    }
    emission.addAssign(strands.mul(0.78).mul(smoothstep(0, 0.06, depth)));
  });
  return { emission: emission.mul(power.mul(0.53).add(1.15)), cover, lens };
}

export function shoal(world: V2, t: F, flow: F) {
  const light = float(0).toVar();
  const positions = [
    [-1.37, -0.59, 0.14], [-0.86, 0.52, 0.095], [1.29, 0.48, 0.155],
    [0.8, -0.52, 0.086], [1.05, -0.78, 0.055],
  ] as const;
  positions.forEach(([x, y, size], i) => {
    const beat = t.mul(1.4 + i * 0.17).add(i * 7);
    const centre = vec2(sin(beat.mul(0.36)).mul(0.057).add(x).add(flow.mul(size)), cos(beat).mul(0.04).add(y));
    const local = world.sub(centre).div(size);
    const tilt = sin(beat.mul(0.55)).mul(0.38).add(flow.mul(0.2));
    const p = vec2(local.x.add(local.y.mul(tilt)), local.y.sub(local.x.mul(tilt)));
    const q = vec2(p.x.mul(sin(beat).mul(0.08).add(1)), p.y.mul(1.22));
    const r = dot(q, q);
    const bell = smoothstep(0.88, 1.03, r).oneMinus().mul(smoothstep(-0.18, 0.04, p.y));
    const tail = p.x.add(sin(p.y.mul(5).sub(beat)).mul(0.1));
    const fringe = glow(tail.mul(2)).mul(sin(tail.mul(25)).mul(0.4).add(0.6))
      .mul(smoothstep(-2.2, 0, p.y)).mul(smoothstep(-0.08, 0, p.y).oneMinus());
    light.addAssign(bell.mul(glow(r.sub(0.83).mul(5)).mul(0.5).add(0.38)).add(fringe.mul(0.65)).mul(size * 3.2));
  });
  return vec3(0.31, 0.86, 1).mul(light);
}

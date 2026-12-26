import * as THREE from 'three/webgpu';
import { Break, Fn, If, Loop, abs, dot, exp, float, length, max, min, normalize, sin, smoothstep, sqrt, uniform, vec3, vec4 } from 'three/tsl';
import type { View } from './view';

type V3 = THREE.Node<'vec3'>;
type F = THREE.Node<'float'>;

const BOUND = 1.15;
const POINTER_RADIUS = 0.2;

export function createSdfBody(view: View, steps: number) {
  const radius = uniform(0.6);
  const blobs = [
    { center: uniform(new THREE.Vector3()), size: 0.2 },
    { center: uniform(new THREE.Vector3()), size: 0.15 },
    { center: uniform(new THREE.Vector3()), size: 0.11 },
  ] as const;

  const smin = (a: F, b: F, k: number): F => {
    const h = max(float(k).sub(abs(a.sub(b))), 0).div(k);
    return min(a, b).sub(h.mul(h).mul(k * 0.25));
  };

  const map = (p: V3): F => {
    const t = view.time;
    const wobble = sin(p.x.mul(4).add(t.mul(0.9)))
      .mul(sin(p.y.mul(5).sub(t.mul(0.7))))
      .mul(sin(p.z.mul(4.5).add(t.mul(0.5))))
      .mul(0.025);
    let d: F = length(p).sub(radius).add(wobble);
    for (const blob of blobs) d = smin(d, length(p.sub(blob.center)).sub(blob.size), 0.24);
    const rel = p.sub(view.pointerOrigin);
    const perp = rel.sub(view.pointerDir.mul(dot(rel, view.pointerDir)));
    const dent = exp(dot(perp, perp).mul(-1 / (POINTER_RADIUS * POINTER_RADIUS))).mul(view.pointerStrength).mul(0.2);
    return d.add(dent);
  };

  const fragment = Fn(() => {
    const rd = view.rayDir().toVar();
    const ro = view.camPos;
    const out = vec4(0).toVar();
    const b = dot(ro, rd);
    const disc = b.mul(b).sub(dot(ro, ro).sub(BOUND * BOUND));

    If(disc.greaterThan(0), () => {
      const root = sqrt(disc);
      const t = b.negate().sub(root).max(0).toVar();
      const tEnd = b.negate().add(root);
      const hit = float(0).toVar();

      Loop(steps, () => {
        const d = map(ro.add(rd.mul(t)));
        If(d.lessThan(0.002), () => {
          hit.assign(1);
          Break();
        });
        t.addAssign(d.mul(0.85));
        If(t.greaterThan(tEnd), () => {
          Break();
        });
      });

      If(hit.greaterThan(0.5), () => {
        const p = ro.add(rd.mul(t)).toVar();
        const e = 0.004;
        const n = normalize(
          vec3(1, -1, -1)
            .mul(map(p.add(vec3(e, -e, -e))))
            .add(vec3(-1, -1, 1).mul(map(p.add(vec3(-e, -e, e)))))
            .add(vec3(-1, 1, -1).mul(map(p.add(vec3(-e, e, -e)))))
            .add(vec3(1, 1, 1).mul(map(p.add(vec3(e, e, e))))),
        );
        const stride = 0.13;
        const inside = float(0).toVar();
        const ti = t.add(stride * 0.5).toVar();
        Loop(12, () => {
          const di = map(ro.add(rd.mul(ti)));
          inside.addAssign(smoothstep(0.03, -0.03, di).mul(stride));
          ti.addAssign(stride);
        });
        out.assign(vec4(n, inside.max(0.03)));
      });
    });

    return out;
  });

  const update = (timeS: number): void => {
    const [a, b, c] = blobs;
    a.center.value.set(Math.sin(timeS * 0.45) * 0.78, Math.cos(timeS * 0.37) * 0.34, Math.sin(timeS * 0.29) * 0.22);
    b.center.value.set(Math.cos(timeS * 0.31 + 2) * 0.7, Math.sin(timeS * 0.52 + 1) * 0.5, Math.cos(timeS * 0.4) * 0.2);
    c.center.value.set(Math.sin(timeS * 0.6 + 4) * 0.5, Math.sin(timeS * 0.33 + 3) * 0.72, Math.cos(timeS * 0.47 + 1) * 0.18);
  };

  return { fragment, update, radius };
}

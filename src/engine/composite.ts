import * as THREE from 'three/webgpu';
import { Fn, If, abs, clamp, cos, dot, exp, float, fract, max, mix, neutralToneMapping, normalize, pow, reflect, sRGBTransferOETF, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { View } from './view';

type V2 = THREE.Node<'vec2'>;

export function createComposite(view: View, surface: THREE.Texture) {
  const sunDir = uniform(new THREE.Vector3(0.38, 0.78, 0.5).normalize());

  const backdrop = (st: V2) => {
    const wall = mix(vec3(0.985, 0.985, 0.98), vec3(0.9, 0.905, 0.912), smoothstep(0.15, 1, st.y));
    const cell = vec2(st.x.mul(view.aspect), st.y).mul(16);
    const edge = max(abs(fract(cell.x).sub(0.5)), abs(fract(cell.y).sub(0.5)));
    const line = smoothstep(0.468, 0.5, edge);
    return mix(wall, vec3(0.5, 0.53, 0.58), line.mul(0.5));
  };

  const fragment = Fn(() => {
    const st = uv();
    const g = texture(surface, st) as unknown as THREE.Node<'vec4'>;
    const thickness = g.a;
    const color = backdrop(st).toVar();

    If(thickness.greaterThan(0.0005), () => {
      const cover = smoothstep(0.01, 0.07, thickness);
      const n = normalize(g.rgb.add(vec3(0, 0, 1e-4)));
      const rd = view.rayDir();
      const nv = clamp(dot(n, rd.negate()), 0, 1);
      const fresnel = float(0.02).add(pow(nv.oneMinus(), 5).mul(0.98));

      const right = normalize(view.camRight);
      const up = normalize(view.camUp);
      const bend = vec2(dot(n, right).div(view.aspect), dot(n, up).negate()).mul(thickness).mul(-0.11);
      const through = vec3(
        backdrop(st.add(bend.mul(0.94))).r,
        backdrop(st.add(bend)).g,
        backdrop(st.add(bend.mul(1.06))).b,
      );
      const absorb = exp(vec3(0.34, 0.1, 0.06).mul(thickness).negate());

      const r = reflect(rd, n);
      const dome = mix(vec3(0.72, 0.75, 0.8), vec3(1.25), smoothstep(-0.25, 0.85, r.y));
      const softbox = smoothstep(0.82, 0.96, r.y).mul(1.6);
      const sun = pow(max(dot(r, sunDir), 0), 420).mul(14);
      const film = cos(vec3(0, 0.33, 0.67).add(nv.mul(1.4)).add(thickness.mul(0.6)).mul(6.28318)).mul(0.5).add(0.5);
      const mirror = dome.add(softbox).mul(mix(vec3(1), film, 0.38));

      const liquid = mix(through.mul(absorb), mirror, fresnel).add(sun);
      color.assign(mix(color, liquid, cover));
    });

    const encoded = sRGBTransferOETF(neutralToneMapping(color, float(1))) as unknown as THREE.Node<'vec3'>;
    return vec4(encoded, 1);
  });

  return { fragment, sunDir };
}

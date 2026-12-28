import type * as THREE from 'three/webgpu';
import {
  abs, cos, exp, floor, fract, length, max, mix, sin, smoothstep, texture, vec2, vec3,
} from 'three/tsl';
import { HORIZON } from '@/core/film';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
const glow = (x: F) => exp(x.mul(x).negate());
const ice = vec3(0.53, 0.89, 1);
const violet = vec3(0.54, 0.23, 1);

export function createPolarSky(view: View, panorama: THREE.Texture, noise: THREE.Texture, steer: V2, power: F) {
  const { aspect, time: t } = view;
  const noiseAt = (p: V2) => texture(noise, p).rg.sub(0.5);

  function stars(p: V2, density: number) {
    const field = p.mul(density);
    const seed = noiseAt(floor(field).add(0.5).div(256));
    const delta = fract(field).sub(0.5).add(seed.mul(0.74));
    const blink = sin(t.mul(1.7).add(seed.x.mul(563))).mul(0.29).add(0.71);
    const magnitude = smoothstep(0.25, 0.5, seed.y);
    return glow(length(delta).mul(19)).mul(magnitude).mul(blink);
  }

  // Each sheet curves across the sky at a different altitude. Fan the
  // columns out from a vanishing point high above the mountains. Sample
  // along those columns to maintain fine vertical striations in motion.
  function curtain(p: V2, layer: number) {
    const time = t.mul(0.28 + 0.07 * layer);
    const u = p.x.sub(steer.x.mul(0.19)).div(p.y.mul(0.68).add(0.68)).add(layer * 1.37);
    const swirl = sin(u.mul(7.2).add(time)).mul(0.73).add(sin(u.mul(15).sub(time)).mul(0.21));
    const a = u.mul(5.3).add(swirl).sub(time.mul(0.61));
    const fold = sin(a.mul(1.8).add(swirl).add(time)).mul(0.038);
    const curl = noiseAt(vec2(u.mul(0.042), time.mul(0.036))).x.mul(0.041);
    const base = sin(a).mul(0.11).add(fold).add(curl).add(0.308 - 0.089 * layer)
      .sub(steer.y.mul(0.117)).sub(abs(u.sub(layer * 1.37)).mul(0.052));
    const h = base.sub(p.y);
    const strand = u.add(swirl.mul(0.038)).add(time.mul(0.048));
    const silk = noiseAt(vec2(strand.mul(0.38), time.mul(0.065)));
    const fine = noiseAt(vec2(strand.mul(1.42), time.mul(0.08)));
    const filaments = silk.x.mul(0.53).add(fine.y.mul(0.47)).add(0.78);
    const depth = cos(a.mul(2).add(time)).mul(0.24).add(0.75);
    const beam = exp(max(h, 0).mul(-8.1)).mul(smoothstep(-0.027, 0.042, h));
    const foot = glow(h.sub(0.018).mul(26)).mul(0.34);
    const mist = glow(h.mul(8)).mul(0.17);
    const intensity = beam.add(foot).mul(filaments).add(mist).mul(depth);
    const shift = sin(a.add(1.8)).mul(0.38).add(0.48);
    const green = mix(vec3(0.02, 1, 0.53), vec3(0.03, 0.76, 1), shift);
    const purple = mix(violet, vec3(1, 0.18, 0.62), shift.mul(0.67));
    const shade = mix(layer ? purple : green, layer ? ice : purple, smoothstep(0.04, 0.24, h));
    return shade.mul(intensity).mul(layer ? 0.65 : 1.03);
  }

  return (st: V2) => {
    const p = vec2(st.x.sub(0.5).mul(aspect), st.y);
    const coord = vec2(st.x.sub(0.5).mul(aspect.mul(0.55).clamp(0.52, 0.975)).add(0.5), st.y.mul(0.936 / HORIZON));
    const night = texture(panorama, coord).rgb;
    const visibility = smoothstep(0.37, 0.59, st.y.add(abs(coord.x.sub(0.5)).mul(0.18))).oneMinus();
    const sky = vec2(st.x.sub(0.5).mul(aspect.mul(0.62).clamp(0.68, 1.5)), st.y);
    const aurora = curtain(sky, 0).add(curtain(sky, 1)).mul(power.mul(0.52).add(0.87));
    const field = stars(p, 69).mul(0.93).add(stars(p.add(2.57), 132).mul(0.51));
    // A small silver crescent provides a fixed reference for the camera.
    const moon = vec2(st.x.sub(0.793).mul(aspect), st.y.sub(0.218));
    const lit = smoothstep(0.020, 0.0215, length(moon)).oneMinus();
    const shadow = smoothstep(0.021, 0.022, length(moon.add(vec2(0.008, 0.005))));
    const halo = glow(length(moon).mul(12)).mul(0.21);
    const crescent = vec3(1, 0.96, 0.86).mul(lit.mul(shadow).mul(1.2)).add(ice.mul(halo));
    return night.add(aurora.add(ice.mul(field)).add(crescent).mul(visibility));
  };
}

import type * as THREE from 'three/webgpu';
import { dot, exp, float, floor, fract, length, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { CENTRE_Y, HORIZON } from '@/core/film';
import type { StudioMotion } from '@/core/studio';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
const glow = (x: F) => exp(x.mul(x).negate());

export function createWeather(view: View, clouds: THREE.Texture, lightning: THREE.Texture, noise: THREE.Texture) {
  const { time: t, aspect } = view;
  const active = uniform(0);
  const energy = uniform(0);
  const stroke = uniform(0);
  const wind = uniform(0);
  const seed = (p: V2) => texture(noise, floor(p).add(0.5).div(256)).rg;

  function sky(st: V2, target: V2) {
    const drift = sin(t.mul(0.32)).mul(0.012).add(wind.mul(0.017));
    const u = st.x.sub(0.5).mul(aspect.mul(0.55).clamp(0.52, 0.967)).add(0.5);
    const plate = texture(clouds, vec2(u.add(drift.mul(smoothstep(0.36, 0.66, st.y).oneMinus())), st.y.mul(0.938 / HORIZON))).rgb;
    // Anchor the bottom of the bolt to the shell, even in portrait.
    const v = st.y.div(target.y).mul(2 / 3);
    const x = st.x.sub(target.x).mul(aspect.max(1.17)).mul(0.74).add(0.5)
      .sub(wind.mul(0.37).mul(float(2 / 3).sub(v)));
    const bolt = texture(lightning, vec2(x, v)).r;
    const origin = vec2(x.sub(320 / 1800), v.sub(38 / 1200));
    const sheet = exp(dot(origin, origin).mul(-38)).mul(energy).mul(0.34);
    const core = glow(length(st.sub(target).mul(vec2(aspect, 1))).mul(4.5)).mul(energy.mul(0.32).add(0.1));
    return plate.mul(0.84).mul(energy.mul(0.38).add(1))
      .add(vec3(0.52, 0.73, 1).mul(bolt.mul(stroke).mul(3).add(core).add(sheet)));
  }

  function rain(screen: V2) {
    const x = screen.x.sub(0.5).mul(aspect).add(screen.y.sub(CENTRE_Y).mul(wind.mul(0.24).add(0.1)));
    function streaks(scale: number, speed: number) {
      const field = vec2(x.mul(scale), screen.y.sub(t.mul(speed)).mul(scale * 0.14)
        .add(fract(floor(x.mul(scale)).mul(0.61803))));
      const rand = seed(field);
      const d = fract(field).sub(rand.mul(0.68)).sub(0.16);
      return glow(d.x.mul(21)).mul(glow(d.y.mul(7))).mul(smoothstep(0.43, 0.83, rand.y));
    }
    return vec3(0.66, 0.83, 1).mul(energy.add(0.54))
      .mul(streaks(96, 1.48).mul(0.21).add(streaks(42, 2.15).mul(0.14)));
  }

  function impacts(x: F, depth: F) {
    const z = float(1).div(depth.add(0.45));
    const cell = vec2(x.sub(0.5).mul(aspect).mul(z), z).mul(vec2(19, 16));
    const rand = seed(cell);
    const age = fract(t.mul(1.42).add(rand.x.mul(29)));
    const radius = length(fract(cell).sub(rand.mul(0.5)).sub(0.25));
    return glow(radius.sub(age.mul(0.35)).mul(43)).mul(age.oneMinus()).mul(smoothstep(0.04, 0.2, depth));
  }

  function update(motion: StudioMotion) {
    const dive = motion.dive;
    active.value = Number(dive ? !dive.submerged : motion.study.word === 'Storm');
    if (!active.value) return;
    const strike = motion.strike;
    energy.value = strike.charge;
    stroke.value = strike.bolt;
    wind.value = motion.shot ? Math.sin(motion.seconds * 1.2) * 0.5 : motion.wind * 0.64 + motion.lookX * 0.75;
  }
  return { active, energy, sky, rain, impacts, update };
}

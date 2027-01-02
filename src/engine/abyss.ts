import * as THREE from 'three/webgpu';
import {
  Fn, cos, dot, exp, float, floor, fract, length, max, mix, normalView, positionView, pow, sin, smoothstep,
  texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import { framing, pourAt, type StudioMotion } from '@/core/studio';
import { ribbonGeometry } from './sculpture';
import { jelly } from './jelly';
import { lightLeak } from './studioLight';
import { dissolve } from './reflection';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
const glow = (x: F) => exp(x.mul(x).negate());
const pearl = vec3(0.79, 0.98, 1);

export function createAbyss(view: View, lettering: THREE.Texture, noise: THREE.Texture) {
  const { time: t, aspect } = view;
  const span = uniform(new THREE.Vector2());
  const shift = uniform(new THREE.Vector2());
  const word = uniform(new THREE.Vector2());
  const flow = uniform(0);
  const power = uniform(0);
  const zoom = uniform(1);
  const sun = uniform(0.5);
  const opacity = uniform(1);
  const reveal = uniform(1);
  const ascent = uniform(0);
  const line = uniform(-1);
  const passage = uniform(0);
  const noiseAt = (coord: V2) => texture(noise, coord).rg.sub(0.5);

  // The ribs have a sharp, travelling highlight over a softer inner glow.
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 6;
  const geometry = ribbonGeometry('mantle');
  const material = new THREE.NodeMaterial();
  const depth = positionView.z.add(6);
  const height = positionView.y.sub(shift.y.mul(zoom));
  const pulse = sin(t.mul(2.16));
  const comb = cos(height.mul(47).add(depth.mul(16)).add(t.mul(6.48)));
  const flare = pow(normalView.z.clamp(0, 1).oneMinus(), 2.21).add(.121);
  const tint = mix(vec3(.961, .274, .818), vec3(.09, .861, 1), smoothstep(-.64, .29, height.sub(depth.mul(.37))));
  const crest = glow(height.mul(4.5).sub(pulse.mul(1.7))).mul(.46);
  const light = flare.add(smoothstep(.9, 1, comb).mul(.67)).mul(crest.add(.52).add(power.mul(.29)).add(smoothstep(.22, .58, height.negate()).mul(.54)))
    .mul(smoothstep(-.36, .34, depth).mul(.89).add(.11)).mul(ascent.oneMinus()).mul(reveal);
  const emission = tint.mul(view.cutout ? light.add(.077) : light);
  material.fragmentNode = Fn(() => vec4(dissolve(positionView.xy, emission, view.dissolve, vec3(0)), 1))();
  material.transparent = true;
  material.blending = THREE.AdditiveBlending;
  material.depthTest = material.depthWrite = false;
  const mantle = new THREE.Mesh(geometry, material);
  scene.add(mantle);

  // Sample the surface along each light ray. A changing slope gives the
  // shafts a common source even as the sun moves across the surface.
  function shafts(st: V2) {
    const slope = st.x.sub(sun).mul(aspect).div(st.y.add(0.32));
    const light = float(0).toVar();
    for (let i = 0; i < 5; i++) {
      const s = slope.mul(1 - 0.025 * i).add(i * 0.007);
      const broad = noiseAt(vec2(s.mul(0.091), t.mul(0.013))).x;
      const narrow = noiseAt(vec2(s.mul(0.29), t.mul(-0.027))).y;
      light.addAssign(max(broad.add(narrow.mul(0.62)).add(0.17), 0));
    }
    return vec3(0.42, 0.84, 0.91).mul(light.mul(0.19).add(0.11))
      .mul(glow(slope.mul(0.85))).mul(exp(st.y.mul(-2.2)));
  }

  function snow(plane: V2, scale: number, focus: F) {
    const drift = sin(plane.y.mul(6).add(t.mul(0.8))).mul(0.15).add(flow.mul(0.33));
    const cells = plane.mul(scale).add(vec2(drift, t.mul(0.39).sub(focus.mul(5.3)).sub(ascent.mul(5.8))));
    const seed = noiseAt(floor(cells).add(0.5).div(256));
    const grain = noiseAt(floor(cells).add(123.5).div(256));
    const d = length(fract(cells).sub(0.5).add(seed.mul(0.65))).div(grain.x.add(0.62));
    const flake = glow(d.mul(22)).add(glow(d.mul(8)).mul(0.16));
    const bubble = glow(d.sub(0.128).mul(54)).add(glow(d.mul(7)).mul(0.24));
    const glint = sin(t.add(seed.x.mul(237))).mul(0.27).add(0.73);
    return mix(flake, bubble, focus).mul(glint).mul(smoothstep(-0.24, 0.41, grain.y));
  }

  const fragment = Fn(() => {
    const st = uv();
    const world = st.sub(vec2(0.5, CENTRE_Y)).mul(vec2(span.x, span.y.negate())).div(zoom)
      .add(vec2(0, ascent.mul(span.y).mul(0.73)));
    const p = world.sub(shift);
    const plane = st.sub(0.5).mul(vec2(aspect, 1));
    const focus = max(reveal.oneMinus(), ascent);
    const halo = glow(length(plane.add(vec2(flow.mul(0.055), 0.16))).mul(3.8));
    const water = vec3(0.013, 0.034, 0.074).add(vec3(0.014, 0.115, 0.18).mul(halo));
    const radiance = shafts(st).mul(ascent.mul(0.65).add(0.23));
    const polarLight = vec3(0.01, 0.39, 0.24).mul(ascent).mul(exp(st.y.mul(-2.7)));
    const color = water.add(radiance).add(polarLight).toVar();

    const creature = jelly(p.div(max(reveal, 0.001)), t, flow, sun.sub(0.5), power);
    if (view.cutout) return vec4(creature.emission, creature.cover);
    const ripple = vec2(sin(world.y.mul(18).add(t)), cos(world.x.mul(12).sub(t))).mul(0.004);
    const refracted = world.add(ripple).add(creature.lens.mul(reveal));
    const ink = texture(lettering, refracted.div(vec2(word.x, word.y.negate())).add(0.5)).r.mul(opacity);
    const body = mix(color.mul(creature.cover.mul(0.37).oneMinus()), pearl, ink.mul(creature.cover.mul(0.27).oneMinus()))
      .add(creature.emission.div(creature.emission.mul(0.38).add(1)).mul(reveal).mul(ink.mul(0.76).oneMinus()));
    color.assign(mix(color, body, smoothstep(.16, .64, view.dissolve).oneMinus()));

    const particles = snow(plane, 23, focus).mul(0.58).add(snow(plane, 8, focus).mul(0.86));
    color.addAssign(pearl.mul(particles).mul(focus.mul(0.77).add(0.09)));
    // Both passes are live as the lens crosses the surface. Keep a little
    // aerated water on the bright edge of the moving mask.
    const swell = noiseAt(vec2(plane.x.mul(0.036), t.mul(0.038)));
    const foam = noiseAt(plane.mul(vec2(0.39, 0.94)).sub(t.mul(0.14)));
    const boundary = st.y.sub(line).add(swell.x.mul(0.13)).add(foam.y.mul(0.026));
    const mask = smoothstep(-0.021, 0.006, boundary);
    color.addAssign(pearl.mul(glow(boundary.mul(126)).add(glow(boundary.mul(17)).mul(0.47))).mul(foam.x.add(0.83)));
    color.mulAssign(dot(st.sub(0.5), st.sub(0.5)).mul(0.52).oneMinus());
    return vec4(lightLeak(color, st.sub(0.5), aspect, passage), mix(mask, creature.cover, view.matte));
  });

  function update(motion: StudioMotion, width: number, height: number, letterAspect: number) {
    const { seconds, shot, dive, rise } = motion;
    const frame = framing(width, height, shot?.zoom);
    const { spanX, spanY, wordWidth } = frame;
    span.value.set(spanX, spanY);
    word.value.set(Math.min(wordWidth, letterAspect * 0.7), Math.min(0.7, wordWidth / letterAspect));
    reveal.value = dive?.reveal ?? pourAt(seconds, spanY).size;
    ascent.value = rise?.lift ?? 0;
    line.value = rise?.boundary ?? dive?.boundary ?? -1;
    opacity.value = motion.word ? motion.ink * (rise?.title ?? dive?.title ?? 1) : 0;
    zoom.value = frame.cameraScale + motion.passage ** 2 * 4.8;
    passage.value = motion.passage;
    const angle = (shot?.azimuth ?? motion.settings.angle) * Math.PI / 180;
    sun.value = 0.5 + Math.cos(angle) * 0.32;
    flow.value = shot ? shot.pan * 7 : motion.lookX * 0.46 + motion.shiftX * 1.8;
    power.value = shot?.pulse ?? motion.opening;
    shift.value.set(
      (shot?.pan ?? motion.shiftX + motion.lookX * 0.06) + Math.sin(seconds * 0.53) * 0.038,
      (shot ? 0 : motion.shiftY - motion.lookY * 0.04) + Math.sin(seconds * 2.16 - 0.8) * 0.042,
    );
    camera.left = -spanX / 2;
    camera.right = spanX / 2;
    camera.top = CENTRE_Y * spanY;
    camera.bottom = camera.top - spanY;
    camera.updateProjectionMatrix();
    mantle.position.set(shift.value.x, shift.value.y - ascent.value * spanY * .73, 0)
      .multiplyScalar(zoom.value);
    mantle.scale.setScalar(reveal.value * zoom.value * 1.116);
    mantle.morphTargetInfluences![0] = .5 + .5 * Math.sin(seconds * 2.16);
    mantle.rotation.set(.136 * Math.sin(seconds * .57), .63 * Math.sin(seconds * .61 - 1.04) + flow.value * .91,
      .093 * Math.sin(seconds * .6) - flow.value * .215, 'ZXY');
  }
  return {
    fragment, update,
    paint(renderer: THREE.WebGPURenderer) {
      if (reveal.value < .001 || ascent.value >= 1) return;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = clear;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

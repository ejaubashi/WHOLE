import * as THREE from 'three/webgpu';
import {
  Fn, If, clamp, cos, dot, exp, float, fwidth, length, max, mix, normalLocal, normalView, normalize,
  positionLocal, positionView, pow, reflect, screenCoordinate, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { CENTRE_Y, HORIZON } from '@/core/film';
import { framing, pourAt, type StudioMotion } from '@/core/studio';
import { lightLeak } from './lake';
import { createPolarSky } from './polarSky';
import { createStarlight } from './starlight';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
const glow = (x: F) => exp(x.mul(x).negate());
const centre = vec2(0.5, CENTRE_Y);
const pearl = vec3(0.91, 1, 0.99);
const mint = vec3(0.14, 1, 0.74);
const lilac = vec3(0.86, 0.5, 1);

export function createAurora(view: View, panorama: THREE.Texture, lettering: THREE.Texture, noise: THREE.Texture, surface: THREE.Texture) {
  const { time: t, aspect } = view;
  const span = uniform(new THREE.Vector2());
  const word = uniform(new THREE.Vector2());
  const steer = uniform(new THREE.Vector2());
  const light = uniform(new THREE.Vector2());
  const zoom = uniform(1);
  const passage = uniform(0);
  const power = uniform(0);
  const opacity = uniform(1);
  const lift = uniform(0);
  const sky = createPolarSky(view, panorama, noise, steer, power);
  const sparks = createStarlight();

  // A trefoil has a single continuous surface. A wave travels along the
  // tube, changing its thickness as the sculpture turns. Store the depth
  // relative to the lettering plane so the word passes through its loops.
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  camera.position.z = 6;
  const geometry = new THREE.TorusKnotGeometry(0.35, 0.088, 288, 32, 2, 3);
  const material = new THREE.NodeMaterial();
  const swell = sin(uv().x.mul(6 * Math.PI).sub(t.mul(1.35))).mul(0.017);
  material.positionNode = positionLocal.add(normalLocal.mul(swell));
  material.fragmentNode = vec4(normalView, positionView.z.add(6));
  const knot = new THREE.Mesh(geometry, material);
  scene.add(knot);

  function inkAt(p: V2) {
    return texture(lettering, p.div(vec2(word.x, word.y.negate())).add(0.5)).r.mul(opacity);
  }
  const noiseAt = (p: V2) => texture(noise, p).rg.sub(0.5);

  function project() {
    const st = uv().toVar();
    const horizon = zoom.mul(HORIZON - CENTRE_Y).add(CENTRE_Y).add(lift.mul(0.18));
    const depth = st.y.sub(horizon).div(max(0.12, float(1).sub(horizon))).clamp(0, 1).toVar();
    const slope = vec2(0).toVar();
    If(depth.greaterThan(0), () => {
      const z = float(1).div(depth.add(0.12));
      const plane = vec2(st.x.sub(0.5).mul(aspect).mul(z), z);
      const swell = noiseAt(plane.mul(vec2(0.025, 0.097)).add(t.mul(vec2(0.009, -0.015))));
      const ripples = noiseAt(plane.mul(vec2(0.116, 0.55)).sub(t.mul(vec2(0.008, 0.023))));
      const facet = noiseAt(plane.mul(vec2(0.48, 1.43)).add(t.mul(0.028)));
      slope.assign(swell.add(ripples.mul(0.65)).add(facet.mul(0.32)));
      st.y.assign(horizon.sub(depth.mul(0.51)));
      st.addAssign(slope.mul(vec2(0.024, 0.085)).mul(depth.add(0.013)));
    });
    const source = st.sub(centre).sub(vec2(0, lift.mul(0.18))).div(zoom).add(centre);
    return { source, slope, depth };
  }

  const fragment = Fn(() => {
    const { source, slope, depth } = project();
    const world = source.sub(centre).mul(vec2(span.x, span.y.negate()));
    const bg = sky(source);
    const ink = inkAt(world);
    const color = mix(bg, pearl, ink).toVar();
    const g = texture(surface, source) as unknown as THREE.Node<'vec4'>;
    const coverage = smoothstep(0.12, 0.88, length(g.rgb));
    const aa = clamp(fwidth(g.a), 0.002, 0.065);
    If(coverage.greaterThan(0), () => {
      const n = normalize(g.rgb);
      const rim = n.z.clamp(0, 1).oneMinus();
      const ray = reflect(normalize(vec3(world.mul(0.14), -1)), n);
      const spec = max(dot(ray, normalize(vec3(light, 0.65))), 0);
      const phase = n.x.mul(4.3).add(n.y.mul(2.6)).add(g.a.mul(8)).add(t.mul(0.83));
      const tint = cos(phase.add(vec3(0, 2.094, 4.189))).mul(0.5).add(0.5);
      const spectral = mix(mint, lilac, sin(phase).mul(0.5).add(0.5));
      const curve = ray.y.add(ray.x.mul(0.22)).add(sin(ray.z.mul(5).add(t.mul(0.73))).mul(0.18));
      const band = glow(curve.sub(0.23).mul(4.6)).add(glow(curve.add(0.52).mul(10)).mul(0.62));
      const streak = glow(curve.sub(0.45).mul(54)).add(glow(curve.add(0.35).mul(36)));
      const bend = n.xy.mul(n.z).mul(-0.065);
      const letters = vec3(inkAt(world.add(bend.mul(0.94))), inkAt(world.add(bend)), inkAt(world.add(bend.mul(1.06))));
      const sea = mix(vec3(0.018, 0.041, 0.115), bg, 0.42);
      const glass = mix(sea, spectral, band.mul(0.68)).add(tint.mul(0.12))
        .add(letters.mul(0.3)).add(pearl.mul(streak.mul(0.63).add(pow(spec, 72).mul(2.1))))
        .add(spectral.mul(pow(rim, 2)).mul(power.add(0.67)));
      const facing = smoothstep(aa.negate(), aa, g.a);
      const woven = mix(glass, pearl, ink.mul(facing.mul(0.65).oneMinus()));
      color.assign(mix(color, woven, coverage));
    });
    const water = smoothstep(0, 0.003, depth);
    const reflection = color.mul(mix(vec3(0.85, 0.94, 0.98), vec3(0.42, 0.58, 0.69), depth));
    const shine = smoothstep(0.46, 0.88, slope.y).mul(glow(source.x.sub(0.5).mul(6)));
    color.assign(mix(color, reflection.add(slope.y.mul(0.04)).add(mint.mul(shine).mul(0.29)), water));
    const edge = uv().sub(0.5);
    color.mulAssign(dot(edge, edge).mul(0.38).oneMinus());
    color.addAssign(noiseAt(screenCoordinate.xy.div(256)).x.mul(0.018));
    return vec4(lightLeak(color, edge, aspect, passage), 1);
  });

  function update(motion: StudioMotion, width: number, height: number, letterAspect: number) {
    const { seconds, shot, rise } = motion;
    const frame = framing(width, height, shot?.zoom);
    const { spanX, spanY, wordWidth } = frame;
    span.value.set(spanX, spanY);
    word.value.set(Math.min(wordWidth, letterAspect * 0.7), Math.min(0.7, wordWidth / letterAspect));
    opacity.value = motion.ink * (rise?.title ?? 1);
    lift.value = 1 - (rise?.settle ?? 1);
    passage.value = motion.passage;
    zoom.value = frame.cameraScale + motion.passage ** 2 * 4.8 + lift.value * 0.16;
    power.value = shot?.pulse ?? motion.opening;
    const angle = (shot?.azimuth ?? motion.settings.angle) * Math.PI / 180;
    light.value.set(Math.cos(angle), Math.sin(angle));
    const x = shot ? shot.pan * 7 : motion.shiftX * 2.4 + motion.lookX * 0.24;
    const y = shot ? shot.pulse * 0.44 : motion.shiftY * 4 - motion.lookY * 0.16;
    steer.value.set(x, y);
    const size = rise?.unfurl ?? pourAt(seconds, spanY).size;
    camera.left = -spanX / 2;
    camera.right = spanX / 2;
    camera.top = CENTRE_Y * spanY;
    camera.bottom = camera.top - spanY;
    camera.updateProjectionMatrix();
    knot.rotation.set(
      Math.sin(seconds * 0.52) * 0.39 - y * 0.65 - lift.value * 1.7,
      seconds * 0.21 + x * 1.14, 0.45 + seconds * 0.18 + lift.value * 2.4,
    );
    knot.position.set(x * 0.185, y * 0.11 + Math.sin(seconds * 0.94) * 0.024, 0);
    knot.scale.setScalar(Math.max(0.001, size) * Math.min(1, 0.81 + 0.19 * width / height));
    sparks.update(motion);
  }

  return {
    fragment, update,
    render(renderer: THREE.WebGPURenderer) { renderer.render(scene, camera); },
    paint(renderer: THREE.WebGPURenderer) { sparks.render(renderer, camera); },
    dispose() {
      sparks.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

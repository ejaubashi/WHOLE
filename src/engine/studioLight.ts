import * as THREE from 'three/webgpu';
import {
  If, cos, dot, exp, fract, length, mix,
  screenCoordinate, sin, smoothstep, uniform, uv, vec2, vec3,
} from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import { WAVE_LIFE, WAVE_SPEED } from '@/core/kinetic';
import type { framing, StudioMotion } from '@/core/studio';
import { createWeather } from './weather';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
type V3 = THREE.Node<'vec3'>;

const centre = vec2(0.5, CENTRE_Y);
const hash = (p: V2) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189));
const glow = (x: F) => exp(x.mul(x).negate());

export function lightLeak(color: V3, edge: V2, aspect: F, passage: F) {
  const result = color.toVar();
  If(passage.greaterThan(0), () => {
    // Both sides of the edit converge on the same refracted light.
    // Keep the centre bright while the edges retain a spectrum.
    const ray = edge.mul(vec2(aspect, 1));
    const r = length(ray);
    const hue = cos(r.mul(10).add(ray.y.mul(2)).add(vec3(0, 2.1, 4.2)).add(passage.mul(4)));
    const leak = vec3(0.78, 0.82, 0.89).add(hue.mul(0.19)).add(glow(r.mul(3)).mul(0.6));
    result.assign(mix(result, leak, smoothstep(0.38, 0.998, passage)));
  });
  return result;
}

// Two independent, tileable fields for slopes on the water plane.
function slopes() {
  const values = new Uint8Array(256 * 256 * 2);
  let seed = 937;
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    values[i] = seed >>> 24;
  }
  const map = new THREE.DataTexture(values, 256, 256, THREE.RGFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

export function createStudioLight(view: View, lightning: THREE.Texture) {
  const noise = slopes();
  const tracking = uniform(0);
  const weather = createWeather(view, lightning, noise);
  const t = view.time;
  const span = uniform(new THREE.Vector2());
  const gaze = uniform(new THREE.Vector2());
  const solar = uniform(new THREE.Vector2());
  const waves = Array.from({ length: 3 }, () => uniform(new THREE.Vector3()));
  const paper = uniform(new THREE.Vector3());
  const dye = uniform(new THREE.Vector3());
  const night = uniform(0);
  const pink = uniform(0);
  const prism = uniform(0);
  const zoom = uniform(1);
  const passage = uniform(0);
  const fill = uniform(1);
  const shift = uniform(new THREE.Vector2());

  const plane = (st: V2) => st.sub(centre).mul(vec2(span.x, span.y.negate()));

  // Keep the projection shared by the glass, ink and its pool of light.
  function project() {
    const screen = uv().toVar();
    const st = screen.toVar();
    const above = plane(screen);
    const ripple = vec2(0).toVar();
    for (const wave of waves) {
      If(wave.z.greaterThanEqual(0).and(wave.z.lessThan(WAVE_LIFE)), () => {
        const delta = above.sub(wave.xy);
        const radial = length(delta);
        const phase = radial.sub(wave.z.mul(WAVE_SPEED));
        const envelope = glow(phase.mul(4.4)).mul(exp(wave.z.mul(-1.3)));
        ripple.addAssign(delta.div(radial.max(0.001)).mul(envelope).mul(sin(phase.mul(39))));
      });
    }
    st.addAssign(ripple.mul(vec2(0.115, -0.115)).div(span));
    // A rapid move through the lens hides the cut between locations.
    const delta = st.sub(centre);
    const radial = length(delta.mul(vec2(view.aspect, 1)));
    const barrel = radial.mul(radial).mul(passage).mul(0.78);
    const source = centre.add(delta.mul(barrel.add(1)).div(zoom)).add(gaze.mul(0.01)).add(vec2(0, tracking)).toVar();
    return { source, ripple };
  }

  type Projection = ReturnType<typeof project>;

  function background({ source }: Projection) {
    // A seamless infinity cove. A broad, oblique softbox moves with the
    // light while the studio floor stays fixed to the camera.
    const pos = source.sub(centre).mul(vec2(view.aspect.clamp(0.74, 1.82), 1));
    const s = pos.x.add(pos.y.mul(0.7)).sub(solar.x.mul(0.12)).add(gaze.x.mul(0.1));
    const window = glow(s.add(0.32).mul(2.6)).add(glow(s.sub(0.24).mul(3)).mul(0.53));
    const shade = smoothstep(-0.19, 0.35, s).mul(glow(pos.y.add(0.34).mul(2.1)));
    const dark = night.max(weather.active);
    const base = paper.add(window.mul(0.05)).sub(shade.mul(0.087))
      .sub(dye.mul(glow(s.sub(0.5).mul(2.15))).mul(0.085));
    const velvet = paper.add(dye.mul(window.mul(0.064).add(glow(length(pos).mul(3)).mul(0.16))));
    const stage = mix(base, velvet, dark).toVar();

    // A projected caustic. Split a folded loop into spectral bands,
    // tapering the highlights where each branch falls out of focus.
    const floor = plane(source);
    const x = floor.x.sub(shift.x.mul(0.83));
    const y = floor.y.add(0.934).sub(shift.y.mul(0.15));
    const stretch = x.add(solar.x.mul(0.21));
    const contact = glow(x.mul(2.4)).mul(glow(y.mul(16)));
    const ambient = glow(stretch.mul(1.34)).mul(glow(y.mul(5.8)));
    const shadow = contact.mul(0.16).add(ambient.mul(0.18));
    stage.mulAssign(shadow.mul(fill).oneMinus());
    const u = x.add(solar.x.mul(0.63)).add(gaze.x.mul(0.11));
    const v = y.mul(10).add(u.mul(solar.y).mul(0.25));
    const phase = t.mul(0.48).add(solar.x.mul(2.2)).add(gaze.x).add(dye.g.mul(8));
    const wave = v.add(sin(u.mul(4.1).add(phase)).mul(0.38)).add(sin(u.mul(7.2).sub(phase)).mul(0.2));
    const curve = length(vec2(u.mul(1.21), wave.mul(0.91))).sub(0.82);
    const band = glow(curve.mul(4.5));
    const focus = smoothstep(-0.69, 0.65, u.add(wave.mul(0.36))).mul(glow(v.mul(0.7)));
    const hue = cos(curve.mul(14).add(u.mul(3.2)).add(phase).add(vec3(0, 2.094, 4.189))).mul(0.5).add(0.5);
    const hueBias = mix(dye.oneMinus(), dye, dark);
    const spectrum = mix(hueBias, hue, prism.mul(0.62).add(0.15));
    const caustic = band.mul(focus).mul(fill).mul(0.83);
    const glint = glow(curve.add(0.08).mul(18)).add(glow(curve.sub(0.19).mul(11)).mul(0.62));
    const scatter = mix(spectrum.sub(0.52), spectrum, dark).mul(caustic).mul(0.38);
    stage.addAssign(scatter.add(glint.mul(focus).mul(fill).mul(0.155)));
    If(weather.active.greaterThan(0), () => {
      stage.assign(weather.sky(source, centre.add(shift.div(vec2(span.x, span.y.negate()))), stage));
    });
    return stage;
  }

  function finish(color: V3, { ripple }: Projection) {
    const result = color.toVar();
    If(weather.active.mul(weather.energy).greaterThan(0.01), () => {
      result.addAssign(weather.rain(uv()));
    });
    result.addAssign(ripple.x.add(ripple.y).mul(vec3(0.23, 0.12, 0.075)));
    result.assign(lightLeak(result, uv().sub(0.5), view.aspect, passage));
    result.addAssign(hash(screenCoordinate.xy).sub(0.5).mul(0.018));
    return result;
  }

  function update(motion: StudioMotion, frame: ReturnType<typeof framing>, x: number, y: number, size: number) {
    const { study, seconds, shot } = motion;
    weather.update(motion);
    const dive = motion.dive;
    tracking.value = dive?.tracking ?? 0;
    span.value.set(frame.spanX, frame.spanY);
    fill.value = size * (dive?.fragments ?? 1);
    shift.value.set(x, y);
    const orbit = study.word === 'Orbit';
    const bloom = study.word === 'Bloom';
    pink.value = Number(bloom);
    night.value = Number(orbit);
    prism.value = Number(study.word === 'Whole');
    const move = shot?.pan ?? motion.lookX * 0.38;
    gaze.value.set(move, shot ? 0 : motion.lookY * 0.22);
    passage.value = motion.passage;
    zoom.value = frame.cameraScale * (dive?.magnification ?? 1) + Math.pow(motion.passage, 2) * 4.8;
    const angle = ((shot?.azimuth ?? motion.settings.angle) - motion.sunOffset * motion.warm * 80) * Math.PI / 180;
    solar.value.set(Math.cos(angle), Math.sin(angle));
    if (orbit) {
      paper.value.set(0.054, 0.046, 0.054);
      dye.value.set(0.86, 0.5, 0.28);
    } else if (weather.active.value) {
      paper.value.set(0.026, 0.044, 0.092);
      dye.value.set(0.21, 0.53, 1);
    } else if (bloom) {
      paper.value.set(0.96, 0.888, 0.87);
      dye.value.set(0.09, 0.68, 0.56);
    } else if (motion.warm) {
      paper.value.set(0.958, 0.926, 0.851);
      dye.value.set(0.05, 0.42, 0.91);
    } else if (motion.touchMode) {
      paper.value.set(0.842, 0.923, 0.922);
      dye.value.set(0.9, 0.18, 0.22);
    } else {
      paper.value.set(0.927, 0.93, 0.935);
      dye.value.set(0.57, 0.51, 0.18);
    }
    waves.forEach((v, i) => {
      const w = motion.waves[i]!;
      if (shot) v.value.set(Math.sin(2.4 * i) * 0.53, -0.67 + i * 0.39, motion.touchMode ? shot.local - i * 2 - 1 : -1);
      else v.value.set(w.x, w.y, seconds - w.start);
    });
  }
  return { span, waves, plane, project, background, finish, update, night, pink, prism, solar, weather, noise, dispose: () => noise.dispose() };
}

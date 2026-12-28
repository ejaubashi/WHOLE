import * as THREE from 'three/webgpu';
import {
  If, abs, cos, dot, exp, float, floor, fract, length, mix, pow,
  screenCoordinate, sin, smoothstep, texture, uniform, uv, vec2, vec3,
} from 'three/tsl';
import { CENTRE_Y, HORIZON } from '@/core/film';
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

export interface SkyMaps {
  alpine: THREE.Texture;
  clouds: THREE.Texture;
  lightning: THREE.Texture;
}

export function createLake(view: View, maps: SkyMaps) {
  const noise = slopes();
  const tracking = uniform(0);
  const horizon = uniform(HORIZON);
  const weather = createWeather(view, maps.clouds, maps.lightning, noise);
  const t = view.time;
  const span = uniform(new THREE.Vector2());
  const gaze = uniform(new THREE.Vector2());
  const solar = uniform(new THREE.Vector2());
  const waves = Array.from({ length: 3 }, () => uniform(new THREE.Vector3()));
  const grade = uniform(new THREE.Vector3());
  const bias = uniform(new THREE.Vector3());
  const night = uniform(0);
  const gold = uniform(0);
  const pink = uniform(0);
  const pulse = uniform(0);
  const zoom = uniform(1);
  const passage = uniform(0);
  const tilt = uniform(0);
  const fill = uniform(1);
  const shift = uniform(new THREE.Vector2());

  const plane = (st: V2) => st.sub(centre).mul(vec2(span.x, span.y.negate()));
  const noiseAt = (p: V2) => texture(noise, p).rg.sub(0.5);

  // Trace the lake by reflecting the camera ray at the horizon, then offset
  // its slope with two wind directions. All layers share this reflection.
  function project() {
    const screen = uv().toVar();
    const st = screen.toVar();
    const above = plane(screen);
    const ripple = vec2(0).toVar();
    for (const wave of waves) {
      If(wave.z.greaterThanEqual(0).and(wave.z.lessThan(3.2)), () => {
        const delta = above.sub(wave.xy);
        const radial = length(delta);
        const phase = radial.sub(wave.z.mul(1.05));
        const envelope = glow(phase.mul(4.4)).mul(exp(wave.z.mul(-1.3)));
        ripple.addAssign(delta.div(radial.max(0.001)).mul(envelope).mul(sin(phase.mul(39))));
      });
    }
    st.addAssign(ripple.mul(vec2(0.115, -0.115)).div(span));
    const distance = st.y.sub(horizon).div(1 - HORIZON).clamp(0, 1).toVar();
    const slope = vec2(0).toVar();
    If(distance.greaterThan(0), () => {
      const z = float(1).div(distance.add(0.11));
      const water = vec2(st.x.sub(0.5).mul(view.aspect).mul(z), z).toVar();
      const broad = noiseAt(water.mul(vec2(0.037, 0.078)).add(t.mul(vec2(0.008, -0.011))));
      const fine = noiseAt(water.mul(vec2(0.145, 0.41)).add(t.mul(vec2(-0.013, -0.023))));
      const micro = noiseAt(water.mul(vec2(0.43, 0.82)).add(t.mul(vec2(0.021, 0.026))));
      slope.assign(broad.add(fine.mul(0.68)).add(micro.mul(0.33)));
      const rings = length(vec2(above.x.sub(shift.x), distance.sub(0.345).mul(2.2)));
      const wake = sin(rings.mul(69).sub(t.mul(3.4))).mul(exp(rings.mul(-2.2)));
      slope.y.addAssign(wake.mul(0.88));
      slope.mulAssign(weather.active.mul(0.75).add(1));
      st.y.assign(horizon.mul(2).sub(st.y));
      st.addAssign(slope.mul(vec2(0.019, 0.07)).mul(distance.add(0.025)));
    });

    // A rapid move through the lens hides the cut between locations.
    const delta = st.sub(centre);
    const radial = length(delta.mul(vec2(view.aspect, 1)));
    const barrel = radial.mul(radial).mul(passage).mul(0.78);
    const source = centre.add(delta.mul(barrel.add(1)).div(zoom)).add(gaze.mul(0.01)).add(vec2(0, tracking)).toVar();
    return { source, distance, slope, ripple };
  }

  type Projection = ReturnType<typeof project>;

  const plate = (st: V2) => {
    const raw = texture(maps.alpine, st).rgb;
    const graded = raw.mul(grade).add(bias).add(vec3(0.25, 0.012, -0.16).mul(gold).mul(st.y));
    const dusk = pow(raw, vec3(3.2)).mul(vec3(0.058, 0.109, 0.21)).mul(st.y.add(0.24));
    return mix(graded, dusk.add(vec3(0.008, 0.013, 0.04)), night);
  };

  function background({ source }: Projection) {
    const space = source.sub(solar).mul(vec2(view.aspect, 1));
    const coord = vec2(
      source.x.sub(0.5).mul(view.aspect.mul(0.55).clamp(0.5, 0.975)).add(0.5).add(gaze.x.mul(0.022)),
      source.y.mul(0.934 / HORIZON),
    );
    const sky = plate(coord).toVar();
    const radial = length(space);
    const sun = vec3(1, 0.77, 0.45);
    const disc = smoothstep(0.018, 0.02, radial).oneMinus();
    const haze = exp(radial.mul(-6)).mul(gold.add(0.43));
    const flare = glow(space.y.mul(320)).mul(glow(space.x.mul(6)));
    sky.addAssign(sun.mul(haze).add(disc).add(sun.mul(flare).mul(gold.mul(0.5).add(0.16))).mul(night.oneMinus()));
    If(night.greaterThan(0), () => {
      const pt = source.mul(vec2(view.aspect, 1)).mul(136);
      const speck = noiseAt(floor(pt).add(0.5).div(256));
      const star = speck.x.add(0.5);
      const shine = glow(length(fract(pt).sub(0.5).add(speck.yx.mul(0.72))).mul(8));
      const flicker = sin(t.add(star.mul(4567))).mul(0.3).add(0.7);
      sky.addAssign(shine.mul(flicker).mul(smoothstep(0.925, 1, star)).mul(1.5));

      // A short-lived meteor crosses the upper sky, with the trail
      // tapering away along the same trajectory as the head.
      const clock = fract(t.div(6.6)).mul(6.6);
      const offset = vec2(source.x.sub(0.5).mul(view.aspect), source.y.sub(0.185));
      const tail = offset.x.add(clock.sub(4.5).mul(0.59));
      const trail = glow(offset.y.add(offset.x.mul(0.27)).mul(865))
        .mul(glow(tail.mul(8))).mul(smoothstep(-0.006, 0, tail));
      sky.addAssign(vec3(0.82, 0.88, 1).mul(trail).mul(glow(clock.sub(4.5).mul(1.12))));
    });
    If(weather.active.greaterThan(0), () => {
      sky.assign(weather.sky(source, centre.add(shift.div(vec2(span.x, span.y.negate())))));
    });
    return sky;
  }

  function reflectedSky(r: V3) {
    const lookup = vec2(r.x.mul(0.48).add(0.5), float(0.9).sub(abs(r.y).mul(0.77)));
    const reflected = plate(lookup).toVar();
    If(weather.active.greaterThan(0), () => {
      reflected.assign(texture(maps.clouds, lookup).rgb.mul(weather.energy.add(1.4)));
    });
    return reflected.mul(mix(0.62, 1.14, smoothstep(-0.18, 0.14, r.y)));
  }

  function finish(color: V3, coverage: F, { source, slope, distance, ripple }: Projection) {
    const result = color.toVar();
    const p = plane(source).sub(shift);
    // Inclined icy rings pass behind the planet on the far half of the orbit.
    If(night.greaterThan(0), () => {
      const orbit = vec2(dot(p, vec2(cos(tilt), sin(tilt))), dot(p, vec2(sin(tilt).negate(), cos(tilt))));
      const ring = length(orbit.mul(vec2(1, 4.7))).div(fill).toVar();
      const radius = ring.sub(0.95);
      const dust = noiseAt(orbit.mul(vec2(3, 14)).add(t.mul(0.046))).x;
      const striae = sin(ring.mul(250).add(t)).mul(0.25).add(0.75);
      const streak = glow(radius.mul(6.6)).mul(striae).mul(dust.add(0.45));
      const bands = glow(radius.sub(0.22).mul(90)).add(glow(radius.add(0.18).mul(155)));
      const visible = float(1).sub(coverage.mul(smoothstep(-0.015, 0.015, orbit.y)));
      const corona = glow(length(p).div(fill).sub(0.445).mul(8)).mul(coverage.oneMinus());
      result.addAssign(vec3(1, 0.78, 0.53).mul(streak.add(bands.mul(0.55))).mul(visible));
      result.addAssign(vec3(0.97, 0.46, 0.19).mul(corona).mul(0.6));
    });

    If(pink.mul(pulse).greaterThan(0.01), () => {
      // Pollen rises from the open petals. Sample a separate seed in
      // each cell so the drift and glint vary across the flower.
      const cells = p.mul(5.5).sub(vec2(sin(t).mul(0.24), t.mul(0.76)));
      const seed = noiseAt(floor(cells).add(0.5).div(256));
      const d = length(fract(cells).sub(0.5).add(seed.mul(0.79)));
      const pollen = glow(d.mul(29)).add(glow(d.mul(9)).mul(0.3));
      const glint = sin(t.mul(2).add(seed.x.mul(51))).mul(0.44).add(0.56);
      const spread = glow(length(p).sub(0.79).mul(1.6));
      result.addAssign(vec3(1, 0.85, 0.46).mul(pollen).mul(glint).mul(spread).mul(pulse));
    });

    const water = smoothstep(0, 0.005, distance);
    const path = source.x.sub(solar.x).mul(view.aspect).add(slope.x.mul(0.135));
    const spec = glow(path.mul(24)).mul(smoothstep(0.28, 0.65, slope.y)).mul(night.oneMinus()).mul(weather.active.oneMinus());
    const shade = mix(vec3(0.86, 0.92, 0.98), vec3(0.33, 0.44, 0.55), distance);
    const reflection = result.mul(shade).add(slope.y.mul(0.053)).add(vec3(1, 0.85, 0.6).mul(spec));
    result.assign(mix(result, reflection, water));
    If(weather.active.greaterThan(0), () => {
      result.addAssign(weather.rain(uv()));
      result.addAssign(vec3(0.13, 0.23, 0.35).mul(weather.impacts(uv().x, distance)));
    });
    result.addAssign(length(ripple).mul(vec3(0.27, 0.41, 0.56)));
    const edge = uv().sub(0.5);
    result.mulAssign(float(1).sub(dot(edge, edge).mul(0.24)));
    result.assign(lightLeak(result, edge, view.aspect, passage));
    result.addAssign(hash(screenCoordinate.xy).sub(0.5).mul(0.023));
    return result;
  }

  function update(motion: StudioMotion, frame: ReturnType<typeof framing>, x: number, y: number, size: number) {
    const { study, seconds, shot } = motion;
    weather.update(motion);
    const dive = motion.dive;
    tracking.value = dive?.tracking ?? 0;
    horizon.value = dive?.lake ?? HORIZON;
    span.value.set(frame.spanX, frame.spanY);
    fill.value = size;
    shift.value.set(x, y);
    const orbit = study.word === 'Orbit';
    const bloom = study.word === 'Bloom';
    gold.value = motion.warm;
    pink.value = Number(bloom);
    night.value = Number(orbit);
    pulse.value = shot ? (bloom ? shot.bloom : shot.pulse) : motion.opening;
    const move = shot?.pan ?? motion.lookX * 0.38;
    gaze.value.set(move, shot ? 0 : motion.lookY * 0.22);
    tilt.value = shot?.tilt ?? motion.tilt + Math.sin(seconds * 0.48) * 0.085;
    passage.value = motion.passage;
    zoom.value = frame.cameraScale * (dive?.magnification ?? 1) + Math.pow(motion.passage, 2) * 4.8;
    const angle = (shot?.azimuth ?? motion.settings.angle) * Math.PI / 180;
    if (motion.warm) {
      const travel = -Math.cos(angle) * 0.255 + motion.sunOffset * 0.32;
      solar.value.set(0.5 + Math.tanh(travel * 2.4) * 0.47, 0.536 - Math.sin(angle) * 0.13);
    } else {
      solar.value.set(0.5 - Math.cos(angle) * 0.395, 0.605 - Math.sin(angle) * 0.05);
    }
    if (bloom) {
      grade.value.set(1.53, 1.43, 0.92);
      bias.value.set(-0.38, -0.65, -0.045);
    } else if (motion.warm) {
      grade.value.set(1.2, 1.38, 1.31);
      bias.value.set(-0.29, -0.48, -0.52);
    } else if (motion.touchMode) {
      grade.value.set(1.18, 1.03, 0.93);
      bias.value.set(-0.35, -0.045, 0.05);
    } else {
      grade.value.set(1.07, 1.04, 1.02);
      bias.value.set(-0.064, -0.04, -0.026);
    }
    waves.forEach((v, i) => {
      const w = motion.waves[i]!;
      if (shot) v.value.set(Math.sin(2.4 * i) * 0.53, -0.67 + i * 0.39, motion.touchMode ? shot.local - i * 2 - 1 : -1);
      else v.value.set(w.x, w.y, seconds - w.start);
    });
  }
  return { plane, project, background, reflectedSky, finish, update, night, pink, pulse, tilt, weather, noise, dispose: () => noise.dispose() };
}

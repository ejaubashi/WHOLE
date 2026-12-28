import * as THREE from 'three/webgpu';
import {
  Fn, If, clamp, cos, dot, exp, float, fwidth, max, min, mix, normalize, pow,
  reflect, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { framing, pourAt, type StudioMotion } from '@/core/studio';
import { ball, flower, halo } from './forms';
import { createShards } from './shards';
import { createLake, type SkyMaps } from './lake';
import type { Fluid } from './fluid';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
type V3 = THREE.Node<'vec3'>;

const sq = (v: F) => v.mul(v);
const bell = (v: F) => exp(sq(v).negate());
const radius = 0.6;

// The orthographic studio maps a folded sheet of rays into the simulation.
// Differentiate the mapping before tracing, so normals follow the folds even
// on WebGL, where the source is an analytic sphere instead of a density field.
export function createLens(view: View, fluid: Fluid | null, fluidRadius: number, lettering: THREE.Texture, surface: THREE.Texture, maps: SkyMaps) {
  const lake = createLake(view, maps);
  const { weather } = lake;
  const shards = createShards();
  const descent = uniform(0);
  const opacity = uniform(1);
  const word = uniform(new THREE.Vector2());
  const portrait = uniform(0);
  const shift = uniform(new THREE.Vector2());
  const light = uniform(new THREE.Vector2());
  const warm = uniform(0);
  const touchMode = uniform(0);
  const fill = uniform(1);
  const squash = uniform(0);
  const beads = uniform(1);
  const stream = uniform(new THREE.Vector3());
  const t = view.time;

  const surfaceFragment = Fn(() => {
    const p = lake.plane(uv()).toVar();
    const local = p.sub(shift);
    const size = vec2(
      float(1.11).add(squash).sub(touchMode.mul(0.13)),
      float(0.93).sub(squash).sub(touchMode.mul(0.15)),
    ).mul(vec2(float(1).sub(portrait.mul(0.23)), float(1).add(portrait.mul(0.24)))).mul(fill);
    const brush = p.sub(view.pointerOrigin.xy);
    const pressure = exp(dot(brush, brush).mul(-11)).mul(view.pointerStrength);
    const v = local.div(size).add(brush.mul(pressure).mul(1.6)).toVar();
    const x = v.x;
    const y = v.y;
    const a = t.mul(0.48).sub(touchMode.mul(1.7));
    const ax = y.mul(7.5).add(a).sub(0.9);
    const ay = x.mul(7.9).sub(a).add(0.3);
    const twist = x.mul(3.9).sub(y.mul(4.2)).add(a.mul(1.3));
    const u = x.sub(y.mul(0.21)).add(sin(ax).mul(0.081)).add(cos(twist).mul(0.065));
    const w = y.add(sin(ay).mul(0.072)).sub(cos(twist).mul(0.048));
    const q = vec2(u, w).toVar();

    // Explicit partials avoid 2x2 derivative steps in the specular highlights.
    const ripple = x.mul(7.9).add(y.mul(4)).add(sin(ay)).add(a);
    const fold = y.mul(6.7).sub(x.mul(3)).add(cos(ax)).sub(a.mul(1.4));
    const crest = x.mul(14).sub(y.mul(8)).add(a.mul(1.3));
    const dzdx = cos(ripple).mul(cos(ay).add(1)).mul(7.9 * 0.036)
      .add(sin(fold).mul(3 * 0.046)).add(cos(crest).mul(14 * 0.009)).sub(brush.x.mul(pressure).mul(5));
    const dzdy = cos(ripple).mul(4 * 0.036)
      .sub(sin(fold).mul(float(6.7).sub(sin(ax).mul(7.5))).mul(0.046))
      .sub(cos(crest).mul(8 * 0.009)).sub(brush.y.mul(pressure).mul(5));
    const dx = vec3(float(1).sub(sin(twist).mul(3.9 * 0.065)),
      cos(ay).mul(7.9 * 0.072).add(sin(twist).mul(3.9 * 0.048)), dzdx).mul(fill).div(size.x);
    const dy = vec3(cos(ax).mul(7.5 * 0.081).sub(0.21).add(sin(twist).mul(4.2 * 0.065)),
      float(1).sub(sin(twist).mul(4.2 * 0.048)), dzdy).mul(fill).div(size.y);

    // Keep signed squared half-thickness through the resolution change.
    // The zero crossing then survives bilinear filtering at the silhouette.
    const result = vec4(0, 0, 1, -0.002).toVar();
    const trace = (normal: V3, depthSquared: F) => {
      const n = normalize(vec3(dot(normal, dx), dot(normal, dy), normal.z.max(0.001)));
      result.assign(vec4(n, depthSquared.mul(sq(fill))));
    };

    If(weather.active.greaterThan(0), () => {
      result.assign(ball(local.add(vec2(0, descent)), fill.mul(0.13)));
    }).ElseIf(lake.night.greaterThan(0), () => {
      result.assign(ball(local, fill.mul(0.442)));
    }).ElseIf(warm.greaterThan(0), () => {
      result.assign(halo(local, fill, t));
    }).ElseIf(lake.pink.greaterThan(0), () => {
      result.assign(flower(local, fill, t, lake.pulse));
    }).Else(() => {
      if (fluid) {
        const origin = vec3(q.mul(fluidRadius / radius), 2);
        const hit = fluid.sampleRay(origin, vec3(0, 0, -1)) as THREE.Node<'vec4'>;
        If(hit.a.greaterThan(0), () => trace(hit.rgb, sq(hit.a.mul(radius / (2 * fluidRadius)))));
      } else {
        const depth = float(radius * radius).sub(dot(q, q));
        trace(vec3(q, sqrt(max(0, depth))), depth);
      }
    });

    If(touchMode.greaterThan(0), () => {
      // A chain of small lenses separates from the rim in Touch.
      const a = t.mul(0.32);
      for (let i = 0; i < 10; i++) {
        const phase = a.add(i * 2 * Math.PI / 10);
        const position = vec2(cos(phase), sin(phase).mul(0.77))
          .mul(sin(phase.mul(3).sub(t)).mul(0.089).add(0.84).add(lake.pulse.mul(0.1)));
        const bead = ball(local.sub(position), beads.mul(0.038 + 0.011 * (i % 4)));
        If(bead.a.greaterThan(result.a), () => { result.assign(bead); });
      }
    });

    // Round the head and tail of the jet, taper it towards the falling tip,
    // and join its normals smoothly to the receiving surface.
    If(stream.z.greaterThan(0), () => {
      const height = clamp(p.y, stream.x, stream.y);
      const pulse = sin(height.mul(12).sub(t.mul(15))).mul(0.14);
      const jet = vec2(p.x.sub(sin(height.mul(4).sub(t.mul(6))).mul(0.016)), p.y.sub(height));
      const r = stream.z.mul(float(0.71).add(pulse).add(bell(height.sub(stream.x).mul(8)).mul(0.78)));
      const d = sq(r).sub(dot(jet, jet));
      If(d.greaterThan(-0.002), () => {
        const z = sqrt(max(d, 0));
        const blend = smoothstep(0, 0.015, result.a);
        result.assign(vec4(normalize(mix(vec3(jet.x, jet.y.add(pulse.mul(r)), z).div(r), result.xyz, blend)), max(result.a, d)));
      });
    });

    const drop = (cx: number, cy: number, r: number, phase: number) => {
      const offset = vec2(sin(t.mul(0.64).add(phase)), cos(t.mul(0.73).add(phase))).mul(0.024);
      const location = vec2(cx, cy).mul(vec2(float(1).sub(portrait.mul(0.16)), float(1).add(portrait.mul(0.34))));
      const delta = p.sub(location.add(offset).add(shift.mul(0.45)));
      const d = sq(beads.mul(r)).sub(dot(delta, delta));
      If(d.greaterThan(result.a), () => {
        result.assign(vec4(normalize(vec3(delta, sqrt(max(d, 0.000001)))), d));
      });
    };
    If(beads.greaterThan(0.01), () => {
      drop(0.78, 0.46, 0.073, 0);
      drop(0.87, 0.59, 0.023, 1);
      drop(0.53, 0.66, 0.014, 3.2);
      drop(-0.79, -0.39, 0.054, 2.2);
      drop(-0.88, -0.47, 0.018, 2.9);
      drop(-0.57, 0.55, 0.025, 5);
    });
    return result;
  });

  // Letter mask in object space. Sample each wavelength separately under the
  // lens, but keep the typography outside it at native display resolution.
  const inkAt = (p: V2) => {
    const st = p.div(vec2(word.x, word.y.negate())).add(0.5);
    return texture(lettering, st).r.mul(opacity);
  };

  const spectrum = (phase: F) => cos(phase.add(vec3(0, 2.1, 4.2))).mul(0.5).add(0.5);
  const composite = Fn(() => {
    const projection = lake.project();
    const p = lake.plane(projection.source).toVar();
    const bg = lake.background(projection);
    const paper = mix(vec3(0.043, 0.068, 0.104), vec3(0.963, 0.922, 0.82), lake.night);
    const ink = mix(paper, vec3(0.92, 0.965, 1), weather.active);
    const color = mix(bg, ink, inkAt(p)).toVar();
    const g = texture(surface, projection.source) as unknown as THREE.Node<'vec4'>;
    const aa = clamp(fwidth(g.a).mul(0.63), 0.00001, 0.004);
    const coverage = smoothstep(aa.negate(), aa, g.a);
    If(g.a.greaterThan(aa.negate()), () => {
      const n = normalize(g.rgb.add(vec3(0, 0, 1e-5))).toVar();
      const depth = sqrt(max(0, g.a)).mul(2);
      const facing = clamp(n.z, 0, 1);
      const rim = facing.oneMinus();
      const ray = normalize(vec3(p.mul(0.14), -1));
      const r = reflect(ray, n).toVar();
      const sun = normalize(vec3(light, 0.56));
      const along = dot(r.xy, light);
      const side = r.x.mul(light.y).sub(r.y.mul(light.x));
      const edge = pow(rim, 2);
      const amount = min(word.y.mul(0.145), 0.083);
      const bend = n.xy.mul(depth.mul(amount).negate());
      const refraction = p.add(bend);
      const split = bend.mul(float(0.064).add(edge.mul(0.29)));
      const mask = vec3(inkAt(refraction.sub(split)), inkAt(refraction), inkAt(refraction.add(split)));
      const beyond = lake.reflectedSky(r);
      const through = mix(mix(bg, beyond, rim.mul(0.67).add(0.18)), ink, mask);

      const phase = n.x.mul(2.4).sub(n.y.mul(2.7)).add(depth.mul(3)).add(1.7)
        .add(warm.mul(2.3)).sub(touchMode.mul(1.7)).add(light.x);
      const tint = spectrum(phase);
      const cold = mix(vec3(0.4, 0.7, 1), vec3(0.19, 0.98, 0.94), touchMode);
      const body = mix(mix(cold, vec3(1, 0.61, 0.25), warm), vec3(1, 0.45, 0.75), lake.pink);
      const glass = through.mul(mix(body, vec3(1), facing.mul(0.87))).toVar();
      glass.subAssign(tint.oneMinus().mul(rim.mul(0.16)).mul(through));
      glass.addAssign(tint.mul(0.05).mul(depth));

      // Reflections of the white cyclorama, dark flags, a bank of strip lights
      // and the small, very bright disc of the sun.
      const sweep = r.z.add(side.mul(0.18)).add(sin(along.mul(5)).mul(0.13));
      const contour = sweep.add(sin(p.x.mul(7).sub(p.y.mul(3)).add(t.mul(0.25))).mul(0.27));
      const flags = bell(sweep.add(0.44).mul(13)).mul(0.78).add(bell(sweep.add(0.76).mul(45)).mul(0.85));
      const film = mix(body, spectrum(phase.add(rim.mul(10)).add(along.mul(2))), 0.56);
      const mirror = mix(vec3(0.12, 0.16, 0.24), vec3(1), smoothstep(-0.95, 0.68, along)).mul(0.74)
        .add(film.mul(0.37)).mul(flags.oneMinus());
      glass.assign(mix(glass, mirror, smoothstep(0.04, 0.86, rim)));
      const band = sweep.add(0.29).add(side.mul(0.34));
      glass.subAssign(film.oneMinus().mul(bell(band.mul(6))).mul(0.38));
      glass.addAssign(film.mul(bell(band.add(0.14).mul(16))).mul(0.62));
      // A secondary, inverted image near the critical angle carries the
      // silhouettes into the rim. Dispersive fringes follow the same fold.
      const internal = inkAt(p.sub(n.xy.mul(depth).mul(0.63)));
      const arc = contour.add(0.32);
      const flash = bell(arc.mul(8)).mul(smoothstep(-0.78, 0.39, side));
      glass.mulAssign(float(1).sub(internal.mul(bell(sweep.add(0.56).mul(5))).mul(0.68)));
      glass.addAssign(vec3(1, 0.66, 0.36).mul(flash).mul(0.54));
      glass.subAssign(vec3(0, 0.24, 0.58).mul(bell(arc.sub(0.13).mul(11))).mul(smoothstep(-0.7, 0.75, side)));
      const box = smoothstep(0.79, 0.84, along).mul(smoothstep(-0.24, -0.2, sweep));
      const line = bell(sweep.add(0.59).mul(54)).add(bell(sweep.add(0.94).mul(85)));
      const sparkle = pow(max(dot(r, sun), 0), 475);
      const window = bell(along.sub(0.65).sub(r.z.mul(0.22)).mul(40)).mul(smoothstep(0.2, 0.52, side));
      const kick = bell(arc.add(0.39).mul(27)).mul(smoothstep(0.18, 0.75, side));
      glass.addAssign(vec3(1, 0.88, 0.85).mul(window.add(kick).mul(0.88)));
      glass.addAssign(box.mul(0.34).add(line.mul(0.56)).add(sparkle.mul(2.8)));
      glass.assign(mix(glass, vec3(0.06, 0.08, 0.13), pow(rim, 7).mul(0.98)));
      If(weather.active.greaterThan(0), () => {
        const base = mix(bg.mul(0.56), beyond, rim.mul(0.4).add(0.29)).mul(vec3(0.73, 0.88, 1));
        const crystal = mix(base, ink, mask.mul(0.84));
        const bevel = smoothstep(0.004, 0.016, g.a).oneMinus();
        const glint = bell(along.sub(0.45).mul(13)).mul(0.16).add(pow(max(dot(r, sun), 0), 44));
        const sparkle = bevel.mul(0.43).add(pow(rim, 6)).add(glint).mul(weather.energy.add(0.94));
        glass.assign(crystal.add(mix(vec3(0.67, 0.82, 1), tint, 0.35).mul(sparkle)));
      });
      const polar = normalize(n.xy.add(vec2(0.00001)));
      const fire = pow(max(dot(polar, normalize(light)), 0), 9);
      const eclipse = vec3(0.006, 0.01, 0.027).add(beyond.mul(0.12))
        .add(mask.mul(vec3(0.44, 0.34, 0.23)).mul(facing))
        .add(vec3(1, 0.61, 0.29).mul(pow(rim, 1.8)).mul(fire.mul(6).add(1.3)));
      const planet = lake.night.mul(smoothstep(0.05, 0.13, depth));
      color.assign(mix(color, mix(glass, eclipse, planet), coverage));
    });
    return vec4(lake.finish(color, coverage, projection), 1);
  });

  function update(motion: StudioMotion, width: number, height: number, letterAspect: number) {
    const shot = motion.shot;
    const frame = framing(width, height, shot?.zoom);
    const { spanX, spanY, wordWidth } = frame;
    const pour = pourAt(motion.seconds, spanY);
    const angle = ((shot?.azimuth ?? motion.settings.angle) - motion.sunOffset * motion.warm * 80) * Math.PI / 180;
    light.value.set(Math.cos(angle), Math.sin(angle));
    portrait.value = Math.max(0, Math.min(1, (spanY - spanX) * 0.85));
    const dive = motion.dive;
    opacity.value = motion.ink * (dive?.title ?? 1);
    descent.value = (dive?.tracking ?? 0) * spanY;
    word.value.set(Math.min(wordWidth, letterAspect * 0.7), Math.min(0.7, wordWidth / letterAspect));
    const x = shot ? shot.pan : motion.shiftX + motion.lookX * 0.023;
    const y = (shot ? 0 : motion.shiftY) + Math.sin(motion.seconds * 0.73) * 0.023;
    shift.value.set(x, y);
    lake.update(motion, frame, x, y, pour.size);
    warm.value = motion.warm;
    touchMode.value = motion.touchMode;
    fill.value = pour.size;
    squash.value = pour.squash;
    stream.value.set(pour.head, pour.tail, pour.stream);
    const fragments = dive?.fragments ?? 1;
    beads.value = pour.beads * fragments;
    if (motion.study.word === 'Storm' && fragments > 0) shards.update(motion, frame, x, y, pour.size * fragments);
  }

  return {
    fragment: surfaceFragment, composite, update, shards, noise: lake.noise,
    dispose() {
      lake.dispose();
      shards.dispose();
    },
  };
}

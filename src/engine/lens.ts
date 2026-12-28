import * as THREE from 'three/webgpu';
import {
  Fn, If, clamp, cos, dot, exp, float, fwidth, length, max, mix, normalize, pow,
  reflect, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { framing, pourAt, type StudioMotion } from '@/core/studio';
import { createSculpture } from './sculpture';
import { createShards } from './shards';
import { createStudioLight } from './studioLight';
import type { Fluid } from './fluid';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
type V3 = THREE.Node<'vec3'>;

const sq = (v: F) => v.mul(v);
const bell = (v: F) => exp(sq(v).negate());
const radius = 0.6;

function ball(point: V2, radius: F) {
  const d = sq(radius).sub(dot(point, point));
  return vec4(normalize(vec3(point, sqrt(max(d, 1e-8)))), d);
}

export function createLens(view: View, fluid: Fluid | null, fluidRadius: number, lettering: THREE.Texture, surface: THREE.Texture, lightning: THREE.Texture) {
  const studio = createStudioLight(view, lightning);
  const sculpture = createSculpture();
  const { weather, solar: light } = studio;
  const shards = createShards();
  const descent = uniform(0);
  const opacity = uniform(1);
  const word = uniform(new THREE.Vector2());
  const portrait = uniform(0);
  const shift = uniform(new THREE.Vector2());
  const warm = uniform(0);
  const touchMode = uniform(0);
  const fill = uniform(1);
  const squash = uniform(0);
  const beads = uniform(1);
  const stream = uniform(new THREE.Vector3());
  const t = view.time;

  const surfaceFragment = Fn(() => {
    const p = studio.plane(uv()).toVar();
    const local = p.sub(shift);
    // A satellite of live liquid in Whole becomes the core of Touch.
    const size = vec2(squash.add(1), squash.oneMinus()).mul(touchMode.mul(0.27).add(0.173)).mul(fill);
    const orbit = vec2(cos(t.mul(0.48)).mul(0.065).add(0.745), sin(t.mul(0.7)).mul(0.056).add(0.52));
    const offset = orbit.mul(touchMode.oneMinus()).mul(beads);
    const brush = p.sub(view.pointerOrigin.xy);
    const pressure = exp(dot(brush, brush).mul(-11)).mul(view.pointerStrength);
    const v = local.sub(offset).div(size).add(brush.mul(pressure).mul(1.6)).toVar();
    const x = v.x;
    const y = v.y;
    const a = t.mul(0.48).sub(touchMode.mul(1.7));
    const ax = y.mul(7.5).add(a);
    const ay = x.mul(7.9).sub(a);
    const q = vec2(x.add(sin(ax).mul(0.03)), y.add(sin(ay).mul(0.036))).toVar();
    const dx = vec3(1, cos(ay).mul(7.9 * 0.036), brush.x.mul(pressure).mul(-3));
    const dy = vec3(cos(ax).mul(7.5 * 0.03), 1, brush.y.mul(pressure).mul(-3));
    const result = vec4(0, 0, 1, -0.002).toVar();
    const trace = (normal: V3, depthSquared: F) => {
      const n = normalize(vec3(dot(normal, dx), dot(normal, dy), normal.z.max(0.001)));
      result.assign(vec4(n, depthSquared.mul(sq(fill))));
    };

    If(weather.active.greaterThan(0), () => {
      result.assign(ball(local.add(vec2(0, descent)), fill.mul(0.13)));
    }).ElseIf(studio.night.greaterThan(0), () => {
      result.assign(ball(local, fill.mul(0.32)));
    }).ElseIf(warm.greaterThan(0), () => {
      result.assign(ball(local, fill.mul(0.128)));
    }).ElseIf(studio.pink.greaterThan(0), () => {
      result.assign(ball(local, fill.mul(0.142)));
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
      drop(-0.774, -0.45, 0.055, 2.2);
      drop(-0.877, -0.53, 0.017, 2.9);
    });
    // Clear empty normals so filtered length also carries edge coverage
    // when the mesh pass and the analytic pass share the same target.
    const aa = clamp(fwidth(result.a).mul(0.55), 0.000002, 0.002);
    return vec4(result.rgb.mul(smoothstep(aa.negate(), aa, result.a)), max(0, result.a));
  });

  // Letter mask in object space. Sample each wavelength separately under the
  // lens, but keep the typography outside it at native display resolution.
  const inkAt = (p: V2) => {
    const st = p.div(vec2(word.x, word.y.negate())).add(0.5);
    return texture(lettering, st).r.mul(opacity);
  };

  const spectrum = (phase: F) => cos(phase.add(vec3(0, 2.1, 4.2))).mul(0.5).add(0.5);
  const composite = Fn(() => {
    const projection = studio.project();
    const p = studio.plane(projection.source).toVar();
    const bg = studio.background(projection);
    const ink = mix(vec3(0.041, 0.052, 0.075), vec3(0.976, 0.953, 0.918), max(studio.night, weather.active));
    const letters = inkAt(p);
    const color = mix(bg, ink, letters).toVar();
    const g = texture(surface, projection.source) as unknown as THREE.Node<'vec4'>;
    const coverage = smoothstep(0.06, 0.94, length(g.rgb));
    If(coverage.greaterThan(0), () => {
      const n = normalize(g.rgb).toVar();
      const depth = g.a.div(length(g.rgb).max(0.01));
      const mesh = smoothstep(0.6, 1, depth);
      const facing = clamp(n.z, 0, 1);
      const rim = facing.oneMinus();
      const ray = normalize(vec3(p.mul(0.12), -1));
      const r = reflect(ray, n).toVar();
      const sun = normalize(vec3(light, 0.56));
      const along = dot(r.xy, light);
      const side = r.x.mul(light.y).sub(r.y.mul(light.x));
      const bend = n.xy.mul(facing.mul(-0.115));
      const mask = vec3(inkAt(p.add(bend.mul(0.91))), inkAt(p.add(bend)), inkAt(p.add(bend.mul(1.09))));
      const clear = mix(bg, ink, mask);
      const phase = n.x.mul(2.4).sub(n.y.mul(2.7)).add(facing.mul(3)).add(1.7).add(light.x);
      const tint = spectrum(phase.add(rim.mul(8)).add(along.mul(2)));
      const cold = mix(vec3(0.067, 0.202, 0.985), vec3(0.05, 0.72, 0.71), touchMode);
      const metal = mix(cold, vec3(1, 0.55, 0.13), max(warm, studio.night));
      const body = mix(metal, vec3(0.98, 0.28, 0.52), studio.pink);

      // Two flags and a strip of light reflected across the rolled section.
      const sweep = r.z.add(side.mul(0.31)).add(sin(along.mul(4.3)).mul(0.16));
      const arc = sweep.add(sin(p.x.mul(5).sub(p.y.mul(3)).add(t.mul(0.33))).mul(0.23));
      const accent = mix(body, tint, 0.16);
      const shade = smoothstep(-0.82, 0.65, along.add(side.mul(0.46)));
      const steel = mix(vec3(0.044, 0.064, 0.12), vec3(0.98, 0.99, 1), shade);
      const mirror = mix(steel, accent, bell(arc.add(0.13).mul(1.95)).mul(0.92))
        .add(accent.mul(0.12)).toVar();
      const flags = bell(sweep.add(0.47).mul(11)).add(bell(sweep.add(0.77).mul(37)));
      mirror.mulAssign(flags.mul(0.94).oneMinus());
      const transmission = smoothstep(0.45, 0.98, facing).mul(0.68).add(0.06);
      const glass = mix(mirror, clear.mul(mix(body, vec3(1), 0.82)), transmission).toVar();
      const flame = bell(arc.add(0.34).mul(12)).mul(smoothstep(-0.05, 0.76, side));
      glass.addAssign(vec3(1, 0.55, 0.22).mul(flame).mul(0.93));
      glass.addAssign(tint.mul(bell(arc.add(0.59).mul(8))).mul(0.46));
      const box = smoothstep(0.74, 0.85, along).mul(smoothstep(-0.29, -0.21, sweep));
      const line = bell(sweep.add(0.59).mul(54)).add(bell(sweep.add(0.94).mul(82)));
      const sparkle = pow(max(dot(r, sun), 0), 285);
      const window = bell(along.sub(0.65).sub(r.z.mul(0.22)).mul(40)).mul(smoothstep(0.2, 0.52, side));
      glass.addAssign(box.mul(0.45).add(line.mul(0.78)).add(sparkle.mul(2.8)).add(window.mul(0.8)));
      glass.assign(mix(glass, vec3(0.037, 0.052, 0.105), pow(rim, 7)));

      If(weather.active.greaterThan(0), () => {
        const bevel = smoothstep(0.004, 0.016, g.a).oneMinus();
        const glint = bell(along.sub(0.45).mul(13)).mul(0.16).add(pow(max(dot(r, sun), 0), 44));
        const sparkle = bevel.mul(0.43).add(pow(rim, 6)).add(glint).mul(weather.energy.add(0.94));
        glass.assign(mix(glass, clear, 0.63).add(mix(vec3(0.67, 0.82, 1), tint, 0.35).mul(sparkle)));
      });
      // The title runs through the sculpture. Rear folds disappear under
      // solid ink while nearer folds refract each colour independently.
      const behind = smoothstep(1.975, 2.025, depth).oneMinus().mul(mesh);
      const legibility = mix(behind, float(1), studio.pink.mul(0.59).add(weather.active.mul(0.25)));
      glass.assign(mix(glass, ink, letters.mul(legibility)));
      If(studio.night.greaterThan(0), () => {
        // A rear arc passes behind the sphere. Recover the planet normal
        // analytically even where the ring has overwritten the first pass.
        const disc = p.sub(shift).div(fill.mul(0.32));
        const planet = sqrt(max(0, dot(disc, disc).oneMinus()));
        const fire = pow(max(dot(normalize(disc.add(vec2(0.00001))), light), 0), 9);
        const eclipse = vec3(0.025, 0.021, 0.038)
          .add(letters.mul(vec3(0.63, 0.52, 0.35)).mul(planet))
          .add(vec3(1, 0.61, 0.29).mul(pow(planet.oneMinus(), 1.8)).mul(fire.mul(6).add(1.3)));
        const inside = smoothstep(0.98, 1.01, length(disc)).oneMinus();
        glass.assign(mix(glass, eclipse, inside.mul(smoothstep(1.99, 2.01, depth).oneMinus())));
      });
      color.assign(mix(color, glass, coverage));
    });
    return vec4(studio.finish(color, projection), 1);
  });

  function update(motion: StudioMotion, width: number, height: number, letterAspect: number) {
    const shot = motion.shot;
    const frame = framing(width, height, shot?.zoom);
    const { spanX, spanY, wordWidth } = frame;
    const pour = pourAt(motion.seconds, spanY);
    portrait.value = Math.max(0, Math.min(1, (spanY - spanX) * 0.85));
    const dive = motion.dive;
    opacity.value = motion.ink * (dive?.title ?? 1);
    descent.value = (dive?.tracking ?? 0) * spanY;
    word.value.set(Math.min(wordWidth, letterAspect * 0.7), Math.min(0.7, wordWidth / letterAspect));
    const x = shot ? shot.pan : motion.shiftX + motion.lookX * 0.023;
    const y = (shot ? 0 : motion.shiftY) + Math.sin(motion.seconds * 0.73) * 0.023;
    shift.value.set(x, y);
    studio.update(motion, frame, x, y, pour.size);
    sculpture.update(motion, frame, x, y, pour.size, pour.squash);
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
    fragment: surfaceFragment, composite, update, shards, sculpture, noise: studio.noise,
    dispose() {
      studio.dispose();
      sculpture.dispose();
      shards.dispose();
    },
  };
}

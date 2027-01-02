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
import { dissolve } from './reflection';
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
  const sculpture = createSculpture(studio.waves);
  const { weather, solar: light } = studio;
  const shards = createShards();
  const descent = uniform(0);
  const opacity = uniform(1);
  const word = uniform(new THREE.Vector2());
  const portrait = uniform(0);
  const shift = uniform(new THREE.Vector2());
  const warm = uniform(0);
  const touchMode = uniform(0);
  const alignment = uniform(0);
  const fill = uniform(1);
  const squash = uniform(0);
  const beads = uniform(1);
  const stream = uniform(new THREE.Vector3());
  const t = view.time;

  const surfaceFragment = Fn(() => {
    const p = studio.plane(uv()).toVar();
    const local = p.sub(shift);
    // A satellite of live liquid in Whole becomes the core of Touch.
    const size = vec2(squash.add(1), squash.oneMinus()).mul(touchMode.mul(.117).add(.144)).mul(fill);
    const orbit = vec2(cos(t.mul(0.48)).mul(0.065).add(.856), sin(t.mul(0.7)).mul(0.056).add(.57));
    const offset = orbit.mul(touchMode.oneMinus()).mul(beads).add(vec2(0, sin(t.mul(2.62)).mul(.082)).mul(touchMode).mul(fill));
    const brush = p.sub(view.pointerOrigin.xy);
    const pressure = exp(dot(brush, brush).mul(-11)).mul(view.pointerStrength);
    const v = local.sub(offset).div(size).add(brush.mul(pressure).mul(1.6)).toVar();
    const x = v.x;
    const y = v.y;
    const a = t.mul(0.48).sub(touchMode.mul(1.7));
    const ax = y.mul(7.5).add(a);
    const ay = x.mul(7.9).sub(a);
    const q = vec2(x.add(sin(ax).mul(0.017)), y.add(sin(ay).mul(.018))).toVar();
    const dx = vec3(1, cos(ay).mul(7.9 * .018), brush.x.mul(pressure).mul(-3));
    const dy = vec3(cos(ax).mul(7.5 * .017), 1, brush.y.mul(pressure).mul(-3));
    const result = vec4(0, 0, 1, -0.002).toVar();
    const trace = (normal: V3, depthSquared: F) => {
      const n = normalize(vec3(dot(normal, dx), dot(normal, dy), normal.z.max(0.001)));
      result.assign(vec4(n, depthSquared.mul(sq(fill))));
    };

    If(weather.active.greaterThan(0), () => {
      result.assign(ball(local.add(vec2(0, descent)), fill.mul(.167)));
    }).ElseIf(studio.night.greaterThan(0), () => {
      result.assign(ball(local, fill.mul(.369)));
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
    If(beads.greaterThan(0.01).and(studio.prism.greaterThan(0)), () => {
      drop(-.844, -.475, .048, 2.2);
      drop(-.936, -.52, .015, 2.9);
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
    // Retain the environment inside the glass. Outside it, the cutout
    // uses transparent black so even subpixel edges are premultiplied.
    const color = (view.cutout ? vec3(0) : mix(bg, ink, letters)).toVar();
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
      // Probe the surface toward the light. Nearby folds cast tight shadows
      // while more distant ridges give the glass a soft penumbra.
      const towards = vec2(light.x, light.y.negate()).div(studio.span);
      const shadeAt = (distance: number) => {
        const sample = texture(surface, projection.source.add(towards.mul(distance)));
        return smoothstep(distance * .6, distance * 3 + .024, sample.a.sub(depth));
      };
      const shade = shadeAt(.009).mul(.44).add(shadeAt(.026).mul(.34)).add(shadeAt(.063).mul(.22)).mul(mesh);
      const z = depth.sub(2).mul(mesh);
      const facingLight = dot(n, sun);
      const slope = facingLight.mul(.38).add(z.mul(.59)).add(.49).sub(shade.mul(.36));
      const pool = smoothstep(-.095, .9, slope);
      const pearl = mix(vec3(.188, .885, .98), vec3(.94, .623, .947), smoothstep(-.46, .74, side.add(z)));
      const cold = mix(vec3(.042, .036, .664), vec3(.004, .439, .792), touchMode);
      const metal = mix(cold, mix(vec3(1, .315, .028), vec3(.828, .22, .06), studio.night), max(warm, studio.night));
      const body = mix(metal, vec3(.946, .052, .26), studio.pink);
      const core = mix(vec3(.011, .018, .075), body, pool.mul(.82).add(.032));
      const opal = mix(vec3(.983, .384, .802), vec3(1, .874, .651), smoothstep(-.4, .45, side));
      const milk = mix(mix(pearl, vec3(.45, .99, .826), touchMode), opal, studio.pink);
      const high = mix(milk, vec3(1, .952, .731), max(warm, studio.night));
      const diffuse = mix(core, high, smoothstep(.44, 1.08, slope).mul(.96));
      const phase = n.x.mul(2.4).sub(n.y.mul(2.7)).add(facing.mul(3)).add(1.7).add(light.x);
      const tint = spectrum(phase.add(rim.mul(5)).add(along.mul(2)));
      const sweep = r.z.add(side.mul(.36)).add(sin(along.mul(4.3)).mul(.14));
      const arc = sweep.add(sin(p.x.mul(5).sub(p.y.mul(3)).add(t.mul(.33))).mul(.18));
      const transmission = smoothstep(.22, 1, facing).mul(.15).mul(shade.oneMinus());
      const glass = mix(diffuse, clear.mul(mix(body, vec3(1), .84)), transmission).toVar();
      glass.addAssign(tint.mul(bell(arc.add(.18).mul(2.3))).mul(.104));
      const stripe = bell(sweep.add(.39).mul(7)).add(bell(sweep.add(.66).mul(20)));
      glass.mulAssign(stripe.mul(.53).oneMinus());
      const window = bell(along.sub(.44).sub(r.z.mul(.22)).mul(6.5)).mul(smoothstep(-.3, .65, side));
      const gleam = bell(arc.sub(.13).mul(6)).mul(smoothstep(-.45, .71, along));
      const flare = bell(arc.add(.52).mul(12)).mul(smoothstep(-.06,.81, side));
      glass.addAssign(vec3(1,.57,.26).mul(flare).mul(.8));
      glass.addAssign(high.mul(window.mul(.29).add(gleam.mul(.57))));
      glass.mulAssign(shade.mul(.6).oneMinus());
      If(touchMode.greaterThan(0), () => {
        const height = p.y.sub(shift.y).sub(z.mul(.41));
        const water = smoothstep(-.66, .72, height);
        glass.mulAssign(mix(vec3(.44, .54, .77), vec3(1), water));
        glass.addAssign(vec3(.24, .93, 1).mul(bell(height.sub(.149).mul(13))).mul(.146));
      });
      const line = bell(sweep.add(.59).mul(31)).add(bell(sweep.sub(.42).mul(43)));
      const sparkle = pow(max(dot(r, sun), 0), 123);
      glass.addAssign(line.mul(.23).add(sparkle.mul(1.65)).mul(shade.mul(.8).oneMinus()));
      glass.assign(mix(glass, high, pow(rim, 2.8).mul(.67)));
      glass.assign(mix(glass, vec3(.018,.012,.056), pow(rim, 9.5)));

      If(studio.prism.greaterThan(0), () => {
        const reflection = side.sub(along.mul(.39)).add(z.mul(.69)).sub(.21);
        const sheen = bell(reflection.mul(4.4)).add(bell(reflection.sub(.12).mul(39)).mul(.63));
        glass.addAssign(pearl.mul(sheen).mul(.48).mul(shade.oneMinus()));
        glass.mulAssign(bell(reflection.add(.46).mul(7)).mul(.39).oneMinus());
      });

      // The central light reflects in the two facing stacks of lenses.
      If(warm.greaterThan(0), () => {
        const d = length(p.sub(shift)).div(fill);
        const heat = bell(d.mul(2.84)).mul(mesh.mul(.16).add(.29));
        const copper = smoothstep(-.76, .72, z.add(side.mul(.43)));
        glass.mulAssign(mix(vec3(.86, .51, .42), vec3(.99, .933, .747), copper));
        glass.addAssign(vec3(1, .553, .149).mul(heat));
        glass.addAssign(vec3(1, .89, .512).mul(bell(d.mul(12)).mul(.73)));
      });

      // A sliver of light crosses the ridges as the mark forms, and
      // travels back the other way on release.
      If(alignment.greaterThan(0).and(alignment.lessThan(1)), () => {
        const path = p.x.add(p.y.mul(.37)).add(z.mul(.29)).sub(alignment.sub(.5).mul(2.6));
        const gleam = bell(path.mul(9)).add(bell(path.mul(34)).mul(1.6));
        glass.addAssign(high.mul(gleam).mul(.18).mul(rim.add(.4)).mul(shade.oneMinus()).mul(mesh));
      });

      If(weather.active.greaterThan(0), () => {
        const bevel = smoothstep(0.004, 0.016, g.a).oneMinus();
        const glint = bell(along.sub(0.45).mul(13)).mul(0.16).add(pow(max(dot(r, sun), 0), 44));
        const sparkle = bevel.mul(0.43).add(pow(rim, 6)).add(glint).mul(weather.energy.add(0.94));
        const auric = mix(vec3(.057, .92, 1), vec3(.867, .34, 1), smoothstep(-.68, .68, side));
        const ice = mix(glass, clear, .52).add(auric.mul(bell(sweep.mul(3))).mul(.29));
        glass.assign(ice.add(mix(vec3(.74, .91, 1), auric, .38).mul(sparkle)));
      });
      // The title runs through the sculpture. Rear folds disappear under
      // solid ink while nearer folds refract each colour independently.
      const behind = smoothstep(2.02, 2.133, depth).oneMinus().mul(mesh);
      const legibility = mix(behind, float(1), float(.45).add(studio.pink.mul(.08)));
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
        const corona = bell(planet.sub(.38).mul(48)).add(bell(planet.sub(.49).mul(57)).mul(.38));
        const glimmer = vec3(1, .58, .34).mul(corona).mul(fire.add(.48));
        const inside = smoothstep(0.98, 1.01, length(disc)).oneMinus();
        glass.assign(mix(glass, eclipse.add(glimmer), inside.mul(smoothstep(1.99, 2.01, depth).oneMinus())));
      });
      color.assign(mix(color, dissolve(p, glass, view.dissolve, color), coverage));
    });
    if (view.cutout) return vec4(color, coverage);
    return vec4(studio.finish(color, projection), mix(1, coverage, view.matte));
  });

  function update(motion: StudioMotion, width: number, height: number, letterAspect: number) {
    const shot = motion.shot;
    const frame = framing(width, height, shot?.zoom);
    const { spanX, spanY, wordWidth } = frame;
    const pour = pourAt(motion.seconds, spanY);
    portrait.value = Math.max(0, Math.min(1, (spanY - spanX) * 0.85));
    const dive = motion.dive;
    opacity.value = motion.word ? motion.ink * (dive?.title ?? 1) : 0;
    descent.value = (dive?.tracking ?? 0) * spanY;
    word.value.set(Math.min(wordWidth, letterAspect * 0.7), Math.min(0.7, wordWidth / letterAspect));
    const x = shot ? shot.pan : motion.shiftX + motion.lookX * 0.023;
    const y = (shot ? 0 : motion.shiftY) + Math.sin(motion.seconds * 0.73) * 0.023;
    shift.value.set(x, y);
    studio.update(motion, frame, x, y, pour.size);
    sculpture.update(motion, frame, x, y, pour.size, pour.squash);
    warm.value = motion.warm;
    touchMode.value = motion.touchMode;
    alignment.value = motion.study.word === 'Whole' ? shot?.pulse ?? motion.opening : 0;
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

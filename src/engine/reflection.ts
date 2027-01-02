import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, cos, exp, floor as cell, fract, length, max, mix, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { CENTRE_Y } from '@/core/film';
import { reflectionFrame, type Reflection } from '@/core/reflection';
import type { View } from './view';

type F = THREE.Node<'float'>;
type V2 = THREE.Node<'vec2'>;
type V3 = THREE.Node<'vec3'>;
const glow = (x: F) => exp(x.mul(x).negate());
const centre = vec2(.5, CENTRE_Y);
const pearl = vec3(1, .986, .926);

function wavefront(x: F, y: F, progress: F) {
  return y.add(1.33).sub(progress.mul(3.12))
    .add(sin(x.mul(4.3).add(progress.mul(8))).mul(.15))
    .add(cos(x.mul(8.7).sub(progress.mul(6))).mul(.047));
}

// Peel the outgoing surface into fine bands of light. This runs on the
// sculpture alone, leaving its studio visible through the gaps.
export function dissolve(p: V2, color: V3, progress: F, background: V3) {
  const result = color.toVar();
  If(progress.greaterThan(0), () => {
    const crest = wavefront(p.x, p.y, progress);
    const thread = sin(crest.mul(135).add(sin(p.x.mul(6)).mul(5)).add(progress.mul(27)));
    const edge = crest.add(thread.mul(.081)).add(sin(p.x.mul(47).add(p.y.mul(19))).mul(.018));
    const spectrum = cos(edge.mul(24).add(p.x.mul(3)).add(vec3(0, 2.094, 4.189))).mul(.32).add(.68);
    const heat = glow(edge.mul(9));
    const rim = glow(edge.mul(63)).add(heat.mul(smoothstep(.72, 1, thread)));
    result.assign(mix(background, mix(color, spectrum, heat.mul(.79)), smoothstep(-.095, .028, edge))
      .add(pearl.mul(rim.mul(.95))));
  });
  return result;
}

export function createReflection(view: View) {
  // RGB stores the next studio including its lighting. Alpha isolates the
  // mesh so a single render can supply the reflection, lift and final reveal.
  const target = new THREE.RenderTarget(8, 8, { depthBuffer: false });
  const span = uniform(new THREE.Vector2());
  const floor = uniform(0);
  const compression = uniform(0);
  const opacity = uniform(0);
  const progress = view.dissolve;
  const time = view.time;
  const bounds = new THREE.Vector4();
  let cached: Reflection['next'] | null = null;
  let pose = -1;

  function update(mirror: Reflection, width: number, height: number, surface: THREE.RenderTarget) {
    const frame = reflectionFrame(width, height);
    span.value.set(frame.spanX, frame.spanY);
    floor.value = frame.floor;
    compression.value = frame.compression;
    opacity.value = mirror.visibility;
    const rx = width * 1.12 / frame.spanX;
    const ry = height * 1.24 * frame.compression / frame.spanY;
    bounds.set(Math.max(0, width / 2 - rx), frame.centre - ry, Math.min(2 * rx, width), 2 * ry);
    // At rest only the water moves. Reuse the image until the pose, lighting
    // or render resolution changes. Bound the extra texture on large displays.
    const scale = Math.min(1, 1800 / Math.max(surface.width, surface.height));
    const w = Math.round(surface.width * scale);
    const h = Math.round(surface.height * scale);
    if (cached === mirror.next && pose === mirror.progress && w === target.width && h === target.height) return false;
    target.setSize(w, h);
    cached = mirror.next;
    pose = mirror.progress;
    return true;
  }

  const fragment = Fn(() => {
    const st = uv();
    const p = st.sub(centre).mul(span);
    const dy = p.y.sub(floor);
    const layer = vec4(0).toVar();
    const arc = sin(progress.mul(Math.PI));
    // The projected pool narrows towards the rear. Radial and crossing waves
    // displace the lookup differently along each axis, like grazing water.
    If(abs(dy).lessThan(compression.mul(1.52)), () => {
      const row = dy.div(compression);
      const radius = length(vec2(p.x, row.mul(.81)));
      const wave = radius.mul(38).sub(time.mul(2.4)).sub(progress.mul(15));
      const tide = sin(row.mul(24).add(sin(p.x.mul(4)).mul(1.8)).add(time.mul(1.41)));
      const slope = sin(wave).mul(.54).add(tide.mul(.57))
        .add(sin(row.mul(112).add(p.x.mul(12)).sub(time.mul(3))).mul(.26));
      const bend = slope.mul(arc.mul(.083).add(.024)).mul(row.mul(.46).add(1));
      const reflected = vec2(p.x.div(row.mul(.082).add(.847)).add(bend.mul(.48)),
        row.negate().add(bend).add(sin(p.x.mul(5).sub(time)).mul(.023)));
      const sample = texture(target.texture, centre.add(reflected.div(span))) as unknown as THREE.Node<'vec4'>;
      const fade = smoothstep(-1, -.57, row).mul(smoothstep(.04, 1.07, row).oneMinus());
      const sheen = smoothstep(.44, 1.12, slope);
      const strength = sample.a.mul(fade).mul(slope.mul(.09).add(.86)).mul(smoothstep(.18, .79, progress).oneMinus());
      const glass = mix(sample.rgb.mul(.955), pearl, sheen.mul(.31));
      // A broken, prismatic meniscus and the expanding wave from a lift.
      const distance = radius.add(slope.mul(.012)).add(sin(p.x.mul(5).add(time)).mul(.029));
      const ring = distance.sub(.71).sub(progress.mul(.25));
      const glint = glow(ring.mul(95)).add(glow(ring.add(.076).mul(141)).mul(.5));
      const flare = glow(ring.mul(19)).mul(.36).add(glint)
        .mul(cos(p.x.mul(10).add(row.mul(3)).sub(time)).mul(.39).add(.58));
      const halo = glow(radius.mul(1.56)).mul(sheen).mul(.5);
      const light = flare.add(halo).mul(arc.mul(.53).add(.57)).clamp(0, 1);
      const tint = cos(ring.mul(29).add(p.x.mul(6)).add(vec3(0, 2.094, 4.189))).mul(.27).add(.72);
      layer.assign(vec4(mix(glass, tint.add(glint.mul(.31)), light.div(max(light.add(strength), .001))),
        light.add(strength).min(1).mul(opacity).mul(smoothstep(.64, .95, progress).oneMinus())));
    });
    If(progress.greaterThan(0), () => {
      // The leading edge starts just under the surface. The actual 3D pose
      // turns during the pull, meeting the new camera exactly at the end.
      const rise = smoothstep(0, .84, progress);
      const offset = floor.add(.59).mul(rise.oneMinus());
      const scale = rise.mul(.32).add(.68);
      const line = dy.add(sin(p.x.mul(8).add(time.mul(1.9))).mul(.018));
      const pull = glow(line.mul(12)).mul(arc);
      const q = vec2(p.x.add(pull.mul(sin(line.mul(122))).mul(.032)), p.y.sub(offset)).div(scale);
      const source = centre.add(q.div(span));
      const incoming = texture(target.texture, source) as unknown as THREE.Node<'vec4'>;
      const land = smoothstep(.71, 1, progress);
      const mask = incoming.a.mul(smoothstep(-.02, .014, line).oneMinus())
        .mul(smoothstep(0, .12, progress)).mul(smoothstep(0, .018, source.y));
      const edge = glow(line.mul(69)).mul(arc);
      const light = incoming.rgb.add(pearl.mul(edge.add(pull.mul(.27))).mul(incoming.a));
      const alpha = mix(mask, 1, land);
      const under = layer.a.mul(alpha.oneMinus());
      const total = alpha.add(under);
      layer.assign(vec4(light.mul(alpha).add(layer.rgb.mul(under)).div(max(total, .001)), total));

      // Beads shear off the same wavefront as the glass. Advect them on a
      // curved path so pulling back puts each fleck back in its own band.
      const crest = wavefront(p.x, p.y.negate(), progress);
      const plume = glow(crest.mul(3.7)).mul(smoothstep(.56, .97, abs(p.x)).oneMinus());
      const cells = vec2(p.x.add(sin(p.y.mul(6).sub(progress.mul(5))).mul(.047)), p.y.add(progress.mul(2.04))).mul(31);
      const seed = fract(sin(cell(cells).x.mul(8.13).add(cell(cells).y.mul(73.52))).mul(3175.19));
      const delta = fract(cells).sub(.5).add(vec2(seed, fract(seed.mul(91))).sub(.5).mul(.64));
      const d = length(delta).div(seed.mul(seed).mul(.17).add(.015));
      const beads = glow(d.sub(.76).mul(3)).add(glow(d.mul(.54)).mul(.46));
      const streak = glow(delta.y.mul(35)).mul(glow(delta.x.mul(5))).mul(smoothstep(.91, 1, seed));
      const flecks = beads.add(streak).mul(plume).mul(arc).clamp(0, 1);
      const hue = cos(p.x.mul(4).add(seed.mul(5)).add(vec3(0, 2.094, 4.189))).mul(.37).add(.54);
      const sparkle = mix(hue, pearl, smoothstep(-.1, .06, delta.y)).add(streak);
      const coverage = layer.a.mul(flecks.oneMinus()).add(flecks);
      layer.assign(vec4(mix(layer.rgb, sparkle, flecks.div(max(coverage, .001))), coverage));
    });
    return layer;
  });

  return { target, bounds, update, fragment };
}

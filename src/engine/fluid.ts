import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { WORKGROUP } from '@/core/quality';
import { DOMAIN_HALF, type View } from './view';

// MLS-MPM kernels adapted from the three.js example webgpu_compute_particles_fluid (MIT),
// which follows https://github.com/matsuoka-601/WebGPU-Ocean.

// @types/three 0.187 has no typings for struct storage buffers, atomics, node arrays or named loops,
// so this file builds its shader graphs through an untyped view of TSL.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dyn = any;

const {
  Break,
  Fn,
  If,
  Loop,
  Return,
  array,
  atomicAdd,
  atomicLoad,
  atomicStore,
  clamp,
  dot,
  float,
  fract,
  instanceIndex,
  instancedArray,
  int,
  ivec3,
  mat3,
  max,
  mix,
  normalize,
  pow,
  screenCoordinate,
  smoothstep,
  sqrt,
  struct,
  texture3D,
  textureStore,
  uniform,
  uvec3,
  vec2,
  vec3,
  vec4,
} = TSL as unknown as Record<string, Dyn>;

export interface FluidConfig {
  particles: number;
  grid: number;
  restDensity: number;
  bodyRadiusCells: number;
  marchSteps: number;
}

type F = Dyn;
type I = Dyn;
type V3 = Dyn;
type IV3 = Dyn;

const FIXED_POINT = 1e6;
const STRIDE = 20;
const BOUND = 1.05;

function seedSphere(data: Float32Array, count: number, radius: number): void {
  let state = 0x9e3779b9;
  const random = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let i = 0;
  while (i < count) {
    const x = random() * 2 - 1;
    const y = random() * 2 - 1;
    const z = random() * 2 - 1;
    if (x * x + y * y + z * z > 1) continue;
    data[i * STRIDE] = 0.5 + x * radius;
    data[i * STRIDE + 1] = 0.5 + y * radius;
    data[i * STRIDE + 2] = 0.5 + z * radius;
    i += 1;
  }
}

export function createFluid(view: View, config: FluidConfig) {
  const G = config.grid;
  const cellCount = G * G * G;
  const count = config.particles;
  const fineStep = (2 * DOMAIN_HALF) / G;
  const coarseStep = fineStep * 2;

  const particleStruct = struct({
    position: { type: 'vec3' },
    velocity: { type: 'vec3' },
    C: { type: 'mat3' },
  });
  const seed = new Float32Array(count * STRIDE);
  seedSphere(seed, count, (config.bodyRadiusCells * 0.97) / G);
  const particles = instancedArray(seed, particleStruct);

  const cellStruct = struct({
    x: { type: 'int', atomic: true },
    y: { type: 'int', atomic: true },
    z: { type: 'int', atomic: true },
    mass: { type: 'int', atomic: true },
  });
  const cells = instancedArray(cellCount, cellStruct);
  const cellsFloat = instancedArray(cellCount, 'vec4');
  const smoothed = instancedArray(cellCount, 'float');
  const blurred = instancedArray(cellCount, 'float');

  const volume = new THREE.Storage3DTexture(G, G, G);
  volume.type = THREE.HalfFloatType;
  volume.generateMipmaps = false;
  volume.name = 'fluidVolume';

  const dt = uniform(1 / 60);
  const stiffness = uniform(50);
  const restDensity = uniform(config.restDensity);
  const viscosity = uniform(0.2);
  const gravity = uniform(new THREE.Vector3(0, 0, 0));
  const targetCenter = uniform(new THREE.Vector3(0.5, 0.5, 0.5));
  const targetRadius = uniform((config.bodyRadiusCells * 0.94) / G);
  const pull = uniform(90);
  const damping = uniform(0.995);
  const pointerOrigin = uniform(new THREE.Vector3(0.5, 0.5, 3));
  const pointerDir = uniform(new THREE.Vector3(0, 0, -1));
  const pointerRadius = uniform(0.085);
  const pointerPush = uniform(0);
  const pointerVelocity = uniform(new THREE.Vector3());
  const pointerDrag = uniform(0);
  const smoothing = uniform(0.35);
  const iso = uniform(config.restDensity * 0.5);
  const floor = uniform(config.restDensity * 0.03);

  const gridF = float(G);
  const encode = (f: F): I => int(f.mul(FIXED_POINT));
  const decode = (i: Dyn): F => float(i).div(FIXED_POINT);
  const pointer = (c: IV3): I => c.x.mul(int(G * G)).add(c.y.mul(int(G))).add(c.z);
  const particle = (name: 'position' | 'velocity' | 'C'): Dyn => particles.element(instanceIndex).get(name);

  const splat = (gridPosition: V3) => {
    const cellDiff = fract(gridPosition).sub(0.5).toConst();
    const w0 = float(0.5).mul(float(0.5).sub(cellDiff)).mul(float(0.5).sub(cellDiff));
    const w1 = float(0.75).sub(cellDiff.mul(cellDiff));
    const w2 = float(0.5).mul(float(0.5).add(cellDiff)).mul(float(0.5).add(cellDiff));
    return array([w0, w1, w2]).toConst();
  };

  const neighbours = (
    weights: Dyn,
    cellIndex: IV3,
    fn: (weight: F, cellX: IV3) => void,
  ): void => {
    Loop({ start: 0, end: 3, type: 'int', name: 'gx', condition: '<' }, ({ gx }: Dyn) => {
      Loop({ start: 0, end: 3, type: 'int', name: 'gy', condition: '<' }, ({ gy }: Dyn) => {
        Loop({ start: 0, end: 3, type: 'int', name: 'gz', condition: '<' }, ({ gz }: Dyn) => {
          const weight = weights.element(gx).x.mul(weights.element(gy).y).mul(weights.element(gz).z);
          fn(weight, cellIndex.add(ivec3(gx, gy, gz)).toConst());
        });
      });
    });
  };

  const clearGrid = Fn(() => {
    const cell = cells.element(instanceIndex);
    atomicStore(cell.get('x'), 0);
    atomicStore(cell.get('y'), 0);
    atomicStore(cell.get('z'), 0);
    atomicStore(cell.get('mass'), 0);
  })()
    .compute(cellCount)
    .setName('clearGrid');

  const p2g1 = Fn(() => {
    const position = vec3(particle('position')).toConst();
    const velocity = vec3(particle('velocity')).toConst();
    const C = mat3(particle('C')).toConst();
    const gridPosition = position.mul(gridF).toConst();
    const cellIndex = ivec3(gridPosition).sub(1).toConst();
    const weights = splat(gridPosition);

    neighbours(weights, cellIndex, (weight: F, cellX: IV3) => {
      const cellDist = vec3(cellX).add(0.5).sub(gridPosition).toConst();
      const Q = C.mul(cellDist);
      const momentum = velocity.add(Q).mul(weight).toConst();
      const cell = cells.element(pointer(cellX));
      atomicAdd(cell.get('x'), encode(momentum.x));
      atomicAdd(cell.get('y'), encode(momentum.y));
      atomicAdd(cell.get('z'), encode(momentum.z));
      atomicAdd(cell.get('mass'), encode(weight));
    });
  })()
    .compute(count, [WORKGROUP, 1, 1])
    .setName('p2g1');

  const p2g2 = Fn(() => {
    const position = vec3(particle('position')).toConst();
    const gridPosition = position.mul(gridF).toConst();
    const cellIndex = ivec3(gridPosition).sub(1).toConst();
    const weights = splat(gridPosition);

    const density = float(0).toVar();
    neighbours(weights, cellIndex, (weight: F, cellX: IV3) => {
      const mass = decode(atomicLoad(cells.element(pointer(cellX)).get('mass')));
      density.addAssign(mass.mul(weight));
    });

    const volumeP = float(1).div(density);
    const pressure = max(0, pow(density.div(restDensity), 5).sub(1).mul(stiffness)).toConst();
    const stress = mat3(pressure.negate(), 0, 0, 0, pressure.negate(), 0, 0, 0, pressure.negate()).toVar();
    const dudv = mat3(particle('C')).toConst();
    stress.addAssign(dudv.add(dudv.transpose()).mul(viscosity));
    const term = stress.mul(volumeP.mul(-4)).mul(dt).toConst();

    neighbours(weights, cellIndex, (weight: F, cellX: IV3) => {
      const cellDist = vec3(cellX).add(0.5).sub(gridPosition).toConst();
      const momentum = term.mul(weight).mul(cellDist).toConst();
      const cell = cells.element(pointer(cellX));
      atomicAdd(cell.get('x'), encode(momentum.x));
      atomicAdd(cell.get('y'), encode(momentum.y));
      atomicAdd(cell.get('z'), encode(momentum.z));
    });
  })()
    .compute(count, [WORKGROUP, 1, 1])
    .setName('p2g2');

  const updateGrid = Fn(() => {
    const cell = cells.element(instanceIndex);
    const mass = decode(atomicLoad(cell.get('mass'))).toConst();
    If(mass.lessThanEqual(0), () => {
      cellsFloat.element(instanceIndex).assign(vec4(0));
      Return();
    });

    const vx = decode(atomicLoad(cell.get('x'))).div(mass).toVar();
    const vy = decode(atomicLoad(cell.get('y'))).div(mass).toVar();
    const vz = decode(atomicLoad(cell.get('z'))).div(mass).toVar();

    const index = int(instanceIndex);
    const x = index.div(int(G * G));
    const y = index.div(int(G)).mod(int(G));
    const z = index.mod(int(G));
    If(x.lessThan(int(1)).or(x.greaterThan(int(G - 2))), () => {
      vx.assign(0);
    });
    If(y.lessThan(int(1)).or(y.greaterThan(int(G - 2))), () => {
      vy.assign(0);
    });
    If(z.lessThan(int(1)).or(z.greaterThan(int(G - 2))), () => {
      vz.assign(0);
    });

    cellsFloat.element(instanceIndex).assign(vec4(vx, vy, vz, mass));
  })()
    .compute(cellCount)
    .setName('updateGrid');

  const g2p = Fn(() => {
    const position = vec3(particle('position')).toVar();
    const gridPosition = position.mul(gridF).toConst();
    const velocity = vec3(0).toVar();
    const cellIndex = ivec3(gridPosition).sub(1).toConst();
    const weights = splat(gridPosition);

    const B = mat3(0, 0, 0, 0, 0, 0, 0, 0, 0).toVar();
    neighbours(weights, cellIndex, (weight: F, cellX: IV3) => {
      const cellDist = vec3(cellX).add(0.5).sub(gridPosition).toConst();
      const weighted = vec3(cellsFloat.element(pointer(cellX)).xyz).mul(weight).toConst();
      B.addAssign(mat3(weighted.mul(cellDist.x), weighted.mul(cellDist.y), weighted.mul(cellDist.z)));
      velocity.addAssign(weighted);
    });
    particle('C').assign(B.mul(4));

    velocity.addAssign(gravity.mul(dt));
    velocity.divAssign(gridF);

    const fromCenter = position.sub(targetCenter).toConst();
    const distance = fromCenter.length().max(1e-5).toConst();
    const outside = distance.sub(targetRadius).max(0);
    velocity.subAssign(fromCenter.div(distance).mul(outside.mul(pull).mul(dt)));

    const rel = position.sub(pointerOrigin).toConst();
    const perp = rel.sub(pointerDir.mul(dot(rel, pointerDir))).toConst();
    const reach = perp.length().max(1e-5).toConst();
    const falloff = reach.div(pointerRadius).oneMinus().max(0).toConst();
    const near = falloff.mul(falloff).toConst();
    velocity.addAssign(perp.div(reach).mul(near.mul(pointerPush).mul(dt)));
    velocity.assign(mix(velocity, pointerVelocity, near.mul(pointerDrag)));

    velocity.mulAssign(damping);
    position.addAssign(velocity.mul(dt));
    position.assign(clamp(position, vec3(2 / G), vec3(1 - 2 / G)));

    const ahead = position.add(velocity.mul(dt).mul(2)).toConst();
    velocity.addAssign(vec3(3 / G).sub(ahead).max(0));
    velocity.addAssign(vec3(1 - 3 / G).sub(ahead).min(0));

    velocity.mulAssign(gridF);
    particle('position').assign(position);
    particle('velocity').assign(velocity);
  })()
    .compute(count, [WORKGROUP, 1, 1])
    .setName('g2p');

  const smoothGrid = Fn(() => {
    const target = smoothed.element(instanceIndex);
    target.assign(mix(target, cellsFloat.element(instanceIndex).w, smoothing));
  })()
    .compute(cellCount)
    .setName('smoothGrid');

  const cellCoord = () => {
    const index = int(instanceIndex);
    return ivec3(index.div(int(G * G)), index.div(int(G)).mod(int(G)), index.mod(int(G))).toConst();
  };
  const tap = (buffer: Dyn, coord: IV3, dx: number, dy: number, dz: number): F =>
    float(buffer.element(pointer(clamp(coord.add(ivec3(dx, dy, dz)), ivec3(0), ivec3(G - 1)))));

  const blurGrid = Fn(() => {
    const coord = cellCoord();
    const faces = tap(smoothed, coord, 1, 0, 0)
      .add(tap(smoothed, coord, -1, 0, 0))
      .add(tap(smoothed, coord, 0, 1, 0))
      .add(tap(smoothed, coord, 0, -1, 0))
      .add(tap(smoothed, coord, 0, 0, 1))
      .add(tap(smoothed, coord, 0, 0, -1));
    const edges = float(0).toVar();
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        edges.addAssign(tap(smoothed, coord, a, b, 0));
        edges.addAssign(tap(smoothed, coord, a, 0, b));
        edges.addAssign(tap(smoothed, coord, 0, a, b));
      }
    }
    blurred
      .element(instanceIndex)
      .assign(tap(smoothed, coord, 0, 0, 0).mul(0.25).add(faces.mul(1 / 12)).add(edges.mul(1 / 48)));
  })()
    .compute(cellCount)
    .setName('blurGrid');

  const writeVolume = Fn(() => {
    const coord = cellCoord();
    const gradient = vec3(
      tap(blurred, coord, 1, 0, 0).sub(tap(blurred, coord, -1, 0, 0)),
      tap(blurred, coord, 0, 1, 0).sub(tap(blurred, coord, 0, -1, 0)),
      tap(blurred, coord, 0, 0, 1).sub(tap(blurred, coord, 0, 0, -1)),
    ).mul(0.5);
    textureStore(volume, uvec3(coord), vec4(gradient, tap(blurred, coord, 0, 0, 0)));
  })()
    .compute(cellCount)
    .setName('writeVolume');

  const field = texture3D(volume, null, 0);
  const sampleAt = (p: V3) => field.sample(p.mul(0.5 / DOMAIN_HALF).add(0.5));

  const sampleRay = (ro: V3, rd: V3) => {
    const out = vec4(0).toVar();
    const b = dot(ro, rd);
    const disc = b.mul(b).sub(dot(ro, ro).sub(BOUND * BOUND));

    If(disc.greaterThan(0), () => {
      const root = sqrt(disc);
      const tEnd = b.negate().add(root);
      const noise = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
      const t = b.negate().sub(root).max(0).add(noise.mul(fineStep)).toVar();
      const fine = float(0).toVar();
      const previous = float(0).toVar();
      const empty = float(0).toVar();
      const hit = float(0).toVar();
      const thickness = float(0).toVar();
      const normal = vec3(0, 0, 1).toVar();

      Loop(config.marchSteps, () => {
        If(t.greaterThan(tEnd), () => {
          Break();
        });
        const d = sampleAt(ro.add(rd.mul(t))).a.toConst();

        If(fine.lessThan(0.5), () => {
          If(d.greaterThan(floor), () => {
            t.subAssign(coarseStep - fineStep);
            fine.assign(1);
            previous.assign(0);
            empty.assign(0);
          }).Else(() => {
            t.addAssign(coarseStep);
          });
        }).Else(() => {
          If(hit.lessThan(0.5).and(d.greaterThan(iso)), () => {
            const f = clamp(iso.sub(previous).div(d.sub(previous).max(1e-4)), 0, 1);
            const tHit = t.sub(f.oneMinus().mul(fineStep));
            const gradient = sampleAt(ro.add(rd.mul(tHit))).rgb;
            normal.assign(normalize(gradient.negate().add(vec3(0, 0, 1e-5))));
            hit.assign(1);
          });
          thickness.addAssign(smoothstep(iso.mul(0.6), iso.mul(1.4), d).mul(fineStep));
          If(d.lessThan(floor), () => {
            empty.addAssign(1);
          }).Else(() => {
            empty.assign(0);
          });
          If(empty.greaterThan(2.5), () => {
            fine.assign(0);
          });
          previous.assign(d);
          t.addAssign(fineStep);
        });
      });

      out.assign(vec4(normal, thickness.mul(hit)));
    });

    return out;
  };

  return {
    fragment: Fn(() => sampleRay(view.camPos, view.rayDir().toVar())),
    sampleRay,
    volume,
    simulate: [clearGrid, p2g1, p2g2, updateGrid, g2p],
    present: [smoothGrid, blurGrid, writeVolume],
    uniforms: {
      dt,
      stiffness,
      restDensity,
      viscosity,
      gravity,
      targetCenter,
      targetRadius,
      pull,
      damping,
      pointerOrigin,
      pointerDir,
      pointerRadius,
      pointerPush,
      pointerVelocity,
      pointerDrag,
      smoothing,
      iso,
    },
  };
}

export type Fluid = ReturnType<typeof createFluid>;

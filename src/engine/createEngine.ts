import * as THREE from 'three/webgpu';
import { add, cameraBasis, dot, fitDistance, length, rayDirection, scale, sub, worldToDomain, type CameraBasis, type Vec3 } from '@/core/camera';
import { Series, summarizeFrames } from '@/core/frameStats';
import { DEFAULT_GOVERNOR, Governor } from '@/core/governor';
import type { EngineInfo, EngineOptions, EngineStats, PointerSample } from '@/core/protocol';
import { pickTier, type BackendKind } from '@/core/quality';
import { TARGET_MS, framePlan, refreshIntervalMs } from '@/core/refresh';
import { CENTRE_Y } from '@/core/film';
import { Reflection } from '@/core/reflection';
import { framing, type StudioMotion, type StudioSettings } from '@/core/studio';
import { createAurora } from './aurora';
import { createAbyss } from './abyss';
import { createReflection } from './reflection';
import { createLens } from './lens';
import { createComposite } from './composite';
import { createFluid } from './fluid';
import { createSdfBody } from './sdfBody';
import { DOMAIN_HALF, createView } from './view';

export interface EngineInit {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  dpr: number;
  options: EngineOptions;
  studio?: {
    settings: StudioSettings;
    // The offline renderer supplies a paused pose for an isolated sculpture.
    cutout?: StudioMotion;
    lightning: HTMLCanvasElement;
    lettering: { canvas: HTMLCanvasElement; draw(word: string): number };
    onDraw(seconds: number, scene: string, dive?: string, rise?: string): void;
    onError(error: unknown): void;
  };
}

export interface Engine {
  readonly info: EngineInfo;
  readonly lift: Pick<Reflection, 'begin' | 'pull' | 'release' | 'cancel' | 'available' | 'phase'> | null;
  resize(width: number, height: number, dpr: number): void;
  pointer(sample: PointerSample): void;
  look(x: number, y: number): void;
  configure(settings: StudioSettings): void;
  resetStats(): void;
  stats(): EngineStats;
  dispose(): void;
}

const FOV_DEG = 30;
const FRAMED_RADIUS = 0.9;
const POINTER_PUSH = 20;
const POINTER_DRAG = 0.3;
const MAX_POINTER_SPEED = 2.5;
const WARMUP_FRAMES = 90;
const MAX_LOOP_DELAY_MS = 3;
const RESIZE_PAUSE_FRAMES = 30;

function measureRefresh(): Promise<number> {
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
  if (raf === null) return Promise.resolve(TARGET_MS);
  return new Promise((resolve) => {
    const intervals: number[] = [];
    let previous = 0;
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      resolve(refreshIntervalMs(intervals));
    };
    const step = (now: number): void => {
      if (done) return;
      if (previous !== 0) intervals.push(now - previous);
      previous = now;
      if (intervals.length >= 14) finish();
      else raf(step);
    };
    raf(step);
    setTimeout(finish, 1500);
  });
}

export async function createEngine(init: EngineInit): Promise<Engine> {
  const { options, studio } = init;
  const renderer = new THREE.WebGPURenderer({
    canvas: init.canvas,
    antialias: false,
    alpha: !!studio?.cutout,
    depth: false,
    stencil: false,
    forceWebGL: options.backend === 'webgl',
    powerPreference: 'high-performance',
  });
  await renderer.init();

  const backendState = renderer.backend as unknown as { isWebGPUBackend?: boolean; device?: GPUDevice | null };
  const backend: BackendKind = backendState.isWebGPUBackend === true ? 'webgpu' : 'webgl';
  if (options.backend === 'webgpu' && backend !== 'webgpu') {
    renderer.dispose();
    throw new Error('WebGPU is not available in this browser.');
  }
  const queue = backend === 'webgpu' ? (backendState.device?.queue ?? null) : null;
  const gpuTiming = queue !== null;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  let colorSpace: EngineInfo['colorSpace'] = 'srgb';
  if (backend === 'webgpu' && options.wideGamut) {
    const context = (renderer.backend as unknown as { context: GPUCanvasContext | null }).context;
    const current = context?.getConfiguration() ?? null;
    if (context !== null && current !== null) {
      try {
        context.configure({ ...current, colorSpace: 'display-p3' });
        if (context.getConfiguration()?.colorSpace === 'display-p3') colorSpace = 'display-p3';
      } catch {
        colorSpace = 'srgb';
      }
    }
  }

  const plan = framePlan(await measureRefresh());
  const tier = pickTier({ backend, mobile: options.mobile }, options.particles);
  const view = createView(!!studio?.cutout);
  const surface = new THREE.RenderTarget(8, 8, {
    type: THREE.HalfFloatType,
    depthBuffer: !!studio,
    samples: studio && !options.mobile && init.dpr < 1.5 ? 4 : 0,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const fluid = backend === 'webgpu' ? createFluid(view, tier) : null;
  const reflection = studio && !studio.cutout ? new Reflection(studio.settings) : null;
  let motion = studio?.cutout ?? reflection?.current ?? null;
  const lettering = studio ? new THREE.CanvasTexture(studio.lettering.canvas) : null;
  if (lettering) lettering.flipY = false;
  let drawnWord: string | null = null;
  let letterAspect = 1;
  const lightning = studio ? new THREE.CanvasTexture(studio.lightning) : null;
  if (lightning) lightning.flipY = false;
  const lens = lettering && lightning ? createLens(view, fluid, fluid ? tier.bodyRadiusCells * 2 / tier.grid : 0, lettering, surface.texture, lightning) : null;

  const materials: THREE.NodeMaterial[] = [];
  const quad = (fragmentNode: THREE.Node, transparent = false): THREE.QuadMesh => {
    const material = new THREE.NodeMaterial();
    materials.push(material);
    material.fragmentNode = fragmentNode;
    material.transparent = transparent;
    material.depthTest = false;
    material.depthWrite = false;
    return new THREE.QuadMesh(material);
  };
  const source = lens ?? fluid ?? createSdfBody(view, tier.marchSteps);
  const surfaceQuad = quad(source.fragment());
  const compositeQuad = quad(lens ? lens.composite() : createComposite(view, surface.texture).fragment());

  const abyss = lens && lettering ? createAbyss(view, lettering, lens.noise) : null;
  const deepQuad = abyss && quad(abyss.fragment(), true);
  const aurora = lens && lettering ? createAurora(view, lettering, lens.noise, surface.texture) : null;
  const polarQuad = aurora && quad(aurora.fragment());
  const mirror = reflection && createReflection(view);
  const mirrorQuad = mirror && quad(mirror.fragment(), true);
  const deepMatte = mirror && abyss && quad(abyss.fragment());
  const prepared = new Set<THREE.QuadMesh>();
  let compiling = false;

  const governor = new Governor({ ...DEFAULT_GOVERNOR, budgetMs: plan.budgetMs, levels: tier.levels, startLevel: tier.startLevel });
  const frames = new Series(900);
  const latency = new Series(900);
  const cpu = new Series(900);

  let cssWidth = Math.max(1, init.width);
  let cssHeight = Math.max(1, init.height);
  let dpr = Math.min(init.dpr, tier.maxDpr);
  let basis: CameraBasis = cameraBasis([0, 0, 4], [0, 0, 0], FOV_DEG, 1);
  const scaleNow = (): number => options.fixedScale ?? governor.scale;
  let dirty = true;
  let first = true;

  const resizeSurface = (): void => {
    const s = scaleNow();
    surface.setSize(Math.max(8, Math.round(cssWidth * dpr * s)), Math.max(8, Math.round(cssHeight * dpr * s)));
  };

  const layout = (): void => {
    renderer.setPixelRatio(dpr);
    renderer.setSize(cssWidth, cssHeight, false);
    const aspect = cssWidth / cssHeight;
    basis = cameraBasis([0, 0, fitDistance(FRAMED_RADIUS, FOV_DEG, aspect, 1.12)], [0, 0, 0], FOV_DEG, aspect);
    view.setCamera(basis, aspect);
    resizeSurface();
  };
  layout();

  let lastNow = 0;
  let timeS = 0;
  let pending: PointerSample | null = null;
  let active = false;
  let strength = 0;
  let lastTouch: Vec3 | null = null;
  let gpuMs: number | null = null;
  let resolving = false;
  let warmFrames = WARMUP_FRAMES;
  let pingAt = 0;
  let loopDelayMs = 0;
  const ping = typeof MessageChannel === 'function' ? new MessageChannel() : null;
  if (ping !== null) {
    ping.port1.onmessage = () => {
      loopDelayMs = performance.now() - pingAt;
    };
  }
  let disposed = false;
  let tick = 0;

  function drawSurface(pose: StudioMotion | null, polar: boolean, output: THREE.RenderTarget | null) {
    renderer.setRenderTarget(surface);
    if (polar && aurora && polarQuad) {
      aurora.render(renderer);
      renderer.setRenderTarget(output);
      polarQuad.render(renderer);
      if (!output) aurora.paint(renderer);
    } else {
      surfaceQuad.render(renderer);
      lens?.sculpture.render(renderer);
      if (pose?.study.word === 'Storm' && (!pose.dive || pose.dive.fragments > 0)) lens?.shards.render(renderer);
      renderer.setRenderTarget(output);
      compositeQuad.render(renderer);
    }
  }

  function captureNext(sequence: Reflection) {
    if (!mirror || !lens || !abyss || !aurora || !deepMatte) return;
    if (!mirror.update(sequence, cssWidth, cssHeight, surface)) return;
    const pose = sequence.next;
    view.time.value = pose.seconds;
    view.matte.value = 1;
    view.dissolve.value = 0;
    if (pose.study.word === 'Abyss') {
      abyss.update(pose, cssWidth, cssHeight, 1);
      renderer.setRenderTarget(mirror.target);
      deepMatte.render(renderer);
      abyss.paint(renderer);
    } else {
      const polar = pose.study.word === 'Aurora';
      (polar ? aurora : lens).update(pose, cssWidth, cssHeight, 1);
      drawSurface(pose, polar, mirror.target);
    }
    renderer.setRenderTarget(null);
    view.matte.value = 0;
  }

  const frame = (now: number): void => {
    if (disposed || (motion?.settings.frozen && !dirty)) return;
    tick += 1;
    if (tick % plan.stride !== 0) return;
    dirty = false;
    const cpuStart = performance.now();
    const dtMs = lastNow === 0 ? plan.budgetMs : now - lastNow;
    if (lastNow !== 0) frames.push(dtMs);
    lastNow = now;
    const dt = Math.min(dtMs, 50) / 1000;
    const paused = motion?.settings.frozen;
    if (reflection) {
      reflection.advance(dtMs / 1000);
      motion = reflection.current;
      if (reflection.visibility > 0) captureNext(reflection);
      view.dissolve.value = reflection.progress;
    }
    timeS += dt;
    view.time.value = motion?.seconds ?? timeS;
    const dive = motion?.dive;
    const rise = motion?.rise;
    const underwater = rise ? rise.phase === 'ascend' : dive ? dive.submerged : motion?.study.word === 'Abyss';
    const polar = rise ? rise.phase !== 'ascend' : motion?.study.word === 'Aurora';
    const split = rise ? rise.phase === 'surface' : !!dive && !underwater && dive.boundary < 1.22;
    if (motion && lens && studio && lettering) {
      if (motion.word !== drawnWord) {
        drawnWord = motion.word;
        letterAspect = studio.lettering.draw(drawnWord);
        lettering.needsUpdate = true;
      }
      if (polar) aurora?.update(motion, cssWidth, cssHeight, letterAspect);
      else if (!underwater) lens.update(motion, cssWidth, cssHeight, letterAspect);
      if (underwater || split) abyss?.update(motion, cssWidth, cssHeight, letterAspect);

      // Warm the next pass before meeting the waterline. The renderer
      // supports one asynchronous compilation at a time.
      const next = motion.study.word === 'Storm' ? deepQuad : motion.study.word === 'Abyss' ? polarQuad : null;
      if (next && !compiling && !prepared.has(next)) {
        prepared.add(next);
        compiling = true;
        void renderer.compileAsync(next, next.camera).catch(studio.onError).finally(() => { compiling = false; });
      }
    }

    let pointerVelocity: Vec3 = [0, 0, 0];
    if (pending !== null) {
      latency.push(performance.timeOrigin + cpuStart - pending.epochMs);
      active = pending.active;
      let touch: Vec3;
      if (motion) {
        touch = [view.pointerOrigin.value.x, view.pointerOrigin.value.y, 0];
      } else {
        const direction = rayDirection(basis, pending.x, pending.y);
        view.pointerOrigin.value.set(...basis.position);
        view.pointerDir.value.set(...direction);
        const distance = dot(scale(basis.position, -1), basis.forward) / dot(direction, basis.forward);
        touch = add(basis.position, scale(direction, distance));
      }
      if (lastTouch !== null && active) {
        const v = scale(sub(touch, lastTouch), 1 / (2 * DOMAIN_HALF * dt));
        const speed = length(v);
        pointerVelocity = speed > MAX_POINTER_SPEED ? scale(v, MAX_POINTER_SPEED / speed) : v;
      }
      lastTouch = active ? touch : null;
      pending = null;
    }
    if (!paused) strength += ((active ? 1 : 0) - strength) * (1 - Math.exp(-dt * (active ? 12 : 3)));
    view.pointerStrength.value = strength;

    const simulate = !motion || motion.study.word === 'Whole' || motion.study.word === 'Touch';
    if (simulate && !underwater && !polar && fluid !== null && (!paused || first)) {
      const u = fluid.uniforms;
      const origin: Vec3 = motion
        ? [view.pointerOrigin.value.x - motion.shiftX, view.pointerOrigin.value.y - motion.shiftY, 2]
        : basis.position;
      u.pointerOrigin.value.set(...worldToDomain(origin, DOMAIN_HALF));
      u.pointerDir.value.copy(view.pointerDir.value);
      u.pointerPush.value = strength * POINTER_PUSH;
      u.pointerDrag.value = strength * POINTER_DRAG;
      u.pointerVelocity.value.set(...pointerVelocity);
      const steps = dtMs > TARGET_MS * 1.5 ? 2 : 1;
      for (let i = 0; i < steps; i += 1) renderer.compute(fluid.simulate);
      renderer.compute(fluid.present);
    } else if ('radius' in source) {
      source.update(timeS);
    }

    if (!underwater) drawSurface(motion, polar, null);
    if (deepQuad && (underwater || split)) {
      renderer.autoClear = !split;
      deepQuad.render(renderer);
      abyss?.paint(renderer);
      renderer.autoClear = true;
    }
    if (mirror && mirrorQuad && reflection && reflection.visibility > 0) {
      // Only shade the pool at rest. The lift takes over the full frame.
      const resting = reflection.progress === 0;
      if (resting) {
        renderer.setScissor(mirror.bounds);
        renderer.setScissorTest(true);
      }
      renderer.autoClear = false;
      mirrorQuad.render(renderer);
      renderer.autoClear = true;
      if (resting) renderer.setScissorTest(false);
    }
    first = false;
    if (motion) studio?.onDraw(motion.seconds, motion.study.word, dive?.phase, rise?.phase);
    if (paused) return;

    if (queue !== null && !resolving) {
      resolving = true;
      const submitted = performance.now();
      loopDelayMs = Number.POSITIVE_INFINITY;
      pingAt = submitted;
      ping?.port2.postMessage(0);
      queue
        .onSubmittedWorkDone()
        .then(() => {
          const elapsed = performance.now() - submitted;
          if (ping !== null && loopDelayMs > MAX_LOOP_DELAY_MS) return;
          gpuMs = gpuMs === null ? elapsed : gpuMs * 0.7 + elapsed * 0.3;
        })
        .catch(() => undefined)
        .finally(() => {
          resolving = false;
        });
    }

    cpu.push(performance.now() - cpuStart);

    if (warmFrames > 0) {
      warmFrames -= 1;
    } else if (options.fixedScale === null) {
      const before = governor.level;
      governor.sample({ dtMs, gpuMs });
      if (governor.level !== before) resizeSurface();
    }
  };

  if (fluid !== null) await renderer.computeAsync(fluid.present);
  if (studio) {
    renderer.onDeviceLost = studio.onError;
    await renderer.setAnimationLoop((now) => {
      try {
        frame(now);
      } catch (error) {
        studio.onError(error);
      }
    });
  } else {
    await renderer.setAnimationLoop(frame);
  }

  const info: EngineInfo = {
    backend,
    tier: tier.name,
    particles: tier.particles,
    grid: tier.grid,
    gpuTiming,
    colorSpace,
  };

  return {
    info,
    lift: reflection,
    resize(width, height, nextDpr) {
      cssWidth = Math.max(1, width);
      cssHeight = Math.max(1, height);
      dpr = Math.min(nextDpr, tier.maxDpr);
      dirty = true;
      layout();
      governor.pause(RESIZE_PAUSE_FRAMES);
    },
    look(x, y) {
      if (!motion?.settings.frozen && reflection?.phase === 'idle') motion?.look(x, y);
    },
    pointer(sample) {
      if (sample.active && reflection && reflection.phase !== 'idle') return;
      if (motion?.settings.frozen || motion?.settings.cue || motion?.dive || motion?.rise) return;
      if (motion) {
        // Preserve the grab point even when moves arrive faster than frames.
        const { spanX, spanY } = framing(cssWidth, cssHeight);
        const x = sample.x * spanX / 2;
        const y = (CENTRE_Y - 0.5 + sample.y / 2) * spanY;
        motion.touch(x, y, sample.active);
        if (sample.active) {
          view.pointerOrigin.value.set(x, y, 2);
          // Keep the impulse of a tap that begins and ends between frames.
          strength = Math.max(0.32, strength);
        }
      }
      pending = sample;
    },
    configure(settings) {
      if (!motion) return;
      if (settings.cue !== motion.settings.cue) strength = 0;
      if (settings.frozen || settings.study !== motion.settings.study || settings.replay !== motion.settings.replay || settings.cue !== motion.settings.cue) {
        active = false;
        lastTouch = null;
        pending = null;
      }
      if (settings.frozen !== motion.settings.frozen || settings.cue !== motion.settings.cue) lastNow = 0;
      if (reflection) reflection.configure(settings);
      else motion.configure(settings);
      dirty = true;
    },
    resetStats() {
      frames.clear();
      latency.clear();
      cpu.clear();
    },
    stats() {
      return {
        frames: summarizeFrames(frames, plan.budgetMs),
        budgetMs: plan.budgetMs,
        latencyMs: latency.summary(),
        cpuMs: cpu.summary(),
        gpuMs,
        scale: scaleNow(),
        level: governor.level,
        surfaceWidth: surface.width,
        surfaceHeight: surface.height,
        canvasWidth: Math.floor(cssWidth * dpr),
        canvasHeight: Math.floor(cssHeight * dpr),
      };
    },
    dispose() {
      disposed = true;
      ping?.port1.close();
      ping?.port2.close();
      void renderer.setAnimationLoop(null);
      renderer.onDeviceLost = () => {};
      aurora?.dispose();
      abyss?.dispose();
      lens?.dispose();
      lightning?.dispose();
      materials.forEach(material => material.dispose());
      lettering?.dispose();
      mirror?.target.dispose();
      surface.dispose();
      fluid?.volume.dispose();
      renderer.dispose();
    },
  };
}

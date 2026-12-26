import * as THREE from 'three/webgpu';
import { add, cameraBasis, dot, fitDistance, length, rayDirection, scale, sub, worldToDomain, type CameraBasis, type Vec3 } from '@/core/camera';
import { Series, summarizeFrames } from '@/core/frameStats';
import { DEFAULT_GOVERNOR, Governor } from '@/core/governor';
import type { EngineInfo, EngineOptions, EngineStats, PointerSample } from '@/core/protocol';
import { pickTier, type BackendKind } from '@/core/quality';
import { TARGET_MS, framePlan, refreshIntervalMs } from '@/core/refresh';
import { createComposite } from './composite';
import { createFluid } from './fluid';
import { createSdfBody } from './sdfBody';
import { DOMAIN_HALF, createView } from './view';

export interface EngineInit {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  dpr: number;
  options: EngineOptions;
}

export interface Engine {
  readonly info: EngineInfo;
  resize(width: number, height: number, dpr: number): void;
  pointer(sample: PointerSample): void;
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
  const { options } = init;
  const renderer = new THREE.WebGPURenderer({
    canvas: init.canvas as HTMLCanvasElement,
    antialias: false,
    alpha: false,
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
  const view = createView();
  const surface = new THREE.RenderTarget(8, 8, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const fluid = backend === 'webgpu' ? createFluid(view, tier) : null;
  const body = fluid === null ? createSdfBody(view, tier.marchSteps) : null;

  const quad = (fragmentNode: THREE.Node): THREE.QuadMesh => {
    const material = new THREE.NodeMaterial();
    material.fragmentNode = fragmentNode;
    material.depthTest = false;
    material.depthWrite = false;
    return new THREE.QuadMesh(material);
  };
  const surfaceQuad = quad(fluid !== null ? fluid.fragment() : createSdfBodyFragment());
  const compositeQuad = quad(createComposite(view, surface.texture).fragment());

  function createSdfBodyFragment(): THREE.Node {
    if (body === null) throw new Error('No surface source.');
    return body.fragment();
  }

  const governor = new Governor({ ...DEFAULT_GOVERNOR, budgetMs: plan.budgetMs, levels: tier.levels, startLevel: tier.startLevel });
  const frames = new Series(900);
  const latency = new Series(900);
  const cpu = new Series(900);

  let cssWidth = Math.max(1, init.width);
  let cssHeight = Math.max(1, init.height);
  let dpr = Math.min(init.dpr, tier.maxDpr);
  let basis: CameraBasis = cameraBasis([0, 0, 4], [0, 0, 0], FOV_DEG, 1);
  const scaleNow = (): number => options.fixedScale ?? governor.scale;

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

  const frame = (now: number): void => {
    if (disposed) return;
    tick += 1;
    if (tick % plan.stride !== 0) return;
    const cpuStart = performance.now();
    const dtMs = lastNow === 0 ? plan.budgetMs : now - lastNow;
    if (lastNow !== 0) frames.push(dtMs);
    lastNow = now;
    const dt = Math.min(dtMs, 50) / 1000;
    timeS += dt;
    view.time.value = timeS;

    let pointerVelocity: Vec3 = [0, 0, 0];
    if (pending !== null) {
      latency.push(performance.timeOrigin + cpuStart - pending.epochMs);
      active = pending.active;
      const direction = rayDirection(basis, pending.x, pending.y);
      view.pointerOrigin.value.set(...basis.position);
      view.pointerDir.value.set(...direction);
      const distance = dot(scale(basis.position, -1), basis.forward) / dot(direction, basis.forward);
      const touch = add(basis.position, scale(direction, distance));
      if (lastTouch !== null && active) {
        const v = scale(sub(touch, lastTouch), 1 / (2 * DOMAIN_HALF * dt));
        const speed = length(v);
        pointerVelocity = speed > MAX_POINTER_SPEED ? scale(v, MAX_POINTER_SPEED / speed) : v;
      }
      lastTouch = active ? touch : null;
      pending = null;
    }
    strength += ((active ? 1 : 0) - strength) * (1 - Math.exp(-dt * (active ? 12 : 3)));
    view.pointerStrength.value = strength;

    if (fluid !== null) {
      const u = fluid.uniforms;
      u.pointerOrigin.value.set(...worldToDomain(basis.position, DOMAIN_HALF));
      u.pointerDir.value.copy(view.pointerDir.value);
      u.pointerPush.value = strength * POINTER_PUSH;
      u.pointerDrag.value = strength * POINTER_DRAG;
      u.pointerVelocity.value.set(...pointerVelocity);
      const steps = dtMs > TARGET_MS * 1.5 ? 2 : 1;
      for (let i = 0; i < steps; i += 1) renderer.compute(fluid.simulate);
      renderer.compute(fluid.present);
    } else if (body !== null) {
      body.update(timeS);
    }

    renderer.setRenderTarget(surface);
    surfaceQuad.render(renderer);
    renderer.setRenderTarget(null);
    compositeQuad.render(renderer);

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
  await renderer.setAnimationLoop(frame);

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
    resize(width, height, nextDpr) {
      cssWidth = Math.max(1, width);
      cssHeight = Math.max(1, height);
      dpr = Math.min(nextDpr, tier.maxDpr);
      layout();
      governor.pause(RESIZE_PAUSE_FRAMES);
    },
    pointer(sample) {
      pending = sample;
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
      surface.dispose();
      fluid?.volume.dispose();
      renderer.dispose();
    },
  };
}

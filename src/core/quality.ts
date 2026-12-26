export type BackendKind = 'webgpu' | 'webgl';

export interface DeviceHints {
  backend: BackendKind;
  mobile: boolean;
}

export interface QualityTier {
  name: 'fluid-desktop' | 'fluid-mobile' | 'body-desktop' | 'body-mobile';
  particles: number;
  grid: number;
  restDensity: number;
  bodyRadiusCells: number;
  maxDpr: number;
  levels: readonly number[];
  startLevel: number;
  marchSteps: number;
}

export const WORKGROUP = 64;
export const MIN_PARTICLES = 4096;
export const MAX_PARTICLES = 262144;

const LEVELS = [0.3, 0.36, 0.43, 0.5, 0.6, 0.72, 0.86, 1] as const;

export function roundParticles(n: number): number {
  const clamped = Math.min(Math.max(Number.isFinite(n) ? n : MIN_PARTICLES, MIN_PARTICLES), MAX_PARTICLES);
  return Math.ceil(clamped / WORKGROUP) * WORKGROUP;
}

export function restDensityFor(particles: number, radiusCells: number): number {
  const volume = (4 / 3) * Math.PI * radiusCells ** 3;
  return Math.min(Math.max(particles / volume, 1.5), 8);
}

export function radiusCellsFor(particles: number, restDensity: number): number {
  return Math.cbrt((3 * particles) / (4 * Math.PI * restDensity));
}

export function pickTier(hints: DeviceHints, particlesOverride: number | null = null): QualityTier {
  if (hints.backend === 'webgl') {
    return {
      name: hints.mobile ? 'body-mobile' : 'body-desktop',
      particles: 0,
      grid: 0,
      restDensity: 0,
      bodyRadiusCells: 0,
      maxDpr: hints.mobile ? 1.5 : 2,
      levels: LEVELS,
      startLevel: hints.mobile ? 2 : 4,
      marchSteps: hints.mobile ? 32 : 48,
    };
  }
  const grid = 64;
  const wanted = hints.mobile ? 17 : 20;
  const particles = roundParticles(particlesOverride ?? (hints.mobile ? 40960 : 102400));
  const restDensity = restDensityFor(particles, wanted);
  return {
    name: hints.mobile ? 'fluid-mobile' : 'fluid-desktop',
    particles,
    grid,
    restDensity,
    bodyRadiusCells: Math.min(radiusCellsFor(particles, restDensity), grid * 0.36),
    maxDpr: 2,
    levels: LEVELS,
    startLevel: hints.mobile ? 2 : 4,
    marchSteps: hints.mobile ? 56 : 72,
  };
}

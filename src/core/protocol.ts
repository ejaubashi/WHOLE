import type { FrameSummary, SeriesSummary } from './frameStats';
import type { BackendKind } from './quality';

export interface EngineOptions {
  backend: 'auto' | BackendKind;
  particles: number | null;
  fixedScale: number | null;
  mobile: boolean;
  wideGamut: boolean;
}

export interface EngineInfo {
  backend: BackendKind;
  tier: string;
  particles: number;
  grid: number;
  gpuTiming: boolean;
  colorSpace: 'srgb' | 'display-p3';
}

export interface EngineStats {
  frames: FrameSummary;
  budgetMs: number;
  latencyMs: SeriesSummary;
  cpuMs: SeriesSummary;
  gpuMs: number | null;
  scale: number;
  level: number;
  surfaceWidth: number;
  surfaceHeight: number;
  canvasWidth: number;
  canvasHeight: number;
}

export interface PointerSample {
  x: number;
  y: number;
  active: boolean;
  epochMs: number;
}

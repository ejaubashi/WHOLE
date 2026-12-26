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

export type ToWorker =
  | { type: 'init'; canvas: OffscreenCanvas; width: number; height: number; dpr: number; options: EngineOptions }
  | { type: 'resize'; width: number; height: number; dpr: number }
  | { type: 'pointer'; sample: PointerSample }
  | { type: 'resetStats' }
  | { type: 'dispose' };

export type FromWorker =
  | { type: 'ready'; info: EngineInfo }
  | { type: 'stats'; stats: EngineStats }
  | { type: 'error'; message: string };

export interface EngineHost {
  readonly info: EngineInfo;
  readonly mode: 'main' | 'worker';
  resize(width: number, height: number, dpr: number): void;
  pointer(sample: PointerSample): void;
  resetStats(): void;
  stats(): EngineStats | null;
  dispose(): void;
}

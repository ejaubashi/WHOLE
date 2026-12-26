import type { EngineHost, EngineOptions } from '@/core/protocol';
import { createEngine } from '@/engine/createEngine';

export async function createMainHost(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
  options: EngineOptions,
): Promise<EngineHost> {
  const engine = await createEngine({ canvas, width, height, dpr, options });
  return {
    info: engine.info,
    mode: 'main',
    resize: engine.resize,
    pointer: engine.pointer,
    resetStats: engine.resetStats,
    stats: engine.stats,
    dispose: engine.dispose,
  };
}

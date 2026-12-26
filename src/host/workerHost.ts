import type { EngineHost, EngineOptions, EngineStats, FromWorker, ToWorker } from '@/core/protocol';

export const workerRenderingSupported = (): boolean =>
  typeof Worker !== 'undefined' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  'transferControlToOffscreen' in HTMLCanvasElement.prototype;

export function createWorkerHost(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
  options: EngineOptions,
): Promise<EngineHost> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    const send = (message: ToWorker, transfer: Transferable[] = []): void => worker.postMessage(message, transfer);
    let latest: EngineStats | null = null;

    worker.addEventListener('message', (event: MessageEvent<FromWorker>) => {
      const message = event.data;
      if (message.type === 'stats') {
        latest = message.stats;
      } else if (message.type === 'error') {
        worker.terminate();
        reject(new Error(message.message));
      } else {
        resolve({
          info: message.info,
          mode: 'worker',
          resize: (w, h, d) => send({ type: 'resize', width: w, height: h, dpr: d }),
          pointer: (sample) => send({ type: 'pointer', sample }),
          resetStats: () => {
            latest = null;
            send({ type: 'resetStats' });
          },
          stats: () => latest,
          dispose: () => {
            send({ type: 'dispose' });
            setTimeout(() => worker.terminate(), 100);
          },
        });
      }
    });
    worker.addEventListener('error', (event) => {
      worker.terminate();
      reject(new Error(event.message || 'The render worker failed to start.'));
    });

    const offscreen = canvas.transferControlToOffscreen();
    send({ type: 'init', canvas: offscreen, width, height, dpr, options }, [offscreen]);
  });
}

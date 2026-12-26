import type { FromWorker, ToWorker } from '@/core/protocol';
import { createEngine, type Engine } from '@/engine/createEngine';

let engine: Engine | null = null;
const post = (message: FromWorker): void => self.postMessage(message);

self.addEventListener('message', (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  switch (message.type) {
    case 'init':
      createEngine(message)
        .then((created) => {
          engine = created;
          post({ type: 'ready', info: created.info });
          setInterval(() => {
            if (engine !== null) post({ type: 'stats', stats: engine.stats() });
          }, 250);
        })
        .catch((error: unknown) => {
          post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
        });
      break;
    case 'resize':
      engine?.resize(message.width, message.height, message.dpr);
      break;
    case 'pointer':
      engine?.pointer(message.sample);
      break;
    case 'resetStats':
      engine?.resetStats();
      break;
    case 'dispose':
      engine?.dispose();
      engine = null;
      break;
  }
});

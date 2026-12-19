import { CustomChessEngine } from './customEngine';

const engine = new CustomChessEngine();

self.onmessage = (event: MessageEvent) => {
  const message = event.data as {
    id: number;
    type: 'search' | 'stop';
    fen?: string;
    depth?: number;
    time?: number;
  };

  if (message.type === 'stop') {
    engine.stop();
    self.postMessage({ id: message.id, type: 'stopped' });
    return;
  }

  if (message.type === 'search' && message.fen) {
    try {
      const result = engine.search(message.fen, message.depth || 8, message.time || 1000);
      self.postMessage({ id: message.id, type: 'result', result });
    } catch (error) {
      self.postMessage({
        id: message.id,
        type: 'error',
        error: error instanceof Error ? error.message : 'Search failed',
      });
    }
  }
};

self.postMessage({ type: 'ready' });

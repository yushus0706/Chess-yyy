import type { EngineConfig, EngineType } from '../types/chess';
import type { SearchResult } from '../engine/customEngine';

export class ChessEngine {
  private worker: Worker | null = null;
  private config: EngineConfig;
  private pending = new Map<number, (result: SearchResult) => void>();
  private messageId = 0;
  private ready = false;
  private protocolWaiters = new Map<string, () => void>();
  private bestMoveWaiter: ((result: SearchResult) => void) | null = null;
  private currentEvaluation = 0;

  constructor(config: EngineConfig = { type: 'custom', depth: 8, skillLevel: 10 }) {
    this.config = config;
  }

  async initialize(): Promise<void> {
    if (this.ready) return;

    this.worker = this.config.type === 'stockfish'
      ? new Worker(`${import.meta.env.BASE_URL}vendor/stockfish/stockfish-19-asm.js`)
      : new Worker(new URL('../engine/customEngine.worker.ts', import.meta.url), { type: 'module' });

    await new Promise<void>((resolve, reject) => {
      if (!this.worker) return reject(new Error('Engine worker unavailable'));
      this.worker.onmessage = (event) => {
        if (this.config.type === 'stockfish') {
          this.handleUciMessage(String(event.data));
          return;
        }
        if (event.data.type === 'ready') {
          this.ready = true;
          resolve();
          return;
        }
        if (event.data.type === 'result') {
          const callback = this.pending.get(event.data.id);
          if (callback) {
            callback(event.data.result as SearchResult);
            this.pending.delete(event.data.id);
          }
        }
        if (event.data.type === 'error') {
          const callback = this.pending.get(event.data.id);
          callback?.({
            move: '0000',
            evaluation: 0,
            depth: 0,
            nodes: 0,
          });
          this.pending.delete(event.data.id);
        }
      };
      this.worker.onerror = (error) => reject(error);

      if (this.config.type === 'stockfish') {
        this.protocolWaiters.set('uciok', () => {
          this.worker?.postMessage('isready');
          this.protocolWaiters.set('readyok', () => {
            this.ready = true;
            resolve();
          });
        });
        this.worker.postMessage('uci');
      }
    });

    if (this.config.type === 'stockfish' && this.config.skillLevel !== undefined) {
      this.worker?.postMessage(`setoption name Skill Level value ${this.config.skillLevel}`);
    }
  }

  private handleUciMessage(line: string): void {
    const cpMatch = line.match(/\bscore cp (-?\d+)/);
    const mateMatch = line.match(/\bscore mate (-?\d+)/);
    if (cpMatch) this.currentEvaluation = Number(cpMatch[1]);
    else if (mateMatch) this.currentEvaluation = Number(mateMatch[1]) > 0 ? 30000 : -30000;

    for (const token of ['uciok', 'readyok']) {
      if (line.trim() === token) {
        const waiter = this.protocolWaiters.get(token);
        this.protocolWaiters.delete(token);
        waiter?.();
      }
    }

    if (!line.startsWith('bestmove ')) return;
    const parts = line.trim().split(/\s+/);
    const move = parts[1] || '0000';
    const waiter = this.bestMoveWaiter;
    this.bestMoveWaiter = null;
    waiter?.({ move, evaluation: this.currentEvaluation, depth: 0, nodes: 0 });
  }

  async setOption(_name: string, _value: string | number): Promise<void> {}

  async getBestMove(
    fen: string,
    _moves: string[] = [],
    options: { depth?: number; nodes?: number; time?: number } = {},
  ): Promise<{ move: string; evaluation: number; depth?: number; nodes?: number }> {
    await this.initialize();
    if (!this.worker) throw new Error('Engine not initialized');

    if (this.config.type === 'stockfish') {
      const uciMove = await new Promise<string>((resolve, reject) => {
        this.currentEvaluation = 0;
        const timer = window.setTimeout(() => {
          this.bestMoveWaiter = null;
          reject(new Error('Stockfish search timed out'));
        }, Math.max(10000, (options.time || 1000) * 4));
        this.bestMoveWaiter = (result) => {
          window.clearTimeout(timer);
          resolve(result.move);
        };
        this.worker?.postMessage(`position fen ${fen}`);
        const go = options.time ? `go movetime ${options.time}` : `go depth ${options.depth || this.config.depth || 12}`;
        this.worker?.postMessage(go);
      });
      return { move: uciMove, evaluation: this.currentEvaluation };
    }

    const skillDepth = this.config.skillLevel === undefined
      ? (options.depth || this.config.depth || 8)
      : Math.max(2, Math.min(12, Math.ceil(this.config.skillLevel * 0.6)));

    const id = ++this.messageId;
    const result = await new Promise<SearchResult>((resolve) => {
      this.pending.set(id, resolve);
      this.worker?.postMessage({
        id,
        type: 'search',
        fen,
        depth: options.depth || skillDepth,
        time: options.time || 1000,
      });
    });

    return {
      move: result.move,
      evaluation: result.evaluation,
      depth: result.depth,
      nodes: result.nodes,
    };
  }

  async evaluatePosition(fen: string, moves: string[] = [], depth = 8): Promise<number> {
    const result = await this.getBestMove(fen, moves, { depth });
    return result.evaluation;
  }

  setSkillLevel(level: number): void {
    this.config.skillLevel = Math.max(0, Math.min(20, level));
    if (this.ready && this.config.type === 'stockfish') {
      this.worker?.postMessage(`setoption name Skill Level value ${this.config.skillLevel}`);
    }
  }

  setElo(elo: number): void {
    this.setSkillLevel(Math.max(0, Math.min(20, Math.floor((elo - 400) / 140))));
  }

  stop(): void {
    if (!this.worker) return;
    const id = ++this.messageId;
    this.worker.postMessage({ id, type: 'stop' });
  }

  terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.pending.clear();
  }

  isReady(): boolean {
    return this.ready;
  }
}

const engineInstances = new Map<EngineType, ChessEngine>();

export function getChessEngine(config?: EngineConfig): ChessEngine {
  const type = config?.type || 'custom';
  let engine = engineInstances.get(type);
  if (!engine) {
    engine = new ChessEngine(config || { type });
    engineInstances.set(type, engine);
  }
  return engine;
}

export function destroyChessEngine(): void {
  for (const engine of engineInstances.values()) engine.terminate();
  engineInstances.clear();
}

export type { SearchResult };
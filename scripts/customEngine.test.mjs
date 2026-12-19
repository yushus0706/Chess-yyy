import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import { CustomChessEngine } from '../src/engine/customEngine.ts';
import { BotPlayer } from '../src/utils/botSystem.ts';
import { getFenAtMove, parsePgn } from '../src/utils/fenUtils.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('matches reference perft counts from the starting position', () => {
  const engine = new CustomChessEngine();
  assert.equal(engine.perft(START_FEN, 1), 20);
  assert.equal(engine.perft(START_FEN, 2), 400);
  assert.equal(engine.perft(START_FEN, 3), 8902);
});

test('generates castling moves and matches a castling-position reference', () => {
  const fen = 'r3k2r/p1ppqpb1/bn2pnp1/2pP4/1p2P3/2N2N2/PPQBBPPP/R3K2R w KQkq - 0 1';
  const engine = new CustomChessEngine();
  const reference = new Chess(fen);
  assert.equal(engine.perft(fen, 1), reference.perft(1));
  assert.equal(engine.perft(fen, 2), reference.perft(2));
});

test('matches reference counts in en-passant and promotion positions', () => {
  const fens = [
    '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
    'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
  ];
  const engine = new CustomChessEngine();
  for (const fen of fens) {
    const reference = new Chess(fen);
    assert.equal(engine.perft(fen, 1), reference.perft(1));
    assert.equal(engine.perft(fen, 2), reference.perft(2));
  }
});

test('parses PGN with a custom FEN and reconstructs each position', () => {
  const pgn = '[Event "custom start"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n[Result "*"]\n\n1. e4 Ke7 *';
  const game = parsePgn(pgn);
  assert.equal(game.initialFen, '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  assert.equal(game.moves.length, 2);
  assert.equal(getFenAtMove(game, 0), game.initialFen);
  assert.equal(getFenAtMove(game, 1).split(' ')[1], 'b');
});

test('search returns a legal move and finite evaluation', () => {
  const engine = new CustomChessEngine();
  const result = engine.search(START_FEN, 3, 500);
  const position = new Chess(START_FEN);
  assert.doesNotThrow(() => position.move({
    from: result.move.slice(0, 2),
    to: result.move.slice(2, 4),
    promotion: result.move[4],
  }));
  assert.ok(Number.isFinite(result.evaluation));
});

test('bot returns a legal move when its engine fails on the opening position', async () => {
  const bot = new BotPlayer({ name: 'Test Bot', elo: 800, level: 1, style: 'balanced' });
  const originalGetBestMove = bot.engine.getBestMove;
  const originalConsoleError = console.error;
  bot.engine.getBestMove = async () => { throw new Error('Engine unavailable'); };
  console.error = () => {};

  try {
    const move = await bot.getBestMove({ fen: START_FEN, moves: [] }, 100);
    assert.ok(move);
    assert.doesNotThrow(() => new Chess(START_FEN).move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    }));
  } finally {
    bot.engine.getBestMove = originalGetBestMove;
    console.error = originalConsoleError;
  }
});
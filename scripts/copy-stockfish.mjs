import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('node_modules/stockfish/bin');
const destination = resolve('public/vendor/stockfish');
const files = ['stockfish-19-asm.js'];

mkdirSync(destination, { recursive: true });
for (const file of files) {
  copyFileSync(resolve(source, file), resolve(destination, file));
}

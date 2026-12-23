import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { Engine } from '../app/lib/engine.js';

const bin = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url));
export const nodeEngine = () => new Engine((onLine) => {
  const p = spawn(process.execPath, [bin], { stdio: ['pipe', 'pipe', 'ignore'] });
  createInterface({ input: p.stdout }).on('line', onLine);
  return { send: (t) => p.stdin.write(t + '\n'), close: () => p.kill() };
});

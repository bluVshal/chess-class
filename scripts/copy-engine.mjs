// Copies the single-threaded Stockfish build into /public so Vite can serve it as a worker.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'engine');
mkdirSync(out, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(join(root, 'node_modules', 'stockfish', 'bin', f), join(out, f));
}
copyFileSync(join(root, 'node_modules', 'stockfish', 'Copying.txt'), join(out, 'LICENSE-GPL-3.0.txt'));

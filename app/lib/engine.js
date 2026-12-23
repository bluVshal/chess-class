// UCI engine wrapper. `makeTransport(onLine)` returns { send, close }, so the same code
// drives a Web Worker in the browser and a child process in the tests.

export function parseInfo(line) {
  if (!line.startsWith('info ') || !line.includes(' pv ') || /(upper|lower)bound/.test(line)) return null;
  const num = (k) => { const m = line.match(new RegExp(` ${k} (-?\\d+)`)); return m ? +m[1] : undefined; };
  const pv = line.split(' pv ')[1].trim().split(/\s+/);
  return { rank: num('multipv') ?? 1, depth: num('depth'), cp: num('cp'), mate: num('mate'), pv, move: pv[0] };
}

export class Engine {
  constructor(makeTransport) {
    this.waiters = [];
    this.queue = Promise.resolve();
    this.options = {};
    this.io = makeTransport((l) => this.onLine(l), (e) => this.fail(e));
    this.ready = this.command('uci', 'uciok');
    this.ready.catch(() => {});
  }
  onLine(line) {
    const w = this.waiters[0];
    if (!w) return;
    w.onLine?.(line);
    if (line.startsWith(w.until)) { this.waiters.shift(); w.resolve(line); }
  }
  fail(error) {
    this.dead = error;
    this.waiters.splice(0).forEach((w) => w.reject(error));
  }
  command(text, until, onLine) {
    if (this.dead) return Promise.reject(this.dead);
    return new Promise((resolve, reject) => {
      this.waiters.push({ until, onLine, resolve, reject });
      this.io.send(text);
    });
  }
  setOption(name, value) {
    if (this.options[name] === value) return;
    this.options[name] = value;
    this.io.send(`setoption name ${name} value ${value}`);
  }
  /** Searches run one at a time. Resolves to { best, lines }, scores from the side to move. */
  search(fen, { multipv = 1, depth, nodes, movetime, elo } = {}) {
    const run = async () => {
      await this.ready;
      this.setOption('MultiPV', multipv);
      this.setOption('UCI_LimitStrength', elo ? 'true' : 'false');
      if (elo) this.setOption('UCI_Elo', elo);
      this.io.send(`position fen ${fen}`);
      const lines = [];
      const go = ['go', depth && `depth ${depth}`, nodes && `nodes ${nodes}`, movetime && `movetime ${movetime}`].filter(Boolean).join(' ');
      const end = await this.command(go, 'bestmove', (l) => {
        const i = parseInfo(l);
        if (i) lines[i.rank - 1] = i;
      });
      return { best: end.split(' ')[1], lines: lines.filter(Boolean) };
    };
    const p = this.queue.then(run);
    this.queue = p.catch(() => {});
    return p;
  }
  close() { this.io.close(); this.fail(new Error('Engine closed')); }
}

export function workerTransport(onLine, onError) {
  const w = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`);
  w.onmessage = (e) => String(e.data).split('\n').forEach((l) => l && onLine(l));
  w.onerror = (e) => onError(new Error(e.message || 'The chess engine could not start'));
  return { send: (t) => w.postMessage(t), close: () => w.terminate() };
}

let shared;
/** One long-lived engine for play and hints; replaced if it ever crashes. */
export function sharedEngine() {
  if (!shared || shared.dead) shared = new Engine(workerTransport);
  return shared;
}

const lerp = (x, x0, x1, y0, y1) => y0 + (y1 - y0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));

/** Below Stockfish's own 1320 minimum we pick a human-looking weaker move ourselves. */
export function pickWeakMove(lines, legal, elo, win, rnd = Math.random) {
  if (rnd() < lerp(elo, 300, 1300, 0.28, 0)) return legal[Math.floor(rnd() * legal.length)];
  const T = lerp(elo, 300, 1300, 16, 2.5);
  const top = win(lines[0]);
  const weights = lines.map((l) => Math.exp((win(l) - top) / T));
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lines.length; i++) if ((r -= weights[i]) <= 0) return lines[i].move;
  return lines[0].move;
}

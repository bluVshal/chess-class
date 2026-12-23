// Browser checks against a running preview server.
// Usage: npm run build && npm run preview, then: node tests/e2e.mjs [screenshot folder]
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const base = process.env.URL ?? 'http://localhost:4173', out = process.argv[2], only = process.argv[3];
if (out) mkdirSync(out, { recursive: true });
const puzzles = JSON.parse(readFileSync(new URL('../app/data/puzzles.json', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const profile = (over = {}) => ({ onboarded: true, rating: 640, peak: 640, startRating: 600, ratedGames: 3, history: [600, 620, 611, 640].map((r, i) => ({ t: i, r })), puzzleRating: 700, puzzleCount: 0, puzzles: {}, equipped: { board: 'vinyl', pieces: 'plastic', backdrop: 'hall' }, watched: {}, games: [], current: null, unlocked: [], voice: false, view: 'angle', ...over });

async function open(path, state, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  if (state) await ctx.addInitScript((s) => { if (!localStorage.getItem('hobbs-on-chess')) localStorage.setItem('hobbs-on-chess', JSON.stringify({ state: s, version: 1 })); }, state);
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.problems = []; // THREE.Clock is a deprecation notice from inside react-three-fiber
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('THREE.Clock') && page.problems.push(m.text()));
  await page.goto(`${base}/#/${path}`);
  page.shot = async (n) => { if (out) await page.screenshot({ path: `${out}/${n}.png` }); };
  page.fen = () => page.locator('.board3d').getAttribute('data-fen');
  page.type_ = async (m) => { await page.getByLabel(/Type a move/).fill(m); await page.keyboard.press('Enter'); };
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('hobbs-on-chess')).state);
  return page;
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const scenarios = {
  async lesson() {
    const p = await open('');
    await p.waitForTimeout(700); await p.shot('01-onboarding');
    await p.getByRole('button', { name: /New to chess/ }).click();
    await p.waitForTimeout(900); await p.shot('02-channel');
    await p.locator('.hero').click();
    await p.getByRole('button', { name: 'Play lesson' }).waitFor(); await p.waitForTimeout(1200); await p.shot('03-watch');
    await p.getByLabel('Turn voice off').click();
    await p.getByLabel('Speed').selectOption('2');
    await p.getByRole('button', { name: 'Play lesson' }).click();
    await p.getByText('Your turn.').waitFor({ timeout: 40000 }); await p.waitForTimeout(600); await p.shot('04-ask');
    await p.type_('Ke2'); await p.getByText(/legal, but/).waitFor();
    await p.type_('Nxd5'); await p.getByText('Yes, Nxd5.').waitFor();
    await p.waitForTimeout(1500); assert.match(await p.fen(), /3p4/);
    await p.getByLabel('Position in lesson').fill('1');
    await p.waitForTimeout(500); assert.match(await p.fen(), /^rnbqkbnr/);
    return p;
  },
  async voice() {
    const p = await open('watch/scholars', profile({ voice: true }));
    await p.getByRole('button', { name: 'Play lesson' }).click();
    await p.waitForTimeout(16000);
    const t = await p.locator('.time').textContent(); console.log('  voice on, time after 16 s:', t);
    assert.ok(+t.slice(2, 4) > 4, 'lesson moves on with voice enabled');
    return p;
  },
  async rated() {
    const p = await open('play', profile({ rating: 690, peak: 690, current: { elo: 700, rated: true, color: 'w', sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6'] } }));
    await p.waitForTimeout(1500); await p.shot('05-game');
    await p.type_('Qxf7#');
    await p.getByText('New in your locker').waitFor({ timeout: 15000 }); await p.waitForTimeout(1000); await p.shot('06-unlock');
    await p.getByRole('button', { name: 'Use it' }).first().click(); await p.getByRole('button', { name: 'Done' }).click();
    await p.getByText('What you did well').waitFor({ timeout: 30000 }); await p.waitForTimeout(500); await p.shot('07-review-win');
    const s = await p.saved(); assert.equal(s.rating, 711); assert.equal(s.equipped.board, 'maple'); assert.equal(s.games.length, 1);
    return p;
  },
  async loss() {
    const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2'];
    const p = await open('play', profile({ equipped: { board: 'maple', pieces: 'boxwood', backdrop: 'library' }, current: { elo: 1500, rated: true, color: 'w', sans } }));
    await p.getByText(/You lost by checkmate/).first().waitFor({ timeout: 20000 });
    await p.getByText('What to work on').waitFor({ timeout: 40000 }); await p.waitForTimeout(500); await p.shot('08-review-loss');
    await p.locator('.moments button').first().click(); await p.waitForTimeout(900); await p.shot('09-moment');
    const own = p.getByRole('link', { name: /from this game/ });
    if (await own.count()) { await own.click(); await p.getByText('From your game').waitFor(); await p.waitForTimeout(900); await p.shot('10-own-puzzle'); const g = (await p.saved()).games[0].report.puzzles[0]; await p.type_(new Chess(g.fen).move({ from: g.solution[0].slice(0, 2), to: g.solution[0].slice(2, 4), promotion: g.solution[0][4] }).san); await p.getByRole('button', { name: 'Next puzzle' }).waitFor(); }
    return p;
  },
  async practice() {
    const p = await open('play', profile());
    await p.getByRole('button', { name: 'White', exact: true }).click(); await p.shot('11-setup');
    await p.getByRole('button', { name: 'Practice' }).click(); await p.getByRole('button', { name: 'Start game' }).click();
    await p.getByRole('button', { name: 'View from above' }).click(); await p.waitForTimeout(1500);
    const b = await p.locator('.board3d').boundingBox();
    // From above the board is centred; find one square's size by projecting with the camera's numbers.
    const h = Math.max(1, 1 / (b.width / b.height)), sq = b.height / (2 * Math.tan((19 * Math.PI) / 180) * 14.6 * h);
    const at = (f, r) => [b.x + b.width / 2 + (f - 3.5) * sq, b.y + b.height / 2 + (3.5 - r) * sq];
    await p.mouse.move(...at(4, 1)); await p.mouse.down(); await p.mouse.move(...at(4, 2), { steps: 4 }); await p.mouse.move(...at(4, 3), { steps: 4 }); await p.mouse.up();
    await p.waitForFunction(() => document.querySelectorAll('.moves b')[1]?.textContent, null, { timeout: 10000 });
    assert.equal(await p.locator('.moves b').first().textContent(), 'e4');
    await p.waitForTimeout(500); await p.mouse.click(...at(6, 0)); await p.waitForTimeout(300); await p.shot('12-top-select'); await p.mouse.click(...at(5, 2));
    await p.waitForFunction(() => document.querySelectorAll('.moves b')[3]?.textContent, null, { timeout: 10000 });
    assert.equal(await p.locator('.moves b').nth(2).textContent(), 'Nf3');
    await p.getByRole('button', { name: 'Hint' }).click(); await p.getByText(/I like/).waitFor({ timeout: 10000 });
    await p.getByRole('button', { name: 'Take back' }).click(); assert.equal((await p.saved()).current.sans.length, 2);
    await p.getByRole('button', { name: 'Resign' }).click(); await p.getByRole('button', { name: 'Yes, resign' }).click();
    await p.getByText('Practice game').waitFor(); assert.equal((await p.saved()).rating, 640);
    return p;
  },
  async puzzle() {
    const p = await open('puzzles?theme=fork', profile());
    await p.getByText(/Find the best move/).waitFor(); await p.waitForTimeout(1800); await p.shot('13-puzzle');
    const fen = await p.fen();
    const pz = puzzles.find((x) => { const c = new Chess(x.fen); c.move({ from: x.moves[0].slice(0, 2), to: x.moves[0].slice(2, 4), promotion: x.moves[0][4] }); return c.fen() === fen; });
    assert.ok(pz, 'shown puzzle is in the set');
    const c = new Chess(fen);
    for (let i = 1; i < pz.moves.length; i++) { const m = pz.moves[i], san = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san; if (i % 2) await p.type_(san); else await p.waitForTimeout(900); }
    await p.getByText(/Puzzle rating up/).waitFor();
    await p.getByRole('button', { name: 'Next puzzle' }).click(); await p.waitForTimeout(1500);
    await p.getByRole('button', { name: 'Show the answer' }).click(); await p.getByText(/The answer is/).waitFor();
    assert.equal((await p.saved()).puzzleCount, 2);
    return p;
  },
  async locker() {
    const p = await open('locker', profile());
    for (const [i, set] of [['Marble', 'Cut crystal', 'Orbit'], ['Rosewood', 'Brass and steel', 'Northern lights'], ['Frosted glass', 'Modern', 'Alpine morning'], ['Slate and brass', 'Carved stone', 'Park at dusk']].entries()) {
      for (const n of set) await p.getByRole('button', { name: n }).click();
      await p.waitForTimeout(900); await p.shot(`14-locker-${i}`);
    }
    const e = (await p.saved()).equipped; assert.equal(e.board, 'vinyl'); assert.equal(e.pieces, 'plastic'); assert.equal(e.backdrop, 'dusk');
    await p.goto(`${base}/#/progress`); await p.getByText('Your plan at 640').waitFor(); await p.waitForTimeout(400); await p.shot('15-progress');
    return p;
  },
  async mobile() {
    const p = await open('', profile(), { width: 390, height: 844 });
    const pages = ['', 'watch/fork', 'play', 'puzzles', 'progress', 'locker'];
    for (const x of pages) { await p.goto(`${base}/#/${x}`); await p.waitForTimeout(1300); await p.shot(`16-mobile-${x.replace('/', '-') || 'home'}`); assert.ok((await wide(p)) <= 0, `no sideways scroll on /${x}`); }
    return p;
  },
};
let failed = 0;
await Promise.all(Object.entries(scenarios).filter(([n]) => !only || only.split(',').includes(n)).map(async ([name, run]) => {
  const t = Date.now();
  try { const p = await run(); assert.deepEqual([...new Set(p.problems)], [], 'console is clean'); console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message.slice(0, 900)}`); }
}));
await browser.close();
process.exit(failed ? 1 : 0);

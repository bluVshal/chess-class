// Browser checks against a running preview server.
// Usage: npm run build && npm run preview, then: node tests/e2e.mjs [screenshot folder]
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { PerspectiveCamera, Vector3 } from 'three';

const base = process.env.URL ?? 'http://localhost:4173', out = process.argv[2], only = process.argv[3];
if (out) mkdirSync(out, { recursive: true });
const puzzles = JSON.parse(readFileSync(new URL('../app/data/puzzles.json', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const profile = (over = {}) => ({ onboarded: true, rating: 640, peak: 640, startRating: 600, ratedGames: 3, history: [600, 620, 611, 640].map((r, i) => ({ t: i, r })), puzzleRating: 700, puzzleCount: 0, puzzles: {}, equipped: { board: 'vinyl', pieces: 'plastic', backdrop: 'hall' }, watched: {}, games: [], current: null, unlocked: [], voice: false, view: 'angle', ...over });

const outside = new Set();
async function open(path, state, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  ctx.on('request', (r) => { if (/^http/.test(r.url()) && new URL(r.url()).origin !== base) outside.add(r.url()); });
  if (state) await ctx.addInitScript(() => { if (!localStorage.getItem('test-seeded')) { localStorage.setItem('test-seeded', '1'); localStorage.setItem('hobbs-session', 'guest'); } });
  if (state) await ctx.addInitScript((s) => { if (!localStorage.getItem('hobbs-on-chess')) localStorage.setItem('hobbs-on-chess', JSON.stringify({ state: s, version: 1 })); }, state);
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.problems = []; // THREE.Clock is a deprecation notice from inside react-three-fiber
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('THREE.Clock') && page.problems.push(m.text()));
  await page.goto(`${base}/#/${path}`);
  page.shot = async (n) => { if (out) await page.screenshot({ path: `${out}/${n}.png` }); };
  page.fen = () => page.locator('[data-fen]').getAttribute('data-fen');
  page.type_ = async (m) => { await page.getByLabel(/Type a move/).fill(m); await page.keyboard.press('Enter'); };
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('hobbs-on-chess')).state);
  return page;
}
/** Text on the page whose contrast with the solid colour behind it is below the WCAG AA level. */
const faint = (p) => p.evaluate(() => {
  const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m[3] ?? 1 }; };
  const lum = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg, .thumb, [data-fen], :disabled') || !e.checkVisibility({ opacityProperty: true })) continue;
    const field = /INPUT|SELECT/.test(e.tagName) && !['checkbox', 'range', 'file'].includes(e.type);
    if (!field && ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    let b = e, bg; while (b && !(bg = rgb(getComputedStyle(b).backgroundColor)).a) b = b.parentElement;
    const s = getComputedStyle(e), size = parseFloat(s.fontSize), need = size >= 24 || (size >= 18.6 && s.fontWeight >= 700) ? 3 : 4.5;
    const [x, y] = [lum(rgb(s.color).c), lum(b ? bg.c : [255, 255, 255])].sort((m, n) => n - m), ratio = (x + 0.05) / (y + 0.05);
    if (ratio < need) bad.add(`${e.tagName}.${e.className} "${(e.textContent || e.placeholder || '').trim().slice(0, 24)}" ${ratio.toFixed(1)}`);
  }
  return [...bad];
});
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const scenarios = {
  async lesson() {
    const p = await open('');
    await p.getByRole('button', { name: 'Continue without signing in' }).click(); await p.getByText('Hello, I’m Coach Hobbs').waitFor();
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
    { const s = await p.saved(); assert.equal(s.puzzleCount, 2); assert.equal(Object.values(s.activity)[0].puzzles, 2); }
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
  async account() {
    const p = await open('progress', profile({ rating: 655 }));
    await p.getByRole('link', { name: 'Account: Guest' }).click(); await p.getByRole('button', { name: 'Sign in or create a profile' }).click();
    await p.getByText('Create your profile').waitFor();
    { const form = await p.locator('.login-form').boundingBox(), rows = await Promise.all((await p.locator('.login-form .option').all()).map((x) => x.boundingBox()));
      assert.equal(rows.length, 3); rows.forEach((r, i) => assert.ok(r.x >= form.x && (!i || r.y >= rows[i - 1].y + rows[i - 1].height), 'checkboxes are stacked inside the form')); }
    await p.waitForTimeout(300); await p.shot('17-login');
    const fill = async (pw) => { await p.getByLabel('Name', { exact: true }).fill('Sam'); await p.getByLabel('Password', { exact: true }).fill(pw); };
    await fill('sample-pass-1'); await p.getByRole('button', { name: 'Create profile' }).click();
    await p.getByRole('link', { name: 'Account: Sam' }).waitFor(); assert.equal(await p.locator('.rating-chip b').textContent(), '655');
    await p.getByRole('link', { name: 'Account: Sam' }).click(); await p.getByText('Signed in as Sam').waitFor(); await p.shot('18-account');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download a backup' }).click()]);
    const b = JSON.parse(readFileSync(await dl.path(), 'utf8')); assert.equal(b.state.rating, 655);
    b.state.rating = 660;
    const file = p.locator('input[type=file]');
    await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('hello') }); await p.getByText('not a backup').waitFor();
    await file.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
    // A second tab on the same profile must follow the change, not overwrite it later.
    const tab = await p.context().newPage(); await tab.goto(`${base}/#/locker`); await tab.getByRole('button', { name: 'Navy vinyl' }).waitFor();
    await p.getByRole('button', { name: 'Replace my progress' }).click(); await p.getByText('Backup restored').waitFor();
    await tab.waitForFunction(() => document.querySelector('.rating-chip b').textContent === '660'); await tab.getByRole('button', { name: 'Navy vinyl' }).click();
    await p.waitForTimeout(400);
    const all = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage))), mine = Object.keys(all).find((k) => k.startsWith('hobbs-on-chess:'));
    const s = JSON.parse(all[mine]).state; assert.equal(s.rating, 660); assert.equal(s.equipped.board, 'navy');
    assert.equal(JSON.parse(all['hobbs-on-chess']).state.rating, 655, 'guest progress untouched'); assert.ok(!JSON.stringify(all).includes('sample-pass-1'));
    await tab.close();
    await p.getByRole('button', { name: 'Sign out' }).click(); await p.getByText('Welcome back').waitFor();
    await fill('wrong-pass'); await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await p.getByText('do not match').waitFor();
    await fill('sample-pass-1'); await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await p.getByText('Signed in as Sam').waitFor();
    return p;
  },
  async stats() {
    const seen = {}; puzzles.filter((x) => x.rating < 900).slice(0, 60).forEach((x, i) => { seen[x.id] = i % 3 ? 1 : 0; });
    const games = Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), date: i, color: 'w', elo: 650, rated: true, sans: ['e4'], result: 'win', reason: 'by resignation', delta: 5, before: 640,
      report: { accuracy: 84 - i * 3, improvements: [], moments: [], strengths: [], puzzles: [], moves: ['opening', 'middlegame', 'endgame'].flatMap((phase, k) => Array.from({ length: 12 }, () => ({ san: 'e4', color: 'w', phase, drop: 2 + k * 2 + i * 0.4 }))) } }));
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const p = await open('progress', profile({ puzzles: seen, puzzleCount: 60, games, activity: { [day]: { puzzles: 4, lessons: 1, games: 0 } } }));
    await p.getByText('4 of 10').waitFor(); await p.getByText('Accuracy in each reviewed game').waitFor(); assert.ok(await p.getByText(/on earlier games/).count());
    await p.waitForTimeout(400); if (out) await p.screenshot({ path: `${out}/19-progress.png`, fullPage: true });
    console.log('  saved data size:', await p.evaluate(() => Math.round(localStorage.getItem('hobbs-on-chess').length / 1024)), 'KB');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400); assert.ok((await wide(p)) <= 0); if (out) await p.screenshot({ path: `${out}/20-progress-mobile.png`, fullPage: true });
    await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(`${base}/#/`); await p.waitForTimeout(1200); await p.shot('21-home');
    return p;
  },
  async theme() {
    const seen = {}; puzzles.slice(0, 40).forEach((x, i) => { seen[x.id] = i % 3 ? 1 : 0; });
    const loss = { id: '7', date: 1, color: 'w', elo: 700, rated: true, sans: ['f3', 'e5', 'g4', 'Qh4#'], result: 'loss', reason: 'by checkmate', delta: -9, before: 649 };
    const p = await open('', profile({ puzzles: seen, games: [loss] }));
    const mode = () => p.evaluate(() => document.documentElement.dataset.theme), low = [];
    assert.equal(await mode(), 'light', 'follows the system by default');
    await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await p.emulateMedia({ colorScheme: 'light' }); await p.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    for (const want of ['light', 'dark']) {
      if (await mode() !== want) await p.getByRole('switch', { name: 'Dark theme' }).click();
      for (const x of ['review/7', '', 'watch/fork', 'play', 'puzzles', 'progress', 'locker', 'account']) {
        await p.goto(`${base}/#/${x}`);
        if (x === 'review/7') { await p.getByText('What to work on').waitFor(); await p.locator('.moments button').first().click(); }
        await p.waitForTimeout(700); assert.equal(await mode(), want);
        if (want === 'dark') await p.shot(`22-dark-${x.replace('/', '-') || 'home'}`);
        low.push(...(await faint(p)).map((t) => `${want} /${x}: ${t}`));
      }
    }
    await p.reload(); assert.equal(await mode(), 'dark', 'choice survives a reload');
    await p.goto(`${base}/#/account`); await p.getByRole('button', { name: /Sign in or create/ }).click(); await p.getByText('Create your profile').waitFor();
    assert.equal(await mode(), 'dark'); await p.shot('22-dark-login'); low.push(...(await faint(p)).map((t) => `login: ${t}`));
    await p.getByRole('switch', { name: 'Dark theme' }).click(); assert.equal(await mode(), 'light'); low.push(...(await faint(p)).map((t) => `light login: ${t}`));
    assert.deepEqual(low, [], 'all text is readable');
    await p.evaluate(() => { const x = document.createElement('p'); x.textContent = 'too faint'; x.style.cssText = 'color:#999;background:#aaa'; document.querySelector('main').append(x); });
    assert.ok((await faint(p)).some((t) => t.includes('too faint')), 'the contrast check can fail');
    return p;
  },
  async rotate() {
    const p = await open('play', profile({ current: { elo: 600, rated: true, color: 'w', sans: [] } }));
    const canvas = p.locator('.board3d canvas'), seat = async () => (await p.saved()).seat, settle = () => p.waitForTimeout(1000);
    // Where a square is on screen right now, from the camera the page reports.
    const at = async (sq) => {
      const b = await canvas.boundingBox(), [x, y, z, ty] = (await canvas.getAttribute('data-camera')).split(' ').map(Number), c = new PerspectiveCamera(38, b.width / b.height, 0.1, 100);
      c.position.set(x, y, z); c.lookAt(0, ty, 0); c.updateMatrixWorld();
      const v = new Vector3(sq.charCodeAt(0) - 100.5, 0.05, 4.5 - sq[1]).project(c); return [b.x + ((v.x + 1) / 2) * b.width, b.y + ((1 - v.y) / 2) * b.height];
    };
    const drag = async ([x, y], [u, v], button = 'left') => { await p.mouse.move(x, y); await p.mouse.down({ button }); await p.mouse.move((x + u) / 2, (y + v) / 2, { steps: 5 }); await p.mouse.move(u, v, { steps: 5 }); await p.mouse.up({ button }); };
    const plays = async (from, to, n) => { await drag(await at(from), await at(to)); await p.waitForFunction((k) => document.querySelectorAll('.moves b')[k]?.textContent, n * 2 + 1, { timeout: 15000 }); await settle(); };
    await canvas.waitFor(); await settle();
    const [x, y] = await at('d4');
    await drag([x, y], [x + 190, y - 60]); await settle();
    let s = await seat(); assert.ok(s.az < -1.3 && s.pol > 1, `turned to the side and lower: ${JSON.stringify(s)}`);
    assert.equal((await p.saved()).current.sans.length, 0, 'turning the board plays no move'); await p.shot('23-side');
    await plays('a2', 'a4', 0); assert.equal((await p.saved()).current.sans[0], 'a4', 'pieces drag correctly from the side');
    assert.deepEqual(await seat(), s, 'moving a piece does not turn the board');
    await p.reload(); await canvas.waitFor(); await settle(); assert.deepEqual(await seat(), s, 'seat is remembered');
    const own = await at('b1'); await drag(own, [own[0] + 220, own[1]], 'right'); await settle();
    assert.notDeepEqual(await seat(), s, 'right-drag turns the board even from a piece'); assert.equal((await p.saved()).current.sans.length, 2);
    await p.getByRole('button', { name: 'Reset view' }).click(); await settle(); assert.equal(await seat(), null);
    for (let i = 0; i < 4; i++) await p.getByRole('button', { name: 'Turn left' }).click();
    for (let i = 0; i < 9; i++) await p.getByRole('button', { name: 'Look from higher' }).click();
    await settle(); s = await seat(); assert.ok(Math.abs(Math.abs(s.az) - Math.PI) < 0.01 && s.pol < 0.01); await p.shot('24-far-side');
    await p.getByRole('button', { name: 'Look from lower' }).click(); await p.getByRole('button', { name: 'Look from lower' }).click(); await settle();
    await plays('h2', 'h3', 1); assert.equal((await p.saved()).current.sans[2], 'h3', 'pieces drag correctly from the far side');
    // Touch: a swipe turns a watched board, while an up-and-down swipe still scrolls the page.
    await p.setViewportSize({ width: 390, height: 700 }); await p.goto(`${base}/#/watch/fork`); await canvas.waitFor(); await settle();
    const cdp = await p.context().newCDPSession(p), before = await canvas.getAttribute('data-camera');
    const swipe = async (dx, dy) => { const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await t('touchStart', 190, 300); for (let i = 1; i <= 8; i++) await t('touchMove', 190 + (dx * i) / 8, 300 + (dy * i) / 8); await t('touchEnd'); await settle(); };
    await swipe(0, -150); assert.ok(await p.evaluate(() => scrollY) > 50, 'page scrolls'); assert.equal(await canvas.getAttribute('data-camera'), before);
    await p.evaluate(() => scrollTo(0, 0)); await swipe(120, 0); assert.notEqual(await canvas.getAttribute('data-camera'), before, 'swipe turns the board'); await p.shot('25-mobile-turned');
    return p;
  },
  async flat() {
    const p = await open('play', profile({ games: [{ id: '7', date: 1, color: 'b', elo: 700, rated: true, sans: ['f3', 'e5', 'g4', 'Qh4#'], result: 'win', reason: 'by checkmate', delta: 9, before: 631 }], current: { elo: 600, rated: true, color: 'w', sans: [] } }));
    const sans = async () => (await p.saved()).current.sans, svg = p.locator('.board2d svg');
    await p.getByRole('button', { name: 'Switch to the 2D board' }).click(); await svg.waitFor(); await p.waitForTimeout(500); await p.shot('26-flat');
    assert.equal(await p.locator('.board3d').count(), 0); assert.equal(await p.locator('.counter').count(), 32);
    // Column and row (from the top left) of a square, for each way the board can be turned.
    const spot = async (sq) => { let x = sq.charCodeAt(0) - 97, y = 8 - sq[1]; const n = +(await p.locator('.board2d').getAttribute('data-turn')); for (let i = 0; i < n; i++) [x, y] = [7 - y, x];
      return svg.evaluate((el, [u, v]) => { const q = new DOMPoint(u + 0.5, v + 0.5).matrixTransform(el.getScreenCTM()); return [q.x, q.y]; }, [x, y]); };
    const drag = async (a, b) => { await p.mouse.move(...(await spot(a))); await p.mouse.down(); await p.mouse.move(...(await spot(b)), { steps: 6 }); await p.mouse.up(); };
    const replied = async (n) => { await p.waitForFunction((k) => document.querySelectorAll('.moves b')[k]?.textContent, n * 2 - 1); await p.waitForTimeout(500); };
    await drag('e2', 'e5'); await p.waitForTimeout(400); assert.deepEqual(await sans(), [], 'illegal drop goes back');
    await drag('e2', 'e4'); await replied(1); assert.equal((await sans())[0], 'e4');
    await p.mouse.click(...(await spot('g1'))); await p.waitForTimeout(200); await p.shot('27-flat-select'); await p.mouse.click(...(await spot('f3'))); await replied(2); assert.equal((await sans())[2], 'Nf3');
    const fly = await p.evaluate(() => { const at = {}; document.querySelectorAll('.counter').forEach((g) => { const m = g.transform.baseVal.consolidate().matrix; if (getComputedStyle(g).opacity > 0.5) at[`${m.e.toFixed(1)},${m.f.toFixed(1)}`] = (at[`${m.e.toFixed(1)},${m.f.toFixed(1)}`] ?? 0) + 1; }); return at; });
    assert.ok(Object.values(fly).every((n) => n === 1) && fly['5.5,5.5'], 'one counter per square, knight on f3');
    await p.getByRole('button', { name: 'Turn left' }).click(); await p.waitForTimeout(500); assert.equal(await p.locator('.board2d').getAttribute('data-turn'), '1'); await p.shot('28-flat-turned');
    await drag('a2', 'a3'); await replied(3); assert.equal((await sans())[4], 'a3', 'pieces drag correctly on a turned board');
    await p.reload(); await svg.waitFor(); assert.equal(await p.locator('.board2d').getAttribute('data-turn'), '1', 'style and turn are remembered');
    await p.getByRole('button', { name: 'Reset view' }).click();
    // The same board on the other pages, in other sets.
    for (const [x, set] of [['locker', ['Rosewood', 'Brass and steel', 'Northern lights']], ['watch/fork', []], ['puzzles', []]]) {
      await p.goto(`${base}/#/${x}`); await svg.waitFor(); for (const n of set) await p.getByRole('button', { name: n }).click();
      await p.waitForTimeout(700); await p.shot(`29-flat-${x.split('/')[0]}`);
    }
    for (const [w, h] of [[1440, 900], [1000, 800], [390, 844]]) for (const x of ['play', 'puzzles', 'review/7', 'locker', 'watch/opening']) {
      await p.setViewportSize({ width: w, height: h }); await p.goto(`${base}/#/${x}`); await svg.waitFor(); await p.waitForTimeout(450); assert.ok((await wide(p)) <= 0);
      const covered = await p.evaluate(() => { const t = document.querySelector('.turns').getBoundingClientRect(); return [...document.querySelectorAll('.counter')].filter((c) => { const r = c.getBoundingClientRect(); return r.right > t.left && r.top < t.bottom - 1 && r.left < t.right && r.bottom > t.top; }).length; });
      assert.equal(covered, 0, `view buttons cover no piece: /${x} at ${w} px`); if (w === 390) await p.shot(`30-flat-mobile-${x.split('/')[0]}`);
    }
    await p.getByRole('button', { name: 'Switch to the 3D board' }).click(); await p.locator('.board3d canvas').waitFor();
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
const queue = Object.entries(scenarios).filter(([n]) => !only || only.split(',').includes(n));
const runOne = async ([name, run]) => {
  const t = Date.now();
  try { const p = await run(); assert.deepEqual([...new Set(p.problems)], [], 'console is clean'); await p.context().close(); console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message.slice(0, 900)}`); }
};
// Four at a time: each page runs a 3D scene, and more than that starves them all.
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await runOne(queue.shift()); }));
if (outside.size) { failed++; console.log('FAIL requests left the site:', [...outside]); } else console.log('ok   no requests to other sites');
await browser.close();
process.exit(failed ? 1 : 0);

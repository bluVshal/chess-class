// Every surface is painted on a canvas at run time, so there are no image files to load.
import * as THREE from 'three';

const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const memo = (fn) => { const m = new Map(); return (...a) => { const k = a.join('|'); if (!m.has(k)) m.set(k, fn(...a)); return m.get(k); }; };

function wood(ctx, x, y, w, h, base, dark, r, vertical) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = dark;
  const span = vertical ? w : h, len = vertical ? h : w, bend = (r() - 0.5) * 30;
  for (let i = 0; i < span; i += 2 + r() * 6) {
    ctx.globalAlpha = 0.08 + r() * 0.24; ctx.lineWidth = 0.6 + r() * 2;
    ctx.beginPath();
    for (let j = 0; j <= 6; j++) {
      const a = (len * j) / 6, b = i + Math.sin((j / 6) * Math.PI) * bend * (0.4 + i / span) + r();
      vertical ? ctx.lineTo(x + b, y + a) : ctx.lineTo(x + a, y + b);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function marble(ctx, x, y, w, h, base, vein, r) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = vein;
  for (let i = 0; i < 7; i++) {
    let px = x + r() * w, py = y - 10; const lean = (r() - 0.5) * 60;
    ctx.globalAlpha = 0.1 + r() * 0.35; ctx.lineWidth = 0.6 + r() * r() * 7;
    ctx.beginPath(); ctx.moveTo(px, py);
    while (py < y + h + 10) { px += lean * 0.3 + (r() - 0.5) * 34; py += 14 + r() * 22; ctx.lineTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
}
function speckle(ctx, x, y, w, h, base, r, amount = 0.07) {
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.fillStyle = r() > 0.5 ? '#fff' : '#000'; ctx.globalAlpha = r() * amount;
    ctx.fillRect(x + r() * w, y + r() * h, 2, 2);
  }
  ctx.globalAlpha = 1;
}

export const grain = memo((kind) => {
  const [c, ctx] = canvas(256, 256); const r = rng(11);
  if (kind === 'wood') wood(ctx, 0, 0, 256, 256, '#fff', '#6b4a2c', r, true); else marble(ctx, 0, 0, 256, 256, '#fff', '#55605c', r);
  return texture(c);
});

export const BOARDS = {
  vinyl: { edge: '#efe8d2', text: '#2c6a48', body: '#d9d1b8', roughness: 0.75, light: (c, x, y, s, r) => speckle(c, x, y, s, s, '#efe8d2', r), dark: (c, x, y, s, r) => speckle(c, x, y, s, s, '#347552', r) },
  navy: { edge: '#eef0ee', text: '#274b7d', body: '#cfd5d8', roughness: 0.75, light: (c, x, y, s, r) => speckle(c, x, y, s, s, '#eceeea', r), dark: (c, x, y, s, r) => speckle(c, x, y, s, s, '#3a6197', r) },
  maple: { edge: ['#6a4226', '#2c180b'], text: '#eacb98', body: '#5a3720', roughness: 0.42, light: (c, x, y, s, r) => wood(c, x, y, s, s, '#e8c794', '#9c6b38', r, r() > 0.5), dark: (c, x, y, s, r) => wood(c, x, y, s, s, '#8a5832', '#3d2110', r, r() > 0.5) },
  rosewood: { edge: ['#45150f', '#190504'], text: '#e8bf8c', body: '#38100c', roughness: 0.24, light: (c, x, y, s, r) => wood(c, x, y, s, s, '#dcab77', '#8d5230', r, r() > 0.5), dark: (c, x, y, s, r) => wood(c, x, y, s, s, '#752a1f', '#280806', r, r() > 0.5) },
  marble: { edge: '#e9e7e0', text: '#476157', body: '#d7d5cd', roughness: 0.14, light: (c, x, y, s, r) => marble(c, x, y, s, s, '#f0eee8', '#8b9490', r), dark: (c, x, y, s, r) => marble(c, x, y, s, s, '#48705f', '#d5e4dc', r) },
  slate: { edge: '#b48a45', text: '#33270f', body: '#a07a3b', roughness: 0.5, light: (c, x, y, s, r) => speckle(c, x, y, s, s, '#929b9d', r, 0.16), dark: (c, x, y, s, r) => speckle(c, x, y, s, s, '#3f484c', r, 0.16) },
  glass: { edge: '#d5e8ea', text: '#3f6f78', body: '#a9cdd2', roughness: 0.06, opacity: 0.86, light: (c, x, y, s, r) => speckle(c, x, y, s, s, '#eef8f8', r, 0.05), dark: (c, x, y, s, r) => speckle(c, x, y, s, s, '#76aab4', r, 0.12) },
};
export const SQ = 220, RIM = 120; // canvas pixels per square, and for the border

export const boardCanvas = memo((id, flip = false, scale = 1) => {
  const b = BOARDS[id], size = SQ * 8 + RIM * 2, r = rng(29);
  const [c, ctx] = canvas(size * scale, size * scale); ctx.scale(scale, scale);
  if (Array.isArray(b.edge)) wood(ctx, 0, 0, size, size, b.edge[0], b.edge[1], r, false); else speckle(ctx, 0, 0, size, size, b.edge, r);
  for (let f = 0; f < 8; f++) for (let k = 0; k < 8; k++) (((f + k) % 2) ? b.dark : b.light)(ctx, RIM + f * SQ, RIM + k * SQ, SQ, r);
  ctx.globalAlpha = 1; ctx.strokeStyle = b.text; ctx.lineWidth = 5; ctx.strokeRect(RIM - 5, RIM - 5, SQ * 8 + 10, SQ * 8 + 10);
  ctx.fillStyle = b.text; ctx.font = '700 62px "Archivo Variable", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const put = (t, x, y) => { ctx.save(); ctx.translate(x, y); if (flip) ctx.rotate(Math.PI); ctx.fillText(t, 0, 4); ctx.restore(); };
  for (let i = 0; i < 8; i++) {
    const m = RIM + SQ * (i + 0.5);
    put('abcdefgh'[i], m, flip ? RIM / 2 : size - RIM / 2);
    put(String(8 - i), flip ? size - RIM / 2 : RIM / 2, m);
  }
  return c;
});
export const boardTexture = memo((id, flip) => texture(boardCanvas(id, flip === true || flip === 'true')));

// ---- Backgrounds: painted scenes, seen behind the table ----
const sky = (ctx, W, H, stops) => { const g = ctx.createLinearGradient(0, 0, 0, H); stops.forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
const glow = (ctx, x, y, R, c, a = 1) => { const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); ctx.globalAlpha = 1; };
const ridge = (ctx, W, H, y, amp, color, r, step = 60) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, y); for (let x = 0; x <= W + step; x += step) ctx.lineTo(x, y - r() * amp); ctx.lineTo(W, H); ctx.fill(); };

export const BACKDROPS = {
  hall: { table: '#8a6a48', key: '#fff4e0', fill: '#dfe9e4', env: 0.6, paint(ctx, W, H, r) {
    sky(ctx, W, H, [[0, '#c9d6cd'], [0.4, '#a9bbb0'], [0.41, '#8d7a60'], [1, '#5d4c39']]);
    ctx.filter = 'blur(5px)';
    for (let i = 0; i < 6; i++) { ctx.fillStyle = '#f7fbf2'; ctx.fillRect(90 + i * 255, 40, 150, 250); ctx.fillStyle = '#b7cabd'; ctx.fillRect(160 + i * 255, 40, 8, 250); }
    for (let i = 0; i < 7; i++) { const x = 40 + i * 240; ctx.fillStyle = '#3f3225'; ctx.fillRect(x + 20, 430, 8, 90); ctx.fillRect(x + 130, 430, 8, 90); ctx.fillStyle = '#e7e2d2'; ctx.fillRect(x, 414, 160, 18); ctx.fillStyle = '#2f6d4b'; ctx.fillRect(x + 45, 408, 70, 8); }
  } },
  dusk: { table: '#8d8478', key: '#ffc78a', fill: '#8f8fb5', env: 0.45, paint(ctx, W, H, r) {
    sky(ctx, W, H, [[0, '#4b5480'], [0.22, '#c0788a'], [0.38, '#f4b06d'], [0.45, '#5d6a45'], [1, '#2c3a2a']]);
    glow(ctx, W * 0.68, H * 0.34, 330, '#ffe9b0', 0.9); ctx.filter = 'blur(4px)';
    for (let i = 0; i < 26; i++) { const x = r() * W, s = 60 + r() * 110, y = H * 0.42 - r() * 30; ctx.fillStyle = '#2b2a2b'; ctx.fillRect(x - 5, y - 20, 10, 90); ctx.fillStyle = ['#33422f', '#4b4a30', '#6b4a33'][i % 3]; ctx.beginPath(); ctx.ellipse(x, y - s * 0.6, s * 0.6, s * 0.75, 0, 0, 7); ctx.fill(); }
  } },
  library: { table: '#4a2b1c', key: '#ffd9a0', fill: '#a58a70', env: 0.45, paint(ctx, W, H, r) {
    ctx.fillStyle = '#2b1a12'; ctx.fillRect(0, 0, W, H); ctx.filter = 'blur(3px)';
    const hues = ['#7c2f25', '#2f4b43', '#b08a46', '#33405c', '#8a5a37', '#5a2438', '#cbb890'];
    for (let row = 0; row < 6; row++) { const y = 12 + row * 112; ctx.fillStyle = '#5b3a25'; ctx.fillRect(0, y + 92, W, 14);
      for (let x = 0; x < W;) { const w = 12 + r() * 20, h = 58 + r() * 32; if (r() > 0.08) { ctx.fillStyle = hues[Math.floor(r() * 7)]; ctx.fillRect(x, y + 92 - h, w, h); } x += w + 2; } }
    for (let i = 0; i < 5; i++) { ctx.fillStyle = '#442a1a'; ctx.fillRect(i * 390, 0, 26, H); }
    glow(ctx, W * 0.25, 210, 420, '#ffc36b', 0.45); glow(ctx, W * 0.8, 160, 380, '#ffc36b', 0.35);
  } },
  alps: { table: '#b9bfc4', key: '#fffaf0', fill: '#b9d2ee', env: 0.75, paint(ctx, W, H, r) {
    sky(ctx, W, H, [[0, '#5f9bd2'], [0.4, '#dcecf5'], [1, '#f6fafc']]); ctx.filter = 'blur(2px)';
    ridge(ctx, W, H, 330, 230, '#a9c1d8', r, 110); ridge(ctx, W, H, 410, 250, '#7893b0', r, 130);
    ctx.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const x = 100 + i * 290 + r() * 80, y = 130 + r() * 90; ctx.fillStyle = '#6d88a6'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 230, 540); ctx.lineTo(x - 230, 540); ctx.fill(); ctx.fillStyle = '#fbfdff'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 78, y + 140); ctx.lineTo(x + 30, y + 112); ctx.lineTo(x, y + 150); ctx.lineTo(x - 34, y + 108); ctx.lineTo(x - 78, y + 140); ctx.fill(); }
    ctx.filter = 'blur(26px)'; ctx.fillStyle = '#fff'; for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.ellipse(r() * W, 470 + r() * 120, 150, 46, 0, 0, 7); ctx.fill(); }
  } },
  aurora: { table: '#2c3a44', key: '#c8ffe6', fill: '#5a7fa8', env: 0.4, paint(ctx, W, H, r) {
    sky(ctx, W, H, [[0, '#0b1830'], [0.45, '#17405a'], [1, '#0c1a26']]);
    for (let i = 0; i < 260; i++) { ctx.fillStyle = '#fff'; ctx.globalAlpha = r() * 0.8; ctx.fillRect(r() * W, r() * 400, 2, 2); }
    ctx.globalAlpha = 1; ctx.filter = 'blur(9px)';
    for (let band = 0; band < 3; band++) for (let x = 0; x < W; x += 7) { const y = 190 + band * 45 + Math.sin(x / 170 + band * 2) * 70, h = 150 + Math.sin(x / 53 + band) * 60; const g = ctx.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, 'rgba(120,90,200,0)'); g.addColorStop(0.7, 'rgba(70,225,150,.3)'); g.addColorStop(1, 'rgba(160,255,200,0)'); ctx.fillStyle = g; ctx.fillRect(x, y - h, 9, h); }
    ctx.filter = 'none'; ridge(ctx, W, H, 440, 90, '#0d1d28', r, 90);
  } },
  orbit: { table: null, key: '#ffffff', fill: '#6c8fd0', env: 0.55, paint(ctx, W, H, r) {
    ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i++) { ctx.fillStyle = r() > 0.8 ? '#ffe3bd' : '#fff'; ctx.globalAlpha = 0.2 + r() * 0.8; const s = r() > 0.95 ? 3 : 1.5; ctx.fillRect(r() * W, r() * H, s, s); }
    ctx.globalAlpha = 1; const x = W * 0.8, y = H * 1.05, R = 560;
    glow(ctx, x, y, R * 1.14, '#5fb0ff', 0.9);
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.clip(); ctx.fillStyle = '#1d5f9e'; ctx.fillRect(0, 0, W, H); ctx.filter = 'blur(6px)';
    for (let i = 0; i < 16; i++) { ctx.fillStyle = i % 2 ? '#4c7a4c' : '#9b8a58'; ctx.beginPath(); ctx.ellipse(x - R + r() * 2 * R, y - R + r() * R, 40 + r() * 110, 24 + r() * 50, r() * 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse(x - R + r() * 2 * R, y - R + r() * R, 60 + r() * 110, 7 + r() * 12, -0.3, 0, 7); ctx.fill(); }
    ctx.restore();
  } },
};
export const backdropCanvas = memo((id) => { const [c, ctx] = canvas(1600, 1000); BACKDROPS[id].paint(ctx, 1600, 1000, rng(17)); return c; });
export const backdropTexture = memo((id) => texture(backdropCanvas(id)));

// The same paintings as plain images, for the 2D board.
export const squaresImage = memo((id) => { const [c, ctx] = canvas(960, 960); ctx.drawImage(boardCanvas(id), RIM, RIM, SQ * 8, SQ * 8, 0, 0, 960, 960); return c.toDataURL('image/jpeg', 0.92); });
export const backdropImage = memo((id) => backdropCanvas(id).toDataURL('image/jpeg', 0.85));

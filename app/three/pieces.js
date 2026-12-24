import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FAMILIES, KNIGHT_BASE, KNIGHT_HEAD } from './shapes.js';
import { grain } from './textures.js';

const geoCache = new Map(), matCache = new Map();
const flat = (g) => (g.index ? g.toNonIndexed() : g);
const lathe = (pts, seg) => flat(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
const block = (w, h, d, x, y, z, ry = 0) => flat(new THREE.BoxGeometry(w, h, d)).rotateY(ry).translate(x, y, z);

function knight(seg, low) {
  const s = new THREE.Shape();
  for (const [c, ...n] of KNIGHT_HEAD) ({ M: () => s.moveTo(...n), L: () => s.lineTo(...n), Q: () => s.quadraticCurveTo(...n) })[c]();
  const head = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.035, bevelOffset: -0.03, bevelSegments: low ? 1 : 4, curveSegments: low ? 2 : 10 });
  head.translate(0, 0, -0.065);
  return mergeGeometries([lathe(KNIGHT_BASE, seg), flat(head)]);
}

function build(type, family, seg, low) {
  if (type === 'n') return knight(seg, low);
  const parts = [lathe(FAMILIES[family][type], seg)];
  if (type === 'k') parts.push(block(0.07, 0.24, 0.06, 0, 1.26, 0), block(0.2, 0.07, 0.06, 0, 1.275, 0));
  if (type === 'r' && family === 'staunton') for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; parts.push(block(0.08, 0.09, 0.14, Math.cos(a) * 0.215, 0.8, Math.sin(a) * 0.215, -a)); }
  if (type === 'q' && family === 'staunton') for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; parts.push(flat(new THREE.SphereGeometry(0.04, 8, 6)).translate(Math.cos(a) * 0.215, 1.085, Math.sin(a) * 0.215)); }
  return mergeGeometries(parts);
}

const SETS = {
  plastic: { w: { color: '#efe5c9', roughness: 0.42 }, b: { color: '#23211f', roughness: 0.4 } },
  boxwood: { w: { color: '#e2b877', roughness: 0.38, wood: 1 }, b: { color: '#4a2c20', roughness: 0.34, wood: 1 } },
  modern: { family: 'modern', w: { color: '#f7f7f4', roughness: 0.25 }, b: { color: '#2b4a5e', roughness: 0.25 } },
  stone: { w: { color: '#dedbd2', roughness: 0.85, stone: 1 }, b: { color: '#54605c', roughness: 0.85, stone: 1 } },
  metal: { w: { color: '#d9ab52', roughness: 0.22, metalness: 1 }, b: { color: '#59636e', roughness: 0.26, metalness: 1 } },
  crystal: { seg: 8, low: true, w: { color: '#e4f3f8', roughness: 0.05, glass: 0.62 }, b: { color: '#5a2348', roughness: 0.05, glass: 0.86 } },
};

/** The same sets as flat counters: disc, darker rim, and a symbol that reads clearly on the disc. */
export const PIECE_COLORS = Object.fromEntries(Object.entries(SETS).map(([id, set]) => [id, Object.fromEntries(['w', 'b'].map((c) => {
  const disc = set[c].color, shade = new THREE.Color(disc).lerp(new THREE.Color(c === 'w' ? '#000000' : '#ffffff'), c === 'w' ? 0.45 : 0.12);
  return [c, { disc, rim: `#${shade.getHexString()}`, symbol: c === 'w' ? '#1d1a16' : '#fbf3dc' }];
}))]));

export function pieceGeometry(set, type) {
  const { family = 'staunton', seg = 40, low = false } = SETS[set];
  const key = `${family}${seg}${type}`;
  if (!geoCache.has(key)) {
    const g = build(type, family, seg, low);
    if (low) g.computeVertexNormals(); // non-indexed, so this gives flat facets
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}

export function pieceMaterial(set, color) {
  const key = set + color;
  if (!matCache.has(key)) {
    const { wood, stone, glass, ...m } = SETS[set][color];
    matCache.set(key, new THREE.MeshStandardMaterial({
      ...m,
      ...(wood && { map: grain('wood') }), ...(stone && { map: grain('stone') }),
      ...(glass && { transparent: true, opacity: glass, envMapIntensity: 1.8, metalness: 0.15 }),
    }));
  }
  return matCache.get(key);
}

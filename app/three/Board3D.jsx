import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { Chess } from 'chess.js';
import { BACKDROPS, BOARDS, RIM, SQ, backdropTexture, boardTexture } from './textures.js';
import { useStore } from '../store.js';
import { Icon } from '../components/bits.jsx';
import { pieceGeometry, pieceMaterial } from './pieces.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const toXZ = (sq) => [sq.charCodeAt(0) - 97 - 3.5, 3.5 - (+sq[1] - 1)];
const toSquare = (p) => { const f = Math.floor(p.x + 4), r = Math.floor(4 - p.z); return f >= 0 && f < 8 && r >= 0 && r < 8 ? 'abcdefgh'[f] + (r + 1) : null; };
const PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

let uid = 0;
/** Carries piece identity from one position to the next so pieces glide instead of teleporting. */
export function syncPieces(prev, fen) {
  const want = [];
  fen.split(' ')[0].split('/').forEach((row, i) => { let f = 0; for (const c of row) { if (c > '0' && c < '9') f += +c; else want.push({ type: c.toLowerCase(), color: c < 'a' ? 'w' : 'b', square: 'abcdefgh'[f++] + (8 - i) }); } });
  const pool = prev.filter((p) => !p.dying);
  const claim = (test) => { const i = pool.findIndex(test); return i < 0 ? null : pool.splice(i, 1)[0]; };
  const same = (w) => (p) => p.type === w.type && p.color === w.color;
  const out = want.map((w) => ({ w, old: claim((p) => same(w)(p) && p.square === w.square) }));
  for (const o of out) o.old ??= claim(same(o.w));
  return [...out.map(({ w, old }) => ({ ...w, id: old?.id ?? ++uid })), ...pool.map((p) => ({ ...p, dying: true }))];
}

function Piece({ piece, set, register }) {
  const ref = useRef();
  const { invalidate } = useThree();
  const first = useRef(true);
  const { square, dying, type, color, id } = piece;
  useLayoutEffect(() => {
    const g = ref.current, [x, z] = toXZ(square), still = reduced();
    register(id, g);
    if (first.current) {
      first.current = false;
      g.position.set(x, 0, z);
      if (!still) gsap.fromTo(g.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.35, ease: 'back.out(1.6)', onUpdate: invalidate });
    } else if (dying) {
      gsap.to(g.scale, { x: 0.01, y: 0.01, z: 0.01, duration: still ? 0 : 0.22, delay: still ? 0 : 0.2, onUpdate: invalidate, onComplete: () => { g.visible = false; invalidate(); } });
    } else {
      const far = Math.hypot(x - g.position.x, z - g.position.z);
      const d = still || far < 0.02 ? 0.01 : 0.26 + far * 0.035;
      gsap.killTweensOf(g.position);
      gsap.to(g.position, { x, z, duration: d, ease: 'power2.inOut', onUpdate: invalidate, onComplete: invalidate });
      const hop = far < 0.02 ? 0 : type === 'n' ? 0.9 : 0.12;
      gsap.to(g.position, { keyframes: { y: [g.position.y, hop, 0] }, duration: d, ease: 'none', onUpdate: invalidate });
    }
    invalidate();
  }, [square, dying]);
  useEffect(() => () => { register(id, null); if (ref.current) gsap.killTweensOf([ref.current.position, ref.current.scale]); }, []);
  const turn = type === 'n' ? (color === 'w' ? Math.PI / 2 - 0.65 : -Math.PI / 2 - 0.65) : 0;
  return (
    <group ref={ref} userData={{ square: dying ? null : square }}>
      <mesh geometry={pieceGeometry(set, type)} material={pieceMaterial(set, color)} rotation-y={turn} castShadow receiveShadow />
    </group>
  );
}

const TINT = { last: ['#f2c230', 0.5], select: ['#f2c230', 0.75], check: ['#e0301e', 0.7], mark: ['#e0301e', 0.45], good: ['#2fa865', 0.6], bad: ['#e0301e', 0.55] };
function Tint({ square, kind }) {
  const [x, z] = toXZ(square), [color, opacity] = TINT[kind];
  return <mesh position={[x, 0.006, z]} rotation-x={-Math.PI / 2} renderOrder={1}><planeGeometry args={[1, 1]} /><meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} /></mesh>;
}
function Dot({ square, capture }) {
  const [x, z] = toXZ(square);
  return <mesh position={[x, 0.014, z]} rotation-x={-Math.PI / 2} renderOrder={2}>{capture ? <ringGeometry args={[0.4, 0.48, 40]} /> : <circleGeometry args={[0.14, 28]} />}<meshBasicMaterial color="#d43a2a" transparent opacity={0.8} depthWrite={false} toneMapped={false} /></mesh>;
}
const ARROW = { green: '#1d9a55', red: '#d43a2a', gold: '#f0a81c' };
function Arrow({ from, to, color = 'gold' }) {
  const ref = useRef();
  const { invalidate } = useThree();
  const { shape, x, z, a } = useMemo(() => {
    const [x, z] = toXZ(from), [x2, z2] = toXZ(to), L = Math.hypot(x2 - x, z2 - z) - 0.12, s = new THREE.Shape();
    [[0.25, -0.08], [L - 0.36, -0.08], [L - 0.36, -0.24], [L, 0], [L - 0.36, 0.24], [L - 0.36, 0.08], [0.25, 0.08]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p)));
    return { shape: s, x, z, a: Math.atan2(-(z2 - z), x2 - x) };
  }, [from, to]);
  useLayoutEffect(() => {
    if (reduced()) return;
    const t = gsap.from(ref.current.scale, { x: 0.01, duration: 0.4, ease: 'power2.out', onUpdate: invalidate });
    return () => t.kill();
  }, []);
  return <group position={[x, 0.03, z]} rotation-y={a}><mesh ref={ref} rotation-x={-Math.PI / 2} renderOrder={3}><shapeGeometry args={[shape]} /><meshBasicMaterial color={ARROW[color]} transparent opacity={0.9} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} /></mesh></group>;
}

function Stage({ theme, flip }) {
  const { scene, gl, size, invalidate } = useThree();
  const b = BOARDS[theme.board], d = BACKDROPS[theme.backdrop], side = 8 + (2 * RIM) / SQ;
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl), rt = pm.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = rt.texture; invalidate();
    return () => { scene.environment = null; rt.dispose(); pm.dispose(); };
  }, [gl, scene]);
  useEffect(() => {
    // Cover-fit the painted scene to the canvas shape. A clone keeps two canvases on one page independent.
    const t = backdropTexture(theme.backdrop).clone(); t.needsUpdate = true;
    const ratio = size.width / size.height / 1.6;
    if (ratio > 1) { t.repeat.set(1, 1 / ratio); t.offset.set(0, 1 - 1 / ratio); } else { t.repeat.set(ratio, 1); t.offset.set((1 - ratio) / 2, 0); }
    scene.background = t; scene.environmentIntensity = d.env * 0.55; invalidate();
    return () => { if (scene.background === t) scene.background = null; t.dispose(); };
  }, [theme.backdrop, size.width, size.height]);
  return (
    <>
      <hemisphereLight args={['#ffffff', d.fill, 0.5]} />
      <directionalLight color={d.key} intensity={1.75} position={[-5, 10, 4]} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} shadow-radius={5} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[side, side]} />
        <meshStandardMaterial key={theme.board} map={boardTexture(theme.board, flip)} roughness={b.roughness} transparent={!!b.opacity} opacity={b.opacity ?? 1} />
      </mesh>
      <mesh position-y={-0.16} castShadow receiveShadow><boxGeometry args={[side, 0.3, side]} /><meshStandardMaterial color={b.body} roughness={b.roughness} transparent={!!b.opacity} opacity={b.opacity ? 0.5 : 1} /></mesh>
      {d.table && <mesh position-y={-0.52} receiveShadow><cylinderGeometry args={[7.6, 7.4, 0.4, 72]} /><meshStandardMaterial color={d.table} roughness={0.6} /></mesh>}
    </>
  );
}

const LOW = 1.25, HIGH = 0.001; // how far you can lean: almost level with the pieces, or straight above
const lean = (v) => Math.min(LOW, Math.max(HIGH, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The player's seat. `seat` is { az, pol }: how far round from their own side they sit, and how far
 * they lean back. null means the standard view. `pieceDrag` tells us when a drag belongs to a piece.
 */
function Rig({ view, flip, spin, seat, onSeat, onFar, pieceDrag, watched }) {
  const { camera, size, gl, invalidate } = useThree();
  const s = useRef(null), turning = useRef(null);
  const aspect = size.width / size.height, home = flip ? Math.PI : 0;
  const place = () => {
    const { az, pol, r, y } = s.current;
    const R = r * (1 + 0.14 * Math.abs(Math.sin(2 * az))); // step back a little when a corner points at you
    camera.position.set(Math.sin(az) * Math.sin(pol) * R, y + Math.cos(pol) * R, Math.cos(az) * Math.sin(pol) * R);
    camera.up.set(0, 1, 0); camera.lookAt(0, y, 0);
    gl.domElement.dataset.camera = [...camera.position.toArray(), y].map((v) => v.toFixed(4)).join(' ');
    invalidate();
  };
  const live = useRef({}); live.current = { place, home, onSeat, watched };

  useLayoutEffect(() => {
    const top = view === 'top', still = reduced();
    const goal = { az: home + (seat?.az ?? 0), pol: seat?.pol ?? (top ? HIGH : 0.8), r: (top ? 14.6 : 14.2) * Math.max(1, (top ? 1 : 1.08) / aspect), y: top ? 0 : -0.35 };
    if (s.current) goal.az += 2 * Math.PI * Math.round((s.current.az - goal.az) / (2 * Math.PI)); // take the short way round
    onFar(Math.cos(goal.az) < -0.01);
    if (!s.current) { s.current = goal; place(); } else gsap.to(s.current, { ...goal, duration: still ? 0 : 0.7, ease: 'power3.inOut', onUpdate: place, onComplete: place });
    turning.current = spin && !seat && !still ? gsap.fromTo(s.current, { az: -0.45 }, { az: 0.45, duration: 9, ease: 'sine.inOut', yoyo: true, repeat: -1, onUpdate: place }) : null;
    return () => { turning.current?.kill(); gsap.killTweensOf(s.current); };
  }, [view, flip, spin, aspect, seat?.az, seat?.pol]);

  useEffect(() => {
    const el = gl.domElement;
    let g = null;
    const down = (e) => { if (!g && (e.button === 0 || e.button === 2)) g = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }; };
    const move = (e) => {
      if (!g || e.pointerId !== g.id || pieceDrag.current) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.on && Math.hypot(dx, dy) < 6) return;
      // By touch, a watched board only turns sideways: up and down belongs to scrolling the page.
      const level = e.pointerType === 'touch' && live.current.watched;
      if (!g.on && level && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }
      if (!g.on) { g.on = true; gsap.killTweensOf(s.current); el.style.cursor = 'grabbing'; }
      g.x = e.clientX; g.y = e.clientY;
      s.current.az -= dx * 0.008; s.current.pol = lean(s.current.pol - (level ? 0 : dy * 0.006));
      live.current.place();
    };
    const end = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const moved = g.on; g = null; el.style.cursor = '';
      if (moved) live.current.onSeat({ az: wrap(s.current.az - live.current.home), pol: s.current.pol });
    };
    const menu = (e) => e.preventDefault(); // right-drag turns the board
    el.addEventListener('pointerdown', down); el.addEventListener('contextmenu', menu);
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('contextmenu', menu); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
  }, [gl]);
  return null;
}

/**
 * Props: fen, theme, flip, view ('angle' | 'top'), last [from,to], arrows [[from,to,color?]], mark [squares],
 * tints {square: kind}, movable ('w' | 'b', null while waiting, or left out for a board you only watch), onMove({from,to,promotion}).
 */
function Scene({ fen, theme, flip, view, last, arrows = [], mark = [], tints = {}, movable, onMove, spin, seat, onSeat }) {
  const [far, setFar] = useState(!!flip); // sitting on Black's side, so the coordinates turn to face you
  const { invalidate, gl } = useThree();
  const [pieces, setPieces] = useState(() => syncPieces([], fen));
  const [from, setFrom] = useState(null);
  const drag = useRef(null);
  const groups = useRef(new Map());
  const shown = useRef(fen);
  const chess = useMemo(() => { const c = new Chess(); c.load(fen, { skipValidation: true }); return c; }, [fen]);

  useLayoutEffect(() => { setFrom(null); if (shown.current !== fen) { shown.current = fen; setPieces((p) => syncPieces(p, fen)); } }, [fen]);
  useLayoutEffect(() => { invalidate(); });

  const mine = (sq) => movable && sq && chess.turn() === movable && chess.get(sq)?.color === movable;
  const moves = useMemo(() => (from && mine(from) ? chess.moves({ square: from, verbose: true }) : []), [from, chess, movable]);
  const check = useMemo(() => (chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null), [chess]);

  const attempt = (a, to) => {
    const options = chess.moves({ square: a, verbose: true }).filter((m) => m.to === to);
    if (!options.length) return false;
    setFrom(null);
    onMove?.({ from: a, to, promotion: options[0].promotion ? 'q' : undefined, needsChoice: !!options[0].promotion });
    return true;
  };
  const down = (e, sq) => {
    e.stopPropagation();
    if (!movable || e.button !== 0) return;
    if (from && from !== sq && !mine(sq)) { if (!attempt(from, sq)) setFrom(null); return; }
    if (mine(sq)) {
      const p = pieces.find((x) => x.square === sq && !x.dying);
      drag.current = { sq, group: groups.current.get(p?.id), moved: false, again: from === sq, x: e.clientX, y: e.clientY };
      gl.domElement.setPointerCapture?.(e.pointerId);
      setFrom(sq);
    } else setFrom(null);
  };
  const hit = new THREE.Vector3();
  const move = (e) => {
    const d = drag.current;
    if (!d?.group) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.moved = true;
    if (e.ray.intersectPlane(PLANE, hit)) { gsap.killTweensOf(d.group.position); d.group.position.set(hit.x, 0.25, hit.z); invalidate(); }
  };
  const up = (e) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (!d.moved) { if (d.again) setFrom(null); return; }
    const to = e.ray.intersectPlane(PLANE, hit) && toSquare(hit);
    const ok = to && to !== d.sq && attempt(d.sq, to);
    if (!ok) { const [x, z] = toXZ(d.sq); gsap.to(d.group.position, { x, y: 0, z, duration: 0.2, onUpdate: invalidate }); }
  };

  return (
    <>
      <Rig view={view} flip={flip} spin={spin} seat={seat} onSeat={onSeat} onFar={setFar} pieceDrag={drag} watched={movable === undefined} />
      <Stage theme={theme} flip={far} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.001} onPointerDown={(e) => down(e, toSquare(e.point))} onPointerMove={move} onPointerUp={up}>
        <planeGeometry args={[60, 60]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {last?.map((q) => <Tint key={`l${q}`} square={q} kind="last" />)}
      {mark.map((q) => <Tint key={`m${q}`} square={q} kind="mark" />)}
      {Object.entries(tints).map(([q, k]) => <Tint key={`t${q}`} square={q} kind={k} />)}
      {check && <Tint square={check} kind="check" />}
      {from && <Tint square={from} kind="select" />}
      {[...new Map(moves.map((m) => [m.to, m])).values()].map((m) => <Dot key={m.to} square={m.to} capture={!!m.captured} />)}
      {arrows.map(([a, b, c]) => <Arrow key={`${a}${b}${c ?? ''}`} from={a} to={b} color={c} />)}
      <group onPointerDown={(e) => { const sq = e.object.parent.userData.square; if (sq) down(e, sq); }}>
        {pieces.map((p) => <Piece key={p.id} piece={p} set={theme.pieces} register={(id, g) => (g ? groups.current.set(id, g) : groups.current.delete(id))} />)}
      </group>
    </>
  );
}

/** `remember` keeps the player's seat between boards and visits; otherwise it lasts while this board is open. */
export default function Board3D({ label = 'Chess board', remember = false, ...props }) {
  const saved = useStore((st) => st.seat), [local, setLocal] = useState(null);
  const seat = remember ? saved : local;
  const setSeat = (v) => (remember ? useStore.setState({ seat: v }) : setLocal(v));
  const nudge = (az, pol) => { const c = seat ?? { az: 0, pol: props.view === 'top' ? HIGH : 0.8 }; setSeat({ az: wrap(c.az + az), pol: lean(c.pol + pol) }); };
  return (
    <>
      <div className="board3d" role="img" aria-label={label} data-fen={props.fen}>
        <Canvas shadows="percentage" frameloop="demand" dpr={[1, 2]} gl={{ toneMapping: THREE.NeutralToneMapping }} camera={{ fov: 38, near: 0.1, far: 100 }}
          style={{ touchAction: props.movable === undefined ? 'pan-y' : 'none' }} // on a phone, a board you only watch still lets the page scroll
          fallback={<p className="nogl">This board needs WebGL, which is turned off or unsupported in this browser.</p>}>
          <Scene {...props} seat={seat} onSeat={setSeat} />
        </Canvas>
      </div>
      <div className="turns" role="group" aria-label="Turn the board">
        {seat && <button type="button" className="reset" onClick={() => setSeat(null)}>Reset view</button>}
        {[['turnLeft', 'Turn left', Math.PI / 4, 0], ['turnRight', 'Turn right', -Math.PI / 4, 0], ['up', 'Look from higher', 0, -0.25], ['down', 'Look from lower', 0, 0.25]].map(([icon, name, az, pol]) => <button type="button" key={icon} aria-label={name} title={`${name} (or drag the board)`} onClick={() => nudge(az, pol)}><Icon name={icon} /></button>)}
      </div>
    </>
  );
}

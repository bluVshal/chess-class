import { useRef, useState } from 'react';

function useHover(n, xOf, W) {
  const ref = useRef(), [i, setI] = useState(null);
  const at = (e) => { const b = ref.current.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; let best = 0; for (let k = 1; k < n; k++) if (Math.abs(xOf(k) - x) < Math.abs(xOf(best) - x)) best = k; return best; };
  return { ref, i, setI, at };
}

/** White's winning chances after each move. Click to jump there. */
export function WinGraph({ win, moves, ply, onPick, marks = [] }) {
  const W = 600, H = 120, x = (i) => (i / Math.max(1, win.length - 1)) * W, y = (v) => H - (v / 100) * H;
  const h = useHover(win.length, x, W), k = h.i ?? ply;
  const line = win.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const name = (i) => (i ? `${Math.ceil(i / 2)}${i % 2 ? '.' : '…'} ${moves[i - 1].san}` : 'Start');
  return (
    <figure className="chart">
      <figcaption>White’s winning chances <span className="num">{name(k)}: {Math.round(win[k])}%</span></figcaption>
      <svg ref={h.ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="White's winning chances through the game" onPointerMove={(e) => h.setI(h.at(e))} onPointerLeave={() => h.setI(null)} onClick={(e) => onPick(h.at(e))}>
        <rect width={W} height={H} className="plot" /><path d={`${line}L${W} ${H}L0 ${H}Z`} className="area" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="grid" /><path d={line} className="line" />
        <line x1={x(ply)} x2={x(ply)} y1="0" y2={H} className="now" />{h.i != null && <line x1={x(h.i)} x2={x(h.i)} y1="0" y2={H} className="cross" />}
      </svg>
      {marks.map((m) => <button key={m.ply} className="moment-dot" style={{ left: `${(x(m.ply + 1) / W) * 100}%`, top: `calc(1.700rem + ${y(win[m.ply + 1]) / H} * 7rem)` }} aria-label={`Go to ${name(m.ply + 1)}`} onClick={() => onPick(m.ply + 1)} />)}
    </figure>
  );
}

/** One line, with a readout that follows the pointer. points: [{ r }], ticks: [{ id, at, name }]. */
export function LineChart({ title, points, name, ticks = [], unit = '', min, max }) {
  const W = 600, H = 200, rs = points.map((p) => p.r), lo = min ?? Math.floor((Math.min(...rs) - 40) / 50) * 50, hi = max ?? Math.ceil((Math.max(...rs, ...ticks.map((t) => t.at)) + 20) / 50) * 50;
  const x = (i) => (points.length < 2 ? 0 : (i / (points.length - 1)) * W), y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const h = useHover(points.length, x, W), k = h.i ?? points.length - 1;
  return (
    <figure className="chart tall">
      <figcaption>{title} <span className="num">{name(k)}: {points[k].r}{unit}</span></figcaption>
      <div className="plotwrap">
        <svg ref={h.ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${title}: from ${rs[0]}${unit} to ${rs.at(-1)}${unit}`} onPointerMove={(e) => h.setI(h.at(e))} onPointerLeave={() => h.setI(null)}>
          {ticks.map((t) => <line key={t.id} x1="0" x2={W} y1={y(t.at)} y2={y(t.at)} className="grid" />)}
          <path d={points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.r)}`).join('')} className="line" />{h.i != null && <line x1={x(k)} x2={x(k)} y1="0" y2={H} className="cross" />}
        </svg>
        <i className="dot" style={{ left: `${(x(k) / W) * 100}%`, top: `${(y(points[k].r) / H) * 100}%` }} />
        {ticks.map((t) => <span key={t.id} className="tick" style={{ top: `${(y(t.at) / H) * 100}%` }}>{t.name}</span>)}
      </div>
    </figure>
  );
}

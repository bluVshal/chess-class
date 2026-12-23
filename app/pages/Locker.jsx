import { useState } from 'react';
import { useStore } from '../store.js';
import { CATALOG, KINDS, isUnlocked, nextUnlock } from '../lib/unlocks.js';
import Board3D from '../three/Board3D.jsx';
import { Icon, Swatch } from '../components/bits.jsx';

const SHOW = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq - 0 5';
export default function Locker() {
  const { equipped, peak, rating, equip } = useStore();
  const [preview, setPreview] = useState({});
  const theme = { ...equipped, ...preview }, next = nextUnlock(peak);
  const locked = Object.entries(preview).map(([k, id]) => CATALOG[k].find((i) => i.id === id)).filter((i) => !isUnlocked(i, peak));
  const pick = (kind, item) => {
    if (isUnlocked(item, peak)) { equip(kind, item.id); setPreview((p) => { const { [kind]: _, ...rest } = p; return rest; }); } else setPreview((p) => ({ ...p, [kind]: item.id }));
  };
  return (
    <div className="locker">
      <div className="locker-stage">
        <div className="board-box"><Board3D fen={SHOW} theme={theme} view="angle" spin label="Preview of your chosen set" /></div>
        {locked.length ? <div className="note"><b>Just looking.</b> {locked.map((i) => `${i.name} unlocks at ${i.at}`).join('. ')}. <button className="link" onClick={() => setPreview({})}>Back to my set</button></div>
          : <p className="muted">{next ? `Next: ${next.name} at ${next.at}. You are at ${rating}.` : 'You have unlocked everything. Enjoy it.'}</p>}
      </div>
      <div>
        <h1>Locker</h1>
        <p className="lede">New sets open as your rating climbs, and stay yours. Tap a locked one to try it on the board.</p>
        {Object.entries(CATALOG).map(([kind, items]) => <section key={kind}><h2>{KINDS[kind]}</h2><div className="items">{items.map((i) => { const open = isUnlocked(i, peak); return (
          <button key={i.id} className={`item ${open ? '' : 'locked'}`} aria-pressed={theme[kind] === i.id} onClick={() => pick(kind, i)} title={i.note}>
            <Swatch kind={kind} id={i.id} /><b>{i.name}</b><small className="num">{open ? (equipped[kind] === i.id ? 'In use' : 'Unlocked') : <><Icon name="lock" />{i.at}</>}</small></button>); })}</div></section>)}
      </div>
    </div>
  );
}

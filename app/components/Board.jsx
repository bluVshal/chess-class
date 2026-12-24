import { useState } from 'react';
import { useStore } from '../store.js';
import Board3D, { HIGH, lean, wrap } from '../three/Board3D.jsx';
import Board2D from './Board2D.jsx';
import { Icon } from './bits.jsx';

const QUARTER = Math.PI / 2;

/**
 * The board, in whichever style the player picked, with its view controls.
 * Props: fen, theme, flip, view ('angle' | 'top'), last [from,to], arrows [[from,to,color?]], mark [squares],
 * tints {square: kind}, movable ('w' | 'b', null while waiting, or left out for a board you only watch), onMove({from,to,promotion}).
 * `remember` keeps the player's seat between boards and visits; otherwise it lasts while this board is open.
 */
export default function Board({ label = 'Chess board', remember = false, ...props }) {
  const flat = useStore((s) => s.boardStyle) === '2d', saved = useStore((s) => s.seat), [local, setLocal] = useState(null);
  const seat = remember ? saved : local, setSeat = (v) => (remember ? useStore.setState({ seat: v }) : setLocal(v));
  const quarter = Math.round((seat?.az ?? 0) / QUARTER);
  const nudge = (way, pol) => {
    const c = seat ?? { az: 0, pol: props.view === 'top' ? HIGH : 0.8 };
    setSeat({ az: wrap(flat ? (quarter + way) * QUARTER : c.az + (way * Math.PI) / 4), pol: lean(c.pol + pol) });
  };
  const controls = [['turnLeft', 'Turn left', 1, 0], ['turnRight', 'Turn right', -1, 0], ...(flat ? [] : [['up', 'Look from higher', 0, -0.25], ['down', 'Look from lower', 0, 0.25]])];
  return (
    <>
      {flat ? <Board2D {...props} label={label} turn={(((props.flip ? 2 : 0) + quarter) % 4 + 4) % 4} /> : <Board3D {...props} label={label} seat={seat} onSeat={setSeat} />}
      <div className="turns" role="group" aria-label="Board view">
        {(flat ? quarter % 4 !== 0 : seat) && <button type="button" className="reset" onClick={() => setSeat(null)}>Reset view</button>}
        {controls.map(([icon, name, way, pol]) => <button type="button" key={icon} aria-label={name} title={flat ? name : `${name} (or drag the board)`} onClick={() => nudge(way, pol)}><Icon name={icon} /></button>)}
        <button type="button" className="style" aria-label={`Switch to the ${flat ? '3D' : '2D'} board`} title={`Switch to the ${flat ? '3D' : '2D'} board`} onClick={() => useStore.setState({ boardStyle: flat ? '3d' : '2d' })}>{flat ? '3D' : '2D'}</button>
      </div>
    </>
  );
}

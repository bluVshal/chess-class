import { useStore } from '../store.js';
import { todayPlan } from '../lib/stats.js';
import { recommend } from '../lib/episode.js';
import { Icon } from './bits.jsx';

/** Today's puzzles, lesson and game against the plan for your rating. */
export default function Today() {
  const activity = useStore((s) => s.activity), rating = useStore((s) => s.rating), watched = useStore((s) => s.watched);
  const items = todayPlan(activity, rating), all = items.every((i) => i.done >= i.target);
  const href = { puzzles: '#/puzzles', lessons: `#/watch/${recommend(rating, watched)[0].id}`, games: '#/play' };
  return (
    <section className="today" aria-label="Today">
      <h2>{all ? 'Today: all done' : 'Today'}</h2>
      {items.map((i) => { const done = i.done >= i.target; return (
        <a key={i.id} href={href[i.id]} className={done ? 'done' : ''}>
          <span>{done && <Icon name="check" />}{i.name}</span><b className="num">{i.done} of {i.target}</b>
          <i className="meter"><i style={{ width: `${Math.min(100, (i.done / i.target) * 100)}%` }} /></i>
        </a>); })}
    </section>
  );
}

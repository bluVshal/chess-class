import { useMemo } from 'react';
import { clock, compile, coverFrame } from '../lib/episode.js';
import { useStore } from '../store.js';
import { MiniBoard } from './bits.jsx';

export function Thumb({ lesson }) {
  const f = useMemo(() => coverFrame(lesson), [lesson]), ep = compile(lesson);
  const w = useStore((s) => s.watched[lesson.id]);
  const pct = w?.done ? 100 : w ? (w.t / ep.duration) * 100 : 0;
  return (
    <div className="thumb" data-topic={lesson.topic}>
      <div className="tilt"><MiniBoard fen={f.fen} last={f.last} arrows={f.arrows} mark={f.mark} /></div>
      <strong>{lesson.hook}</strong>
      <span className="dur num">{clock(ep.duration)}</span>
      {pct > 0 && <span className="seen" style={{ width: `${pct}%` }} />}
    </div>
  );
}
export default function LessonCard({ lesson, row }) {
  const done = useStore((s) => s.watched[lesson.id]?.done);
  return (
    <a className={row ? 'card row' : 'card'} href={`#/watch/${lesson.id}`}>
      <Thumb lesson={lesson} />
      <div><h3>{lesson.title}</h3><p className="muted">{lesson.topic}, rating {lesson.min} to {lesson.max}{done ? '. Watched' : ''}</p></div>
    </a>
  );
}

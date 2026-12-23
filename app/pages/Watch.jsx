import { useCallback, useMemo, useRef, useState } from 'react';
import { lessonById } from '../data/lessons.js';
import { clock, compile, recommend } from '../lib/episode.js';
import { themeName } from '../lib/themes.js';
import { useStore } from '../store.js';
import { useRoute } from '../router.js';
import Player from '../components/Player.jsx';
import LessonCard from '../components/LessonCard.jsx';

export default function Watch() {
  const { id } = useRoute();
  const lesson = lessonById(id);
  if (!lesson) return <div className="empty"><h1>That lesson does not exist</h1><a className="btn" href="#/">Show all lessons</a></div>;
  return <Episode key={id} lesson={lesson} />;
}
function Episode({ lesson }) {
  const { watch } = useStore.getState();
  const rating = useStore((s) => s.rating);
  const [done, setDone] = useState(false);
  const seek = useRef();
  const ep = compile(lesson);
  const startAt = useMemo(() => { const w = useStore.getState().watched[lesson.id]; return w && !w.done && w.t < ep.duration - 5 ? w.t : 0; }, [lesson]);
  const next = useMemo(() => recommend(rating, useStore.getState().watched).filter((l) => l.id !== lesson.id), [lesson, done]);
  const save = useCallback((t) => watch(lesson.id, t), [lesson]);
  return (
    <div className="watch">
      <div>
        <Player lesson={lesson} startAt={startAt} seekRef={seek} onProgress={save} onEnd={() => { watch(lesson.id, ep.duration, true); if (!done) useStore.getState().log('lessons'); setDone(true); }} />
        <h1>{lesson.title}</h1>
        <p className="muted">{lesson.topic}, for ratings {lesson.min} to {lesson.max}</p>
        {done && <div className="note"><b>Lesson finished.</b> Try the idea yourself while it is fresh.</div>}
        <div className="actions"><a className="btn primary" href={`#/puzzles?theme=${lesson.theme}`}>Practise: {themeName(lesson.theme).toLowerCase()}</a><a className="btn" href="#/play">Play a game</a></div>
        <p className="about">{lesson.about}</p>
        <h2>Chapters</h2>
        <ol className="chapters">{ep.chapters.map((c) => <li key={c.t}><button onClick={() => seek.current(c.t)}><span className="num">{clock(c.t)}</span>{c.title}</button></li>)}</ol>
      </div>
      <aside aria-label="Up next"><h2>Up next</h2>{next.slice(0, 7).map((l) => <LessonCard key={l.id} lesson={l} row />)}</aside>
    </div>
  );
}

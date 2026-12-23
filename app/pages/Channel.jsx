import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { LESSONS, TOPICS } from '../data/lessons.js';
import { recommend, compile, clock } from '../lib/episode.js';
import { bandFor } from '../lib/elo.js';
import { useStore } from '../store.js';
import { useRoute } from '../router.js';
import LessonCard, { Thumb } from '../components/LessonCard.jsx';
import Today from '../components/Today.jsx';
import Coach from '../components/Coach.jsx';
import { Icon } from '../components/bits.jsx';

export default function Channel() {
  const rating = useStore((s) => s.rating), watched = useStore((s) => s.watched);
  const { query } = useRoute();
  const [topic, setTopic] = useState('For you');
  const ref = useRef();
  const order = useMemo(() => recommend(rating, watched), [rating, watched]);
  const band = bandFor(rating), hero = order[0], q = (query.q ?? '').toLowerCase();
  const list = q ? LESSONS.filter((l) => `${l.title} ${l.about} ${l.topic} ${l.theme}`.toLowerCase().includes(q))
    : topic === 'For you' ? order.slice(1) : order.filter((l) => l.topic === topic);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia(ref);
    mm.add('(prefers-reduced-motion: no-preference)', () => { gsap.from('.grid .card', { y: 14, autoAlpha: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out' }); });
    return () => mm.revert();
  }, [topic, q]);
  return (
    <div ref={ref}>
      {!q && <section className="banner">
        <div className="banner-coach"><Coach /></div>
        <div className="banner-text">
          <h1>{band.focus}</h1>
          <p>{band.why}</p>
          <a className="btn light" href="#/progress">See your plan at {rating}</a>
        </div>
        <a className="hero" href={`#/watch/${hero.id}`}>
          <Thumb lesson={hero} />
          <span className="hero-line"><Icon name="go" /><span><b>{watched[hero.id] && !watched[hero.id].done ? 'Carry on: ' : 'Watch next: '}{hero.title}</b><small>{clock(compile(hero).duration)}, {hero.topic}</small></span></span>
        </a>
      </section>}
      {!q && <Today />}
      {q ? <h1 className="page-title">Results for “{query.q}”</h1> : <div className="chips" role="group" aria-label="Filter lessons">{['For you', ...TOPICS].map((t) => <button key={t} aria-pressed={t === topic} onClick={() => setTopic(t)}>{t}</button>)}</div>}
      {list.length ? <div className="grid">{list.map((l) => <LessonCard key={l.id} lesson={l} />)}</div>
        : <div className="empty"><p>No lessons match “{query.q}”. Try “fork”, “endgame” or “opening”.</p><a className="btn" href="#/">Show all lessons</a></div>}
    </div>
  );
}

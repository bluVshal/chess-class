import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useStore } from './store.js';
import { go, useRoute } from './router.js';
import { ALL, KINDS, nextUnlock } from './lib/unlocks.js';
import { START_LEVELS } from './lib/elo.js';
import { currentUser } from './lib/auth.js';
import Login from './pages/Login.jsx';
import ThemeSwitch from './components/ThemeSwitch.jsx';
import Coach from './components/Coach.jsx';
import { Icon, Swatch } from './components/bits.jsx';

const pages = {
  '': lazy(() => import('./pages/Channel.jsx')), watch: lazy(() => import('./pages/Watch.jsx')), play: lazy(() => import('./pages/Play.jsx')),
  review: lazy(() => import('./pages/Review.jsx')), puzzles: lazy(() => import('./pages/Puzzles.jsx')), progress: lazy(() => import('./pages/Progress.jsx')), locker: lazy(() => import('./pages/Locker.jsx')), account: lazy(() => import('./pages/Account.jsx')),
};
const NAV = [['', 'Lessons', 'lessons'], ['play', 'Play', 'play'], ['puzzles', 'Puzzles', 'puzzles'], ['progress', 'Progress', 'progress'], ['locker', 'Locker', 'locker']];

class Guard extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidUpdate(p) { if (p.at !== this.props.at && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="empty"><h1>This page could not load</h1><p>{String(this.state.error.message)}</p><button className="btn" onClick={() => location.reload()}>Reload the page</button></div>;
  }
}

function Onboarding() {
  const start = useStore((s) => s.start);
  const ref = useRef();
  useLayoutEffect(() => { const c = gsap.context(() => { gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => { gsap.from('.level', { y: 18, autoAlpha: 0, stagger: 0.07, duration: 0.45, ease: 'power2.out' }); }); }, ref); return () => c.revert(); }, []);
  return (
    <main className="onboard" ref={ref}>
      <ThemeSwitch />
      <div className="onboard-coach"><Coach talking={false} /></div>
      <div>
        <h1>Hello, I’m Coach Hobbs.</h1>
        <p className="lede">I teach chess, one short episode at a time. Tell me where you are now, and I’ll pick your lessons, puzzles and opponents.</p>
        <div className="levels">
          {START_LEVELS.map((l) => <button key={l.rating} className="level" onClick={() => start(l.rating)}><span className="num">{l.rating}</span><span><b>{l.name}</b><small>{l.detail}</small></span></button>)}
        </div>
        <p className="muted">This is only a starting point. Your rating adjusts quickly over your first games.</p>
      </div>
    </main>
  );
}

function UnlockDialog() {
  const ids = useStore((s) => s.unlocked), { equip, set } = useStore.getState();
  const equipped = useStore((s) => s.equipped);
  const ref = useRef();
  const open = ids.length > 0;
  useEffect(() => {
    if (!open) return;
    ref.current.showModal();
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => { gsap.from(ref.current.querySelectorAll('.prize'), { scale: 0.6, rotation: -8, autoAlpha: 0, duration: 0.7, stagger: 0.12, ease: 'back.out(1.8)' }); });
    return () => mm.revert();
  }, [open]);
  if (!open) return null;
  const items = ALL.filter((i) => ids.includes(i.id));
  return (
    <dialog ref={ref} className="unlock" onClose={() => set({ unlocked: [] })}>
      <h2>New in your locker</h2>
      <p>You reached a rating of {Math.max(...items.map((i) => i.at))}. {items.length > 1 ? 'These are' : 'This is'} yours to keep, even if your rating drops.</p>
      <div className="prizes">{items.map((i) => (
        <div className="prize" key={i.id}><Swatch kind={i.kind} id={i.id} /><b>{i.name}</b><small>{KINDS[i.kind]}</small>
          <button className="btn small" disabled={equipped[i.kind] === i.id} onClick={() => equip(i.kind, i.id)}>{equipped[i.kind] === i.id ? 'In use' : 'Use it'}</button></div>))}
      </div>
      <button className="btn primary" autoFocus onClick={() => ref.current.close()}>Done</button>
    </dialog>
  );
}

function Search() {
  const { page, query } = useRoute();
  const [q, setQ] = useState(query.q ?? '');
  useEffect(() => { if (page !== '') setQ(''); }, [page]);
  return (
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/'); }}>
      <input type="search" aria-label="Search lessons" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value && query.q) go('/'); }} />
      <button aria-label="Search"><Icon name="search" /></button>
    </form>
  );
}

const user = currentUser(); // fixed until the page reloads
export default function App() {
  const { page } = useRoute();
  const onboarded = useStore((s) => s.onboarded), rating = useStore((s) => s.rating), peak = useStore((s) => s.peak);
  useEffect(() => { scrollTo(0, 0); }, [page]);
  if (!user) return <Login />;
  if (!onboarded) return <Onboarding />;
  const Page = pages[page] ?? pages[''];
  const next = nextUnlock(peak);
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to content</a>
      <header className="top">
        <a className="brand" href="#/"><Icon name="knight" /><span>Hobbs on Chess</span></a>
        <Search />
        <ThemeSwitch />
        <a className="rating-chip" href="#/progress" title={next ? `Next unlock at ${next.at}: ${next.name}` : 'Everything is unlocked'}><small>Rating</small><b className="num">{rating}</b></a>
        <a className="user-chip" href="#/account" aria-label={`Account: ${user.name}`}><Icon name="account" /><span>{user.name}</span></a>
      </header>
      <nav className="rail" aria-label="Main">{NAV.map(([p, name, icon]) => <a key={p} href={`#/${p}`} aria-current={(page === p || (p === '' && page === 'watch') || (p === 'play' && page === 'review')) ? 'page' : undefined}><Icon name={icon} /><span>{name}</span></a>)}</nav>
      <main id="main" tabIndex={-1}><Guard at={page}><Suspense fallback={<div className="empty muted">Loading…</div>}><Page /></Suspense></Guard></main>
      <UnlockDialog />
    </div>
  );
}

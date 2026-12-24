import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Chess } from 'chess.js';
import Board3D from '../three/Board3D.jsx';
import Coach from './Coach.jsx';
import { Icon, MoveInput } from './bits.jsx';
import { useStore } from '../store.js';
import { clock, compile, frameAt, stepAt } from '../lib/episode.js';

const speech = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
const pickVoice = () => { const v = speech?.getVoices() ?? []; return v.find((x) => /en-GB/i.test(x.lang) && x.localService) ?? v.find((x) => /^en/i.test(x.lang) && x.localService) ?? v.find((x) => /^en/i.test(x.lang)); };

/** The "video" player: a GSAP timeline over a compiled lesson, with a live board you can answer on. */
export default function Player({ lesson, startAt = 0, onProgress, onEnd, seekRef }) {
  const ep = useMemo(() => compile(lesson), [lesson]);
  const theme = useStore((s) => s.equipped), voice = useStore((s) => s.voice);
  const box = useRef(), bar = useRef(), time = useRef(), tween = useRef(), prev = useRef(startAt), solved = useRef(new Set()), spoken = useRef(-1), hold = useRef(null);
  const [frame, setFrame] = useState(() => frameAt(ep, startAt)), [step, setStep] = useState(() => stepAt(ep, startAt));
  const [playing, setPlaying] = useState(false), [ask, setAsk] = useState(null), [msg, setMsg] = useState(null), [speed, setSpeed] = useState(1), [ended, setEnded] = useState(false);
  const live = useRef({}); live.current = { playing, voice, speed, ask, onProgress, onEnd };

  const hush = () => { clearTimeout(hold.current?.timer); hold.current = null; speech?.cancel(); };
  const say = useCallback((i) => {
    spoken.current = i;
    if (!live.current.voice || !speech) return;
    speech.cancel();
    const u = new SpeechSynthesisUtterance(ep.steps[i].say);
    u.voice = pickVoice() ?? null; u.lang = 'en-GB'; u.rate = Math.min(2, 1.05 * live.current.speed);
    const h = { talking: true };
    u.onend = u.onerror = () => { h.talking = false; if (hold.current === h && h.waiting) { clearTimeout(h.timer); h.waiting = false; if (live.current.playing) tween.current.play(); } };
    hold.current = h;
    speech.speak(u);
  }, [ep]);

  const paint = useCallback((t) => {
    setFrame(frameAt(ep, t)); setStep(stepAt(ep, t));
    if (bar.current) { bar.current.value = t; bar.current.style.setProperty('--at', `${(t / ep.duration) * 100}%`); }
    if (time.current) time.current.textContent = `${clock(t)} / ${clock(ep.duration)}`;
  }, [ep]);

  useEffect(() => {
    const state = { t: 0 };
    let saved = 0;
    const tw = gsap.to(state, {
      t: ep.duration, duration: ep.duration, ease: 'none', paused: true,
      onUpdate() {
        const t = state.t, p = prev.current; prev.current = t;
        const { playing } = live.current;
        if (playing && t > p) {
          const s = stepAt(ep, t);
          if (s !== spoken.current) {
            // Let the coach finish the sentence before the next step starts.
            const h = hold.current;
            if (h?.talking && t - p < 1) { h.waiting = true; prev.current = p; tw.pause(ep.steps[s].start - 0.02, true); prev.current = ep.steps[s].start - 0.02; h.timer = setTimeout(() => { h.talking = false; if (h.waiting && live.current.playing) tw.play(); }, 9000); return; }
            say(s);
          }
          const a = ep.steps.find((x) => x.ask && x.ask.at > p && x.ask.at <= t && !solved.current.has(x.i));
          if (a) { tw.pause(a.ask.at, true); prev.current = a.ask.at; paint(a.ask.at); setAsk(a); setMsg(null); return; }
          if (Math.abs(t - saved) > 4) { saved = t; live.current.onProgress?.(t); }
        }
        paint(t);
      },
      onComplete() { setPlaying(false); setEnded(true); live.current.onEnd?.(); },
    });
    tween.current = tw; prev.current = startAt; solved.current = new Set(); spoken.current = -1;
    tw.time(startAt, true); paint(startAt); setAsk(null); setEnded(false); setPlaying(false);
    return () => { tw.kill(); hush(); };
  }, [ep]);

  useEffect(() => { tween.current.timeScale(speed); }, [speed, ep]);
  useEffect(() => { if (!voice) { const w = hold.current?.waiting; hush(); if (w && live.current.playing) tween.current.play(); } }, [voice]);

  const play = () => { if (ask) return; if (ended) { solved.current.clear(); seek(0); } live.current.playing = true; setPlaying(true); setEnded(false); tween.current.play(); };
  const pause = () => { live.current.playing = false; setPlaying(false); tween.current.pause(); hush(); spoken.current = -1; onProgress?.(tween.current.time()); };
  const seek = (t) => {
    const to = Math.max(0, Math.min(ep.duration - 0.05, t));
    hush(); spoken.current = -1; prev.current = to; setAsk(null); setMsg(null); setEnded(false);
    tween.current.time(to, true); paint(to);
    if (live.current.playing) tween.current.play();
  };
  if (seekRef) seekRef.current = (t) => { seek(t); play(); };

  const resume = () => { solved.current.add(ask.i); setAsk(null); live.current.playing = true; setPlaying(true); setEnded(false); tween.current.play(); };
  const answer = (m) => {
    const c = new Chess(ask.ask.fen), san = c.move({ from: m.from, to: m.to, promotion: m.promotion }).san;
    if (ask.ask.answer.includes(san)) { setMsg({ ok: true, text: `Yes, ${san}.` }); setTimeout(() => setMsg(null), 1600); resume(); } else setMsg({ text: `${san} is legal, but there is something better. ${ask.ask.hint}` });
  };
  const keys = (e) => {
    if (/INPUT|BUTTON|SELECT/.test(e.target.tagName) && e.target !== bar.current) return;
    if (e.key === ' ') { e.preventDefault(); playing ? pause() : play(); }
    if (e.target !== bar.current && e.key === 'ArrowRight') seek(tween.current.time() + 5);
    if (e.target !== bar.current && e.key === 'ArrowLeft') seek(tween.current.time() - 5);
  };

  const f = ep.frames[frame], s = ep.steps[step];
  const flip = f.fen.split(' ')[1] === 'b' && !!ask || (ask && ask.ask.fen.split(' ')[1] === 'b');
  const talking = playing && !ask;
  return (
    <div className="player" ref={box} onKeyDown={keys} tabIndex={0} aria-label={`Lesson player: ${lesson.title}`}>
      <div className="screen">
        <Board3D fen={ask ? ask.ask.fen : f.fen} theme={theme} view="angle" flip={!!flip} last={ask ? null : f.last} arrows={ask ? [] : f.arrows} mark={ask ? [] : f.mark}
          movable={ask ? ask.ask.fen.split(' ')[1] : undefined} onMove={answer} label={`Board for ${lesson.title}. ${s.say}`} />
        {!playing && !ask && <button className="big-play" onClick={play} aria-label={ended ? 'Watch again' : 'Play lesson'}><Icon name="go" /></button>}
        <div className="pip"><Coach talking={talking} mood={ask ? 'think' : 'calm'} /></div>
      </div>
      <div className={`caption ${ask ? 'asking' : ''}`} aria-live="polite">
        {ask ? <><div><b>Your turn.</b> {s.say}{msg && <span className={msg.ok ? 'ok' : 'error'}> {msg.text}</span>}</div>
          <div className="ask-row"><MoveInput chess={new Chess(ask.ask.fen)} onMove={answer} />{!msg && <button className="btn small" onClick={() => setMsg({ text: ask.ask.hint })}>Hint</button>}<button className="btn small" onClick={resume}>Show me</button></div></>
          : <p>{msg?.ok && <b className="ok">{msg.text} </b>}{s.say}</p>}
      </div>
      <div className="controls">
        <button className="icon-btn" onClick={playing ? pause : play} disabled={!!ask} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'go'} /></button>
        <div className="scrub">
          <input ref={bar} type="range" min="0" max={ep.duration} step="0.1" defaultValue={startAt} aria-label="Position in lesson" onChange={(e) => seek(+e.target.value)} />
          {ep.chapters.slice(1).map((c) => <i key={c.t} style={{ left: `${(c.t / ep.duration) * 100}%` }} />)}
        </div>
        <span className="num time" ref={time}>{clock(startAt)} / {clock(ep.duration)}</span>
        <button className="icon-btn" aria-pressed={voice} aria-label={voice ? 'Turn voice off' : 'Turn voice on'} onClick={() => useStore.setState({ voice: !voice })}><Icon name={voice ? 'sound' : 'mute'} /></button>
        <select aria-label="Speed" value={speed} onChange={(e) => setSpeed(+e.target.value)}>{[0.75, 1, 1.25, 1.5, 2].map((x) => <option key={x} value={x}>{x}×</option>)}</select>
        <button className="icon-btn" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen?.())}><Icon name="full" /></button>
      </div>
    </div>
  );
}

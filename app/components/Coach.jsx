import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { KNIGHT_BASE } from '../three/shapes.js';

const base = 'M' + [...KNIGHT_BASE.map(([r, y]) => [r, -y]), ...[...KNIGHT_BASE].reverse().map(([r, y]) => [-r, -y])].map((p) => p.map((n) => (n * 100).toFixed(1)).join(' ')).join('L') + 'Z';

/** Coach Hobbs: a boxwood knight who blinks, nods and talks. */
export default function Coach({ talking = false, mood = 'calm' }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const mm = gsap.matchMedia(ref);
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.set('.lid', { scaleY: 0, opacity: 1, svgOrigin: '10 -76' });
      gsap.to('.lid', { scaleY: 1, duration: 0.08, yoyo: true, repeat: 1, repeatDelay: 0.05, delay: 1, onComplete() { this.delay(2 + Math.random() * 3).restart(true); } });
      gsap.to('.head', { rotation: 1.5, duration: 2.6, yoyo: true, repeat: -1, ease: 'sine.inOut', transformOrigin: '30% 100%' });
    });
    return () => mm.revert();
  }, []);
  useLayoutEffect(() => {
    if (!talking) return;
    const mm = gsap.matchMedia(ref);
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.to('.jaw', { rotation: 13, duration: 0.13, yoyo: true, repeat: -1, ease: 'sine.inOut', repeatRefresh: true, svgOrigin: '7 -52' });
      gsap.to('.brow', { y: -2.5, duration: 0.7, yoyo: true, repeat: -1, ease: 'power1.inOut' });
    });
    return () => mm.revert();
  }, [talking]);
  return (
    <svg ref={ref} className="coach" viewBox="-46 -108 96 112" role="img" aria-label="Coach Hobbs, a wooden chess knight">
      <path d={base} fill="#b87f42" /><path d="M-33 0h66v-5h-66z" fill="#8f5d2c" />
      <g className="head">
        <g className="jaw"><path d="M5-54Q16-48 23-46Q30-42 33-44L31-39Q24-34 15-40Q8-41 4-47Z" fill="#b87f42" /></g>
        <path d="M-21-20Q-36-50-21-74Q-14-84-5-87L-4-101L6-87Q15-82 20-72L36-56Q38-49 32-46Q27-46 22-47Q13-51 5-47Q10-38 19-31Q23-26 22-20Z" fill="#e0ab69" />
        <path d="M-21-20Q-36-50-21-74Q-14-84-5-87Q-17-70-16-52Q-16-34-11-20Z" fill="#7a4a24" />
        <path d="M-4-101L6-87L-1-87Z" fill="#b87f42" />
        <ellipse cx="31" cy="-54" rx="1.700" ry="1.300" fill="#6d4120" />
        <circle cx="10" cy="-69" r="6.400" fill="#fffaf0" /><circle cx={mood === 'think' ? 9 : 12} cy={mood === 'think' ? -71 : -68.500} r="3.200" fill="#1c1c1b" /><circle cx="13" cy="-70" r="1" fill="#fff" />
        <path className="lid" d="M3.400-69a6.600 6.600 0 0 1 13.200 0v6h-13.200z" fill="#c98f4f" opacity="0" />
        <path className="brow" d={mood === 'happy' ? 'M3-78Q10-84 17-77' : 'M3-79Q10-82 17-77'} stroke="#6d4120" strokeWidth="2.600" fill="none" strokeLinecap="round" />
      </g>
      <path d="M-27-20h52l-3 9h-46z" fill="#1f6b45" /><path d="M6-12l7 0l3 17l-7-3l-6 4z" fill="#17553a" />
    </svg>
  );
}

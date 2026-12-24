import { useSyncExternalStore } from 'react';
import { Icon } from './bits.jsx';

const KEY = 'hobbs-theme', root = document.documentElement, system = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const listeners = new Set();
const apply = () => { root.dataset.theme = (saved() ?? (system.matches ? 'dark' : 'light')) === 'dark' ? 'dark' : 'light'; listeners.forEach((f) => f()); };
system.addEventListener('change', apply); // only matters until a choice is saved
addEventListener('storage', (e) => { if (e.key === KEY) apply(); });
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };

/** The choice belongs to this browser, not a profile, so it also covers the sign-in page. */
export default function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribe, () => root.dataset.theme) === 'dark';
  const flip = () => {
    const next = dark ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); apply(); } catch { root.dataset.theme = next; listeners.forEach((f) => f()); }
  };
  return <button type="button" className="theme-switch" role="switch" aria-checked={dark} aria-label="Dark theme" title={dark ? 'Switch to light' : 'Switch to dark'} onClick={flip}><span className="track"><span className="knob"><Icon name={dark ? 'moon' : 'sun'} /></span></span></button>;
}

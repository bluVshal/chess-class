import { useSyncExternalStore } from 'react';
const sub = (f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const go = (path) => { location.hash = path; };
export function useRoute() {
  const hash = useSyncExternalStore(sub, () => location.hash);
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  const [page = '', id] = path.split('/');
  return { page, id, query: Object.fromEntries(new URLSearchParams(query)) };
}

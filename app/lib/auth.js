// SAMPLE sign-in. Profiles live in this browser and there is no server, so this separates
// learners who share a computer. It does not protect data from someone who can open the
// browser's developer tools. Replace register/signIn with calls to a server for real accounts.
const ACCOUNTS = 'hobbs-accounts', SESSION = 'hobbs-session';
export const GUEST_KEY = 'hobbs-on-chess';
const ITERATIONS = 600_000;

export const keyFor = (id) => (!id || id === 'guest' ? GUEST_KEY : `${GUEST_KEY}:${id}`);
const read = () => { try { const a = JSON.parse(localStorage.getItem(ACCOUNTS)); return Array.isArray(a) ? a : []; } catch { return []; } };
const write = (a) => localStorage.setItem(ACCOUNTS, JSON.stringify(a));
const same = (a, b) => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));

async function derive(password, salt, iterations) {
  if (!globalThis.crypto?.subtle) throw new Error('Profiles need a secure page: use localhost or https.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations }, key, 256));
}

export const hasAccounts = () => read().length > 0;
export const guestHasProgress = () => { try { return !!JSON.parse(localStorage.getItem(GUEST_KEY))?.state?.onboarded; } catch { return false; } };

/** Who is signed in: { id, name }, or null. */
export function currentUser() {
  const id = sessionStorage.getItem(SESSION) ?? localStorage.getItem(SESSION);
  if (id === 'guest') return { id, name: 'Guest' };
  const a = read().find((x) => x.id === id);
  return a ? { id: a.id, name: a.name } : null;
}
function begin(id, remember) {
  signOut();
  (remember ? localStorage : sessionStorage).setItem(SESSION, id);
}
export function signOut() { sessionStorage.removeItem(SESSION); localStorage.removeItem(SESSION); }
export const continueAsGuest = () => begin('guest', true);

export async function register({ name, password, remember, copyGuest }) {
  name = name.trim();
  if (!name || name.length > 40) throw new Error('Enter a name of up to 40 characters.');
  if (password.length < 8) throw new Error('Use at least 8 characters for the password.');
  if (read().some((a) => same(a.name, name))) throw new Error('That name is already used in this browser. Sign in instead, or pick another.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16))), id = hex(crypto.getRandomValues(new Uint8Array(8)));
  const hash = await derive(password, salt, ITERATIONS);
  if (copyGuest && guestHasProgress()) localStorage.setItem(keyFor(id), localStorage.getItem(GUEST_KEY));
  write([...read(), { id, name, salt, hash, iterations: ITERATIONS }]);
  begin(id, remember);
}
export async function signIn({ name, password, remember }) {
  const a = read().find((x) => same(x.name, name.trim()));
  if (!a || (await derive(password, a.salt, a.iterations)) !== a.hash) throw new Error('That name and password do not match a profile in this browser.');
  begin(a.id, remember);
}
export function removeProfile(id) {
  localStorage.removeItem(keyFor(id));
  write(read().filter((a) => a.id !== id));
  signOut();
}

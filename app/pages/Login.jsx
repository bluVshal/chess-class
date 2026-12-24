import { useState } from 'react';
import { continueAsGuest, guestHasProgress, hasAccounts, register, signIn } from '../lib/auth.js';
import ThemeSwitch from '../components/ThemeSwitch.jsx';
import Coach from '../components/Coach.jsx';

export default function Login() {
  const [mode, setMode] = useState(hasAccounts() ? 'in' : 'new'), [name, setName] = useState(''), [password, setPassword] = useState(''), [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true), [copyGuest, setCopy] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const creating = mode === 'new', guest = guestHasProgress();
  // Reloading opens the chosen profile's own saved data from a clean start.
  const enter = () => location.reload();
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await (creating ? register : signIn)({ name, password, remember, copyGuest }); enter(); } catch (x) { setError(x.message); setBusy(false); }
  };
  const swap = () => { setMode(creating ? 'in' : 'new'); setError(''); setPassword(''); };
  return (
    <main className="onboard login">
      <ThemeSwitch />
      <div className="onboard-coach"><Coach /></div>
      <div>
        <h1>{creating ? 'Create your profile' : 'Welcome back'}</h1>
        <form className="login-form" onSubmit={submit}>
          <label>Name<input name="username" autoComplete="username" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required /></label>
          <label>Password<input name="password" type={show ? 'text' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={creating ? 8 : undefined} required aria-describedby="login-note" /></label>
          <label className="option"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
          <label className="option"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Keep me signed in on this computer</label>
          {creating && guest && <label className="option"><input type="checkbox" checked={copyGuest} onChange={(e) => setCopy(e.target.checked)} />Copy the progress already in this browser</label>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary big" disabled={busy}>{busy ? 'One moment…' : creating ? 'Create profile' : 'Sign in'}</button>
          <p id="login-note" className="login-note">This is a sample sign-in. Your profile stays in this browser, and the password does not encrypt it or reset if you forget it. Don’t reuse a password from another site.</p>
        </form>
        <div className="actions"><button className="btn" onClick={swap}>{creating ? 'I have a profile' : 'Create a profile'}</button><button className="btn" onClick={() => { continueAsGuest(); enter(); }}>{guest ? 'Continue without signing in, with my saved progress' : 'Continue without signing in'}</button></div>
      </div>
    </main>
  );
}

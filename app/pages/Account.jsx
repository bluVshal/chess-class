import { useRef, useState } from 'react';
import { useStore, snapshot } from '../store.js';
import { currentUser, removeProfile, signOut } from '../lib/auth.js';
import { makeBackup, readBackup } from '../lib/backup.js';
import { dayKey } from '../lib/stats.js';

export default function Account() {
  const user = currentUser() ?? { id: 'guest', name: 'Guest' }, guest = user.id === 'guest';
  const file = useRef(), [msg, setMsg] = useState(null), [pending, setPending] = useState(null), [sure, setSure] = useState(false);
  const save = () => {
    const url = URL.createObjectURL(new Blob([makeBackup(snapshot())], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `hobbs-chess-backup-${dayKey()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    setMsg(null); setPending(null);
    try { if (f.size > 5e6) throw new Error('That file is too large to be a backup.'); setPending(readBackup(await f.text())); } catch (x) { setMsg({ error: true, text: x.message }); }
  };
  const restore = () => { useStore.setState(pending); setPending(null); setMsg({ text: 'Backup restored.' }); };
  return (
    <div className="progress-page">
      <h1>{guest ? 'Not signed in' : `Signed in as ${user.name}`}</h1>
      <p className="lede">Your progress is saved in this browser only. Nothing is sent to a server, so clearing your browsing data erases it.</p>
      <div className="actions"><button className="btn" onClick={() => { signOut(); location.reload(); }}>{guest ? 'Sign in or create a profile' : 'Sign out'}</button></div>
      <h2>Backup</h2>
      <p>Keep a copy somewhere safe, or use it to move to another computer. It holds your progress and games, not your password.</p>
      <div className="actions"><button className="btn primary" onClick={save}>Download a backup</button><button className="btn" onClick={() => file.current.click()}>Restore from a file</button><input ref={file} type="file" accept="application/json,.json" hidden onChange={pick} /></div>
      {pending && <div className="note" role="alert"><b>Replace your current progress?</b> The backup has a rating of {pending.rating} and {pending.games.length} saved games. Your rating now is {useStore.getState().rating}.<div className="actions"><button className="btn danger" onClick={restore}>Replace my progress</button><button className="btn" onClick={() => setPending(null)}>Cancel</button></div></div>}
      {msg && <p role="status" className={msg.error ? 'error' : 'ok'}>{msg.text}</p>}
      {!guest && <><h2>Delete this profile</h2><p>This erases {user.name}’s progress from this browser. It cannot be undone.</p><button className={sure ? 'btn danger' : 'btn'} onBlur={() => setSure(false)} onClick={() => { if (!sure) return setSure(true); removeProfile(user.id); location.reload(); }}>{sure ? 'Yes, delete it' : 'Delete profile'}</button></>}
    </div>
  );
}

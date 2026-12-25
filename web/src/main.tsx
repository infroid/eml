import '../../design/eml.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { door } from '../../design/draw';
import { Admin } from './Admin';
import { Dashboard } from './Dashboard';
import { Editor } from './Editor';
import { type Me, api } from './api';
import { Button, Door, DoorsSkeleton, EmptyState, Icon, Notice, Shell } from './ui';

function useRoute() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => (setHash(location.hash || '#/'), window.scrollTo(0, 0));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#/, '').split('/').filter(Boolean);
}

const POINTS = [
  ['Free, both ways', 'You pay nothing. Neither does your tenant.'],
  ['Read by a person', 'Every listing is checked by hand before it goes live.'],
  ['Private stays private', 'Your flat number is never shown. Your phone number only if you say so.'],
];
/** The door opens when the way in has the pointer or the focus. */
function SignIn() {
  const [near, setNear] = useState(false);
  return (
    <div class="eml-split eml-hello">
      <div class="eml-stack words">
        <h1 class="eml-title">Let your home, keep the brokerage</h1><p class="eml-lead">A few details and three photos. Tenants come straight to you.</p>
        <div class="eml-stack tight"><div class="eml-row" onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} onFocusIn={() => setNear(true)} onFocusOut={() => setNear(false)}><Button variant="primary" size="lg" href="/auth/google?next=/app/">Continue with Google</Button></div>
          <p class="eml-hint">We keep only your name and email address, to run your account.</p></div>
        <ul class="eml-ticks one">{POINTS.map(([t, d]) => <li key={t}><Icon name="check" size={24} /><span><b>{t}</b>{d}</span></li>)}</ul>
      </div>
      <Door state={near ? 'open' : 'ajar'} />
    </div>
  );
}

function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [outErr, setOutErr] = useState('');
  const [tries, setTries] = useState(0);
  const [page, id] = useRoute();
  useEffect(() => {
    setLoadErr('');
    api<Me>('GET', '/api/me').then(setMe).catch((e) => setLoadErr(e.message));
  }, [tries]);
  if (loadErr) return <Shell><div class="eml-under" role="alert"><EmptyState level="h1" art={door('shut')} title="We could not load your account" action={<Button onClick={() => setTries(tries + 1)}>Try again</Button>}>{loadErr}</EmptyState></div></Shell>;
  if (!me) return <Shell><div class="eml-under" aria-busy="true"><h1 class="eml-sr">Your homes</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></div></Shell>;
  if (!me.signedIn) return <Shell><SignIn /></Shell>;
  const signOut = async () => {
    try { await api('POST', '/auth/logout'); location.assign('/app/'); } catch (e: any) { setOutErr(e.message); }
  };
  const admin = me.role === 'admin';
  const editing = page === 'new' || page === 'edit';
  return (
    <Shell
      links={[{ label: 'My homes', href: '#/', on: !page }, ...(admin ? [{ label: 'Waiting', href: '#/admin', on: page === 'admin' }] : [])]}
      menu={[{ label: 'Public site', icon: 'eye', href: '/browse' }, { label: 'Sign out', icon: 'out', onClick: signOut }]}
    >
      {outErr && <Notice tone="wrong" title="Could not sign out">{outErr}</Notice>}
      {editing ? <Editor key={page === 'edit' ? id : 'new'} id={page === 'edit' ? id : undefined} me={me} /> : page === 'admin' && admin ? <Admin me={me} id={id} /> : <Dashboard />}
    </Shell>
  );
}

render(<App />, document.getElementById('root')!);

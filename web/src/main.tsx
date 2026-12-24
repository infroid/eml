import '../../design/eml.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Admin } from './Admin';
import { Dashboard } from './Dashboard';
import { Editor } from './Editor';
import { type Me, api } from './api';
import { Button, Icon, Notice, RowSkeleton, Shell } from './ui';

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
function SignIn() {
  const [cover, setCover] = useState<{ src: string; alt: string }>();
  useEffect(() => {
    fetch('/listings.json').then((r) => r.json()).then((j: any) => { const l = j.listings.find((x: any) => x.cover); if (l) setCover({ src: `/${l.cover}`, alt: l.coverAlt ?? '' }); }).catch(() => {});
  }, []);
  return (
    <div class="eml-split eml-start eml-middle">
      <div class="eml-stack wide">
        <div class="eml-stack tight"><h1 class="eml-display">List your home, keep the brokerage</h1><p class="eml-lead">A few details and three photos. Tenants come straight to you.</p></div>
        <ul class="eml-points">{POINTS.map(([t, d]) => <li key={t}><Icon name="check" size={22} /><span><b>{t}</b>{d}</span></li>)}</ul>
        <div class="eml-stack tight eml-go"><Button variant="primary" size="lg" href="/auth/google?next=/app/">Continue with Google</Button><p class="eml-hint">We keep only your name and email address, to run your account.</p></div>
      </div>
      <div class="eml-photo eml-portrait">{cover && <img src={cover.src} alt={cover.alt} />}</div>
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
  if (loadErr) return <Shell><div class="eml-under"><Notice tone="wrong" title="We could not load your account" action={<Button size="sm" onClick={() => setTries(tries + 1)}>Try again</Button>}>{loadErr}</Notice></div></Shell>;
  if (!me) return <Shell><div class="eml-under" aria-busy="true"><span class="eml-sr" role="status">Loading</span><RowSkeleton /></div></Shell>;
  if (!me.signedIn) return <Shell><SignIn /></Shell>;
  const signOut = async () => {
    try { await api('POST', '/auth/logout'); location.assign('/app/'); } catch (e: any) { setOutErr(e.message); }
  };
  const admin = me.role === 'admin';
  const editing = page === 'new' || page === 'edit';
  return (
    <Shell
      links={[{ label: 'My listings', href: '#/', on: !page }, ...(admin ? [{ label: 'Review', href: '#/admin', on: page === 'admin' }] : [])]}
      menu={[{ label: 'Public site', icon: 'eye', href: '/browse' }, { label: 'Sign out', icon: 'out', onClick: signOut }]}
    >
      {outErr && <Notice tone="wrong" title="Could not sign out">{outErr}</Notice>}
      {editing ? <Editor key={page === 'edit' ? id : 'new'} id={page === 'edit' ? id : undefined} me={me} /> : page === 'admin' && admin ? <Admin /> : <Dashboard me={me} />}
    </Shell>
  );
}

render(<App />, document.getElementById('root')!);

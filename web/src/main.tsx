import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LOGO } from '../../worker/src/brand';
import { Admin } from './Admin';
import { Dashboard } from './Dashboard';
import { Editor } from './Editor';
import { type Me, api } from './api';

function useRoute() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => (setHash(location.hash || '#/'), window.scrollTo(0, 0));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#/, '').split('/').filter(Boolean);
}

function SignIn() {
  return (
    <main class="narrow">
      <div class="card stack">
        <div class="brand" role="img" aria-label="EaseMyLease" dangerouslySetInnerHTML={{ __html: LOGO }} />
        <h1>List your home, keep the brokerage</h1>
        <p>Sign in with Google to add your property, upload photos and send it for review. You approve nothing alone: every listing is checked by hand before it goes live.</p>
        <a class="btn primary wide" href="/auth/google?next=/app/">Continue with Google</a>
      </div>
    </main>
  );
}

function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [tries, setTries] = useState(0);
  const route = useRoute();
  useEffect(() => {
    setLoadErr('');
    api<Me>('GET', '/api/me').then(setMe).catch((e) => setLoadErr(e.message));
  }, [tries]);
  if (loadErr) return <main class="narrow"><div class="card stack"><div class="notice bad">Could not reach EaseMyLease: {loadErr}</div><button class="btn primary" onClick={() => setTries(tries + 1)}>Try again</button></div></main>;
  if (!me) return <main class="narrow"><p class="muted">Loading…</p></main>;
  if (!me.signedIn) return <SignIn />;
  const [page, id] = route;
  const logout = async () => {
    try { await api('POST', '/auth/logout'); location.assign('/app/'); } catch (e: any) { alert(`Could not sign out: ${e.message}`); }
  };
  return (
    <>
      <header class="top">
        <a class="brand" href="#/" aria-label="EaseMyLease home" dangerouslySetInnerHTML={{ __html: LOGO }} />
        <nav>
          <a href="#/" aria-current={!page ? 'page' : undefined}>My listings</a>
          {me.role === 'admin' && <a href="#/admin" aria-current={page === 'admin' ? 'page' : undefined}>Review</a>}
          <a href="/browse">Public site</a>
          <a href="#" onClick={(e) => (e.preventDefault(), logout())}>Sign out</a>
        </nav>
      </header>
      <main class="wrap">
        {page === 'new' || page === 'edit' ? <Editor key={page === 'edit' ? id : 'new'} id={page === 'edit' ? id : undefined} me={me} />
          : page === 'admin' && me.role === 'admin' ? <Admin />
          : <Dashboard me={me} />}
      </main>
    </>
  );
}

render(<App />, document.getElementById('root')!);

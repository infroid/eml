import '../../design/eml.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { door } from '../../design/draw';
import { Admin } from './Admin';
import { Dashboard } from './Dashboard';
import { MyDetails } from './Details';
import { Editor } from './Editor';
import { MyMessages } from './Messages';
import { MoveInPage } from './MoveIn';
import { Rental } from './Rental';
import { AddExisting, Rentals, StartRental } from './Rentals';
import { type Me, api } from './api';
import { Button, Door, DoorsSkeleton, EmptyState, Icon, Notice, Shell } from './ui';
import type { RentalLine } from './words';

function useRoute() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => (setHash(location.hash || '#/'), window.scrollTo(0, 0));
    addEventListener('hashchange', on);
    setHash(location.hash || '#/'); // it may have changed before we listened
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#/, '').split('/').filter(Boolean);
}

const POINTS = [
  ['Free, both ways', 'You pay nothing. Neither does your tenant.'],
  ['Read by a person', 'Every listing is checked by hand before it goes live.'],
  ['Private stays private', 'Your flat number is never shown. Your phone number only if you say so.'],
];
const ASK_POINTS = [
  ['See it first', 'Pick a day to visit, and the owner says yes or no.'],
  ['Everybody types their own details', 'Add the people you move in with by email. Nobody types an Aadhaar number here.'],
  ['Read before you agree', 'You see the draft of the rent agreement before it goes anywhere.'],
];
/** The door opens when the way in has the pointer or the focus. Signing in leads back to the page that was asked for. */
function SignIn({ page }: { page?: string }) {
  const [near, setNear] = useState(false);
  const renting = page === 'rent' || page === 'rental' || page === 'rentals';
  const [title, lead] = !renting ? ['Let your home, keep the brokerage', 'A few details and three photos. Tenants come straight to you.'] : page === 'rent' ? ['Visit or rent this home', 'Sign in, and your request goes straight to the owner. No brokerage.'] : ['Sign in to see your agreement', 'Requests, drafts and registered papers are open only to the people in them.'];
  return (
    <div class="eml-split eml-hello">
      <div class="eml-stack words">
        <h1 class="eml-title">{title}</h1><p class="eml-lead">{lead}</p>
        <div class="eml-stack tight"><div class="eml-row" onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} onFocusIn={() => setNear(true)} onFocusOut={() => setNear(false)}><Button variant="primary" size="lg" href={`/auth/google?next=${encodeURIComponent(`/app/${location.hash}`)}`}>Continue with Google</Button></div>
          <p class="eml-hint">Google gives us only your name and email address.</p></div>
        <ul class="eml-ticks one">{(renting ? ASK_POINTS : POINTS).map(([t, d]) => <li key={t}><Icon name="check" size={24} /><span><b>{t}</b>{d}</span></li>)}</ul>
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
  const [page, id, extra] = useRoute();
  const [deals, setDeals] = useState<{ on: boolean; owns: boolean; results: RentalLine[] } | null>(null);
  const [dealsErr, setDealsErr] = useState('');
  useEffect(() => {
    setLoadErr('');
    api<Me>('GET', '/api/me').then(setMe).catch((e) => setLoadErr(e.message));
  }, [tries]);
  // Again on every page: what waits for you changes with what you and the others just did.
  const countDeals = () => void api('GET', '/api/rentals').then((r) => (setDeals(r), setDealsErr(''))).catch((e) => setDealsErr(e.message));
  useEffect(() => { if (me?.signedIn) countDeals(); }, [me, page, id]);
  if (loadErr) return <Shell><div class="eml-under" role="alert"><EmptyState level="h1" art={door('shut')} title="We could not load your account" action={<Button onClick={() => setTries(tries + 1)}>Try again</Button>}>{loadErr}</EmptyState></div></Shell>;
  if (!me) return <Shell><div class="eml-under" aria-busy="true"><h1 class="eml-sr">Your homes</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></div></Shell>;
  if (!me.signedIn) return <Shell><SignIn page={page} /></Shell>;
  const signOut = async () => {
    try { await api('POST', '/auth/logout'); location.assign('/app/'); } catch (e: any) { setOutErr(e.message); }
  };
  const admin = me.role === 'admin';
  const editing = page === 'new' || page === 'edit';
  const agreements = page === 'rentals' || page === 'rental' || page === 'rent', waits = deals?.results.filter((r) => r.yourMove).length ?? 0;
  const others = (r: any) => deals?.results.filter((x) => x.part === 'owner' && x.listingId === r.home.id && x.id !== r.id && x.status === 'sent').length ?? 0;
  const view = editing ? <Editor key={page === 'edit' ? id : 'new'} id={page === 'edit' ? id : undefined} me={me} />
    : page === 'admin' && admin ? <Admin me={me} id={id} on={!!deals?.on} />
    : page === 'rent' && id ? <StartRental key={id} slug={id} />
    : page === 'rental' && id ? <Rental key={id} id={id} others={others} onMoved={countDeals} />
    : page === 'rentals' && id === 'add' ? <AddExisting home={extra} />
    : page === 'rentals' ? <Rentals items={deals?.results ?? null} on={!!deals?.on} err={dealsErr} owns={!!deals?.owns} />
    : page === 'move-in' && id ? <MoveInPage key={id} id={id} />
    : page === 'me' ? <MyDetails key={`${id}/${extra}`} as={id === 'owner' || id === 'tenant' ? id : undefined} back={extra && `#/rental/${extra}`} name={me.name} />
    : page === 'messages' ? <MyMessages />
    : <Dashboard deals={deals?.results ?? []} on={!!deals?.on} />;
  return (
    <Shell
      links={[{ label: <span class="mine"><span>My </span>homes</span>, href: '#/', on: !page }, ...(deals?.on ? [{ label: 'Agreements', count: waits, href: '#/rentals', on: agreements }] : []), ...(admin ? [{ label: 'Waiting', href: '#/admin', on: page === 'admin', wide: deals?.on }] : [])]}
      menu={[...(admin && deals?.on ? [{ label: 'Homes to review', icon: 'home', href: '#/admin', narrow: true }] : []), ...(deals?.on ? [{ label: 'My details', icon: 'person', href: '#/me' }] : []), ...(me.messages?.email || me.messages?.whatsapp ? [{ label: 'Messages', icon: 'phone', href: '#/messages' }] : []), { label: 'Public site', icon: 'eye', href: '/browse' }, { label: 'Sign out', icon: 'out', onClick: signOut }]}
    >
      {outErr && <Notice tone="wrong" title="Could not sign out">{outErr}</Notice>}
      {view}
    </Shell>
  );
}

render(<App />, document.getElementById('root')!);

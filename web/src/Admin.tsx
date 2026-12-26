import { useEffect, useRef, useState } from 'preact/hooks';
import { door, tray } from '../../design/draw';
import { cap, plural } from '../../design/html';
import { History } from './History';
import { MessageStatus } from './Messages';
import { OfferDialog } from './Offer';
import { Checks, NoteDialog, Review } from './Review';
import { type Me, api } from './api';
import { changedWords, changesOf, day, when } from './changes';
import { Button, Dialog, DoorsSkeleton, EmptyState, Figure, Meter, Notice, Table, TextField, Toast, useToast } from './ui';

const NAMES: Record<string, string> = { workerRequests: 'Page requests', d1RowsRead: 'Database reads', d1RowsWritten: 'Database writes', kvReads: 'Photo reads', kvWrites: 'Photo saves' };
type Page = { results: any[]; hasMore: boolean };

function stateOf(h: any) {
  if (h.status === 'published') return h.edit === 'waiting' ? 'Open, a change waits for you' : h.edit ? 'Open, a change was sent back' : 'Open';
  if (h.status === 'paused') return h.ownerBlocked ? 'Offline, its owner is blocked' : 'Paused';
  if (h.status === 'rejected') return h.publishedAt ? 'Taken down' : 'Sent back';
  return ({ submitted: 'Waiting for you', rented: 'Rented', draft: 'Draft', archived: 'Removed by its owner' } as Record<string, string>)[h.status] ?? h.status;
}
const Home = ({ slug, title, live, children }: { slug: string; title: string; live: boolean; children?: string }) => (
  <><a class="eml-link" href={live ? `/l/${slug}` : `/l/${slug}/preview`} target="_blank" rel="noopener">{title}</a>{children && <span class="eml-hint">{children}</span>}</>
);

function Waiting({ queue }: { queue: any[] }) {
  if (!queue.length) return <EmptyState art={tray()} title="All read">A home lands here as soon as its owner sends it, and so does every change to an approved one.</EmptyState>;
  const line = (l: any) => (l.edit ? `Changed: ${changedWords(changesOf(l))}. ${l.status === 'published' ? 'The earlier version stays live meanwhile.' : 'The home is off the site.'}` : 'New home from its owner');
  return (
    <ul class="eml-cells eml-queue">{queue.map((l) => (
      <li key={l.id}><Figure svg={door('ajar')} /><div><h2 class="eml-subheading">{l.title}</h2><p class="eml-soft">{line(l)}</p><Checks checks={l.checks} missing={l.missing} /></div><Button href={`#/admin/${l.id}`}>Read it</Button></li>
    ))}</ul>
  );
}

function Overdue({ check, asked }: { check: any; asked: boolean }) {
  if (!check?.overdue.length) return null;
  return (
    <section class="eml-section"><h2 class="eml-heading">Are these still free?</h2><p class="eml-soft eml-gap">Their owners have not said so for 30 days. They stay on the site. {asked ? 'We asked each of them once, unless they switched messages off.' : 'Nobody is written to.'} You could ask, or take one down.</p>
      <Table caption="Homes nobody confirmed for 30 days" columns={['Home', 'Last confirmed']} rows={check.overdue.map((h: any) => ({ key: h.id, cells: [<Home slug={h.slug} title={h.title} live>{h.email}</Home>, day(h.since)] }))} /></section>
  );
}

function Today({ usage, check }: { usage: any; check: any }) {
  return (
    <section class="eml-stack"><h2 class="eml-heading">Today</h2>
      {check && <p>{check.lastRun ? `The daily check last ran on ${when(check.lastRun)}.` : 'The daily check has not run yet. It starts once its secret is set.'}</p>}
      {!usage?.configured && <p class="eml-soft">{usage?.note ?? 'Loading'}</p>}
      {usage?.lines?.map((x: any) => <Meter key={x.metric} label={NAMES[x.metric] ?? x.metric} used={x.used} limit={x.limit} status={x.status} />)}
      {usage?.errors?.length > 0 && <p class="eml-hint">Could not read: {usage.errors.join('; ')}</p>}
      {usage?.configured && usage.note && <p class="eml-hint">{usage.note}</p>}</section>
  );
}

type Ask = { title: string; text: string; action: string; run: () => void };
/** What a tap on a person does, in the words of the question before it. */
function personActions(u: any, me: Me, on: boolean, ask: (a: Ask) => void, services: (u: any) => void, send: (path: string, body: unknown, done: string) => void) {
  const name = u.name ? `${u.name} (${u.email})` : u.email; // people choose their own name, so the address is always there
  const role = (to: string, done: string) => () => send(`/api/admin/users/${u.id}/role`, { role: to }, done);
  const block = (value: boolean, done: string) => () => send(`/api/admin/users/${u.id}/blocked`, { value }, done);
  if (u.id === me.id) return <span class="eml-soft">You</span>;
  if (u.blocked) return <Button size="sm" onClick={block(false, `${name} can sign in again. Their homes stay paused until they open them.`)}>Unblock</Button>;
  if (u.role === 'admin') return <Button size="sm" onClick={() => ask({ title: `Remove ${name} as an admin?`, text: 'They keep their account and their own homes. You can name them again later.', action: 'Remove as admin', run: role('member', `${name} is no longer an admin.`) })}>Remove as admin</Button>;
  if (u.role === 'broker') return <><Button size="sm" onClick={() => services(u)}>Services and fees</Button><Button size="sm" onClick={() => ask({ title: `Remove ${name} as a partner?`, text: 'They keep their account. An agreement or a police verification that is with them now is no longer open to them: its owner can pick somebody else.', action: 'Remove as partner', run: role('member', `${name} is no longer a partner.`) })}>Remove as partner</Button></>;
  return (<>
    {on && <Button size="sm" onClick={() => ask({ title: `Make ${name} a partner broker?`, text: 'Owners can then pick them for the registration and the police verification. Who registers sees every detail in the agreement, PAN included, until that is done. Name only people you have an agreement with, and write down their services and fees next.', action: 'Make partner', run: role('broker', `${name} is a partner now.`) })}>Make partner</Button>}
    <Button size="sm" onClick={() => ask({ title: `Make ${name} an admin?`, text: 'They can do everything you can on this page: approve homes, take them down, read private details, block people and name admins.', action: 'Make admin', run: role('admin', `${name} is an admin now.`) })}>Make admin</Button>
    <Button size="sm" onClick={() => ask({ title: `Block ${name}?`, text: `Their sign-in and any AI they connected stop at once. ${u.live ? `${plural(u.live, 'live home')} of theirs ${u.live === 1 ? 'goes' : 'go'} offline.` : 'They have no live home.'} You can unblock them later.`, action: 'Block', run: block(true, `${name} is blocked.`) })}>Block</Button></>);
}

/** `on`: agreements are switched on, so partners can be named. */
export function Admin({ me, id, on }: { me: Me; id?: string; on: boolean }) {
  const [queue, setQueue] = useState<any[] | null>(null);
  const [homes, setHomes] = useState<Page | null>(null);
  const [people, setPeople] = useState<Page | null>(null);
  const [usage, setUsage] = useState<any>(null);
  const [check, setCheck] = useState<any>(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0); // counts what was done here, so the history below knows to load again
  const [down, setDown] = useState<any>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [offer, setOffer] = useState<any>(null);
  const toast = useToast();
  const words = useRef('');
  const fail = (e: any) => setErr(e.message);
  /** One page of homes or people. An answer to an older search is dropped. */
  const find = async (what: 'listings' | 'users', page = 1) => {
    const asked = words.current;
    const r = await api<Page>('GET', `/api/admin/${what}?${new URLSearchParams({ q: asked, page: String(page) })}`);
    if (asked === words.current) (what === 'users' ? setPeople : setHomes)((was) => (page > 1 && was ? { ...r, results: [...was.results, ...r.results] } : r));
  };
  const load = () => Promise.all([api('GET', '/api/admin/queue').then(setQueue), find('listings'), find('users'), api('GET', '/api/admin/check').then(setCheck)]).catch(fail);
  useEffect(() => { void load(); api('GET', '/api/admin/usage').then(setUsage).catch(fail); }, []);
  useEffect(() => {
    if (words.current === q.trim()) return;
    const t = setTimeout(() => { words.current = q.trim(); Promise.all([find('listings'), find('users')]).catch(fail); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  // Show the error, and reload so a stale page (another admin acted, or the owner edited) is replaced by the current one.
  const send = async (path: string, body: unknown, done: string) => {
    if (busy) return;
    setErr(''); setBusy(true); toast.clear();
    try { await api('POST', path, body); toast.say(done); if (id) location.hash = '#/admin'; } catch (e: any) { setErr(e.message); window.scrollTo(0, 0); }
    await load(); setVersion((n) => n + 1); setBusy(false);
  };
  const next = (what: 'listings' | 'users', list: Page) => list.hasMore && <div class="eml-under"><Button onClick={() => void find(what, list.results.length / 50 + 1).catch(fail)}>Show more</Button></div>;
  const l = id ? queue?.find((x) => x.id === id) : null;
  const n = queue?.length ?? 0;
  const problem = err && <div class="eml-under"><Notice tone="wrong" title="That did not work">{err}</Notice></div>;
  const said = toast.said && <Toast said={toast.said} onDone={toast.clear} />;
  if (id) {
    return (
      <>{problem}
        {l ? <Review key={l.id} l={l} busy={busy} onSendBack={(note) => send(`/api/admin/listings/${l.id}/reject`, { note }, 'Sent back to the owner with your note.')}
          onApprove={() => send(`/api/admin/listings/${l.id}/approve`, { revision: l.updatedAt }, l.edit ? `Approved. The change to ${l.live.title} is in place.` : `Approved. ${l.title} is live.`)} /> // approval names the exact version on screen; if the owner changed it since, the server refuses
          : queue && !busy ? <div class="eml-under"><EmptyState level="h1" art={tray()} title="This one no longer waits" action={<Button href="#/admin">See what waits</Button>}>It was decided already, or its owner took it back.</EmptyState></div> : <div class="eml-under" aria-busy="true"><DoorsSkeleton /></div>}
        {said}</>
    );
  }
  return (
    <>
      {problem}
      <div class="eml-intro"><h1 class="eml-title">{!queue ? 'Waiting' : n ? `${plural(n, 'home')} ${n === 1 ? 'waits' : 'wait'} for you` : 'Nothing waits for you'}</h1>{n > 0 && <p class="eml-lead">Oldest first. We looked for phone and flat numbers in the text before you opened this.</p>}</div>
      {queue ? <Waiting queue={queue} /> : !err && <DoorsSkeleton />}
      <Overdue check={check} asked={!!me.messages?.email} />
      <div class="eml-section eml-split form"><section>
        <div class="eml-head"><h2 class="eml-heading">All homes</h2><div class="eml-find"><TextField label="Find a home or a person" type="search" value={q} onValue={setQ} /></div></div>
        {homes?.results.length ? <Table acts caption="All homes" columns={['Home', 'State', '']} rows={homes.results.map((h) => ({ key: h.id, cells: [
          <Home slug={h.slug} title={h.title} live={h.status === 'published'}>{h.ownerName ? `${h.ownerName}, ${h.ownerEmail}` : h.ownerEmail}</Home>, stateOf(h),
          h.status === 'published' && <Button size="sm" disabled={busy} onClick={() => setDown(h)}>Take down</Button>] }))} /> : <p class="eml-soft" role="status">{!homes ? 'Loading' : words.current ? 'No home fits these words.' : 'No home has been added yet.'}</p>}
        {homes && next('listings', homes)}</section>
        <Today usage={usage} check={check} /></div>
      <section class="eml-section"><h2 class="eml-heading eml-gap">People</h2>
        {people?.results.length ? <Table acts caption="People with an account" columns={['Person', 'Role', '']} rows={people.results.map((u) => ({ key: u.id, cells: [
          <>{u.name || u.email}<span class="eml-hint">{[u.name && u.email, u.homes ? `${plural(u.homes, 'home')}, ${u.live} live` : 'No homes'].filter(Boolean).join(', ')}</span></>, u.blocked ? 'Blocked' : u.role === 'broker' ? 'Partner broker' : cap(u.role), <div class="eml-row end">{personActions(u, me, on, setAsk, setOffer, send)}</div>] }))} /> : <p class="eml-soft" role="status">{people ? 'Nobody fits these words.' : 'Loading'}</p>}
        {people && next('users', people)}</section>
      <MessageStatus />
      <History version={version} />
      {down && <NoteDialog title="Take it down?" text={`${down.title} leaves the site: its page and photos within a minute, search within ten. The owner reads your reason under My homes, fixes it and sends it again.${me.messages?.email ? '' : ' We do not write to them.'}`} label="Why?" empty="Write a line first. The owner needs to know what to fix." action="Take down"
        onClose={() => setDown(null)} onSend={(reason) => (setDown(null), void send(`/api/admin/listings/${down.id}/take-down`, { reason }, `${down.title} is off the site.`))} />}
      {offer && <OfferDialog person={offer} onClose={() => setOffer(null)} onSaved={() => { toast.say(`Saved. Owners see it when they pick ${offer.name || offer.email}.`); setOffer(null); setVersion((n) => n + 1); void find('users').catch(fail); }} />}
      {ask && <Dialog title={ask.title} onClose={() => setAsk(null)} actions={<><Button onClick={() => setAsk(null)}>Cancel</Button><Button variant="primary" onClick={() => (setAsk(null), ask.run())}>{ask.action}</Button></>}><p>{ask.text}</p></Dialog>}
      {said}
    </>
  );
}

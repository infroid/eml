import { useEffect, useState } from 'preact/hooks';
import { tray } from '../../design/draw';
import { PORTALS, cap, inr, longDate, measures, plural, roomName, sqft } from '../../design/html';
import { api } from './api';
import { Button, Checkbox, Dialog, DoorsSkeleton, EmptyState, Facts, Gallery, Meter, More, Notice, Table, TextField, Toast } from './ui';

const NAMES: Record<string, string> = { workerRequests: 'Page requests', d1RowsRead: 'Database reads', d1RowsWritten: 'Database writes', kvReads: 'Photo reads', kvWrites: 'Photo saves' };
const list = (a?: unknown[]) => a?.filter(Boolean).join(', ');

export function Admin() {
  const [queue, setQueue] = useState<any[] | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [usage, setUsage] = useState<any>(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [at, setAt] = useState(0);
  const [back, setBack] = useState<{ id: string; title: string; note: string } | null>(null); // the send-back dialog, tied to the home it was opened for
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      setQueue(await api('GET', '/api/admin/queue'));
      setUsers(await api('GET', '/api/admin/users'));
      setUsage(await api('GET', '/api/admin/usage'));
    } catch (e: any) { setErr(e.message); }
  };
  useEffect(() => void load(), []);
  // Show the error, and reload so a stale queue (another admin acted, or the owner edited) is replaced by the current one.
  const act = async (fn: () => Promise<unknown>, done = '') => {
    if (busy) return;
    setErr(''); setBusy(true);
    try { await fn(); setToast(done); } catch (e: any) { setErr(e.message); window.scrollTo(0, 0); }
    await load(); setBusy(false);
  };
  const l = queue?.[Math.min(at, queue.length - 1)];
  const left = queue?.length ?? 0;
  // Approval names the exact version on screen; if the owner changed it since, the server refuses.
  const approve = () => act(() => api('POST', `/api/admin/listings/${l.id}/approve`, { revision: l.updatedAt }), `Approved. ${l.title} is live.`).then(() => window.scrollTo(0, 0));
  const close = () => (setBack(null), setTried(false));
  const reject = async () => {
    if (!back?.note.trim()) return setTried(true);
    const { id, note } = back;
    close();
    await act(() => api('POST', `/api/admin/listings/${id}/reject`, { note: note.trim() }), 'Sent back to the owner with your note.');
  };
  const toggle = (u: any) => act(() => api('POST', `/api/admin/users/${u.id}/can-list`, { value: !u.can_list }), `${u.email} ${u.can_list ? 'can no longer' : 'can now'} list homes.`);
  const u = l?.unit ?? {}, r = l?.rental ?? {};
  return (
    <>
      {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      {!l && <div class="eml-intro"><h1 class="eml-title">Review</h1></div>}
      {!queue && !err && <DoorsSkeleton />}
      {queue && !l && <EmptyState art={tray()} title="Nothing is waiting">A listing lands here as soon as its owner sends it.</EmptyState>}
      {l && (<div key={l.id}>
        <div class="eml-stack tight eml-intro"><h1 class="eml-title">{l.title}</h1><p class="eml-lead" role="status">{left === 1 ? 'The only one waiting.' : `${plural(left, 'home')} are waiting.${at ? '' : ' This one came first.'}`} Sent by {l.ownerEmail}.</p></div>
        <Gallery photos={l.photos.map((p: any, i: number) => ({ src: p.url, alt: p.alt || roomName(p.room) || `Photo ${i + 1}` }))} />
        <div class="eml-under" dangerouslySetInnerHTML={{ __html: measures(u, r) }} />
        <div class="eml-split form eml-section"><div class="eml-stack wide">
          <section class="eml-stack tight"><h2 class="eml-heading">What becomes public</h2>
            {l.summary && <p class="eml-copy">{l.summary}</p>}
            <Facts rows={[
              ['Where', list([l.location?.society, l.location?.locality, l.location?.city, l.location?.pincode])],
              ['Home', list([u.configuration, u.furnishing, u.bathrooms != null && plural(u.bathrooms, 'bathroom')])],
              u.carpetWithBalconiesSqft ? ['Carpet with balconies', sqft(u.carpetWithBalconiesSqft)] : ['Carpet area', sqft(u.carpetAreaSqft)],
              ['Rent', r.expectedRent != null && `${inr(r.expectedRent)} a month`], ['Deposit', r.securityDeposit != null && inr(r.securityDeposit)], ['Ready from', r.availableFrom && longDate(r.availableFrom)],
              ['Phone number', l.contact?.publishPhone ? `${l.contact.phone}, the owner chose to show it` : 'Not shown'],
              ['Also listed on', l.portalLinks?.length ? <>{l.portalLinks.map((p: any, i: number) => <span key={p.url}>{i > 0 && ', '}<a class="eml-link" href={p.url} target="_blank" rel="noopener">{PORTALS[p.platform] ?? 'Another site'}</a></span>)}</> : null],
              ['Videos', l.videos?.length ? <>{l.videos.map((v: any, i: number) => <span key={v.youtubeId}>{i > 0 && ', '}<a class="eml-link" href={`https://youtu.be/${v.youtubeId}`} target="_blank" rel="noopener">Video {i + 1}</a></span>)}</> : null],
            ]} />
            {l.description && <p class="eml-copy eml-words">{l.description}</p>}
            {(l.highlights?.length > 0 || l.amenities?.unit?.length > 0 || l.amenities?.society?.length > 0) && <More title="Highlights and amenities"><Facts rows={[['Highlights', list(l.highlights)], ['In the home', list(l.amenities?.unit)], ['In the society', list(l.amenities?.society)]]} /></More>}</section>
          <section class="eml-stack tight"><h2 class="eml-heading">What stays private</h2><Facts rows={[['Flat number', l.flatNumber ?? 'Not given'], ['Phone number', l.contact?.publishPhone ? null : (l.contact?.phone ?? 'Not given')], ['Owner’s email', l.ownerEmail], ['Notes', l.notes ?? 'None']]} /></section></div>
          <aside class="eml-stick eml-box eml-stack"><h2 class="eml-heading">Ready to go live?</h2><p>{l.contact?.publishPhone ? `The owner chose to show the phone number ${l.contact.phone}. Approving agrees to that.` : 'The phone number stays private.'}</p>
            <div class="eml-stack tight"><Button variant="primary" size="lg" wide icon="check" busy={busy} onClick={approve}>Approve and publish</Button><Button size="lg" wide disabled={busy} onClick={() => setBack({ id: l.id, title: l.title, note: '' })}>Send back with a note</Button><Button size="lg" wide href={`/l/${l.slug}/preview`} target="_blank">See the full page</Button>
              {left > 1 && <Button variant="plain" wide disabled={busy} onClick={() => (setAt((at + 1) % left), window.scrollTo(0, 0))}>Look at the next one</Button>}</div></aside></div></div>
      )}
      <section class="eml-section"><div class="eml-split form"><div><h2 class="eml-heading eml-gap">People</h2><Table caption="People who can sign in" columns={['Person', 'Role', 'May list homes']} rows={users.map((x) => ({ key: x.id, cells: [x.email, cap(x.role), <Checkbox label={x.can_list ? 'Yes' : 'No'} checked={!!x.can_list} disabled={busy} onValue={() => toggle(x)} />] }))} /></div>
        <div class="eml-stack"><h2 class="eml-heading">Free limits today</h2>
          {!usage?.configured && <p class="eml-soft">{usage?.note ?? 'Loading'}</p>}
          {usage?.lines?.map((x: any) => <Meter key={x.metric} label={NAMES[x.metric] ?? x.metric} used={x.used} limit={x.limit} status={x.status} />)}
          {usage?.errors?.length > 0 && <p class="eml-hint">Could not read: {usage.errors.join('; ')}</p>}
          {usage?.configured && usage.note && <p class="eml-hint">{usage.note}</p>}</div></div></section>
      {back && (
        <Dialog title="Send it back?" onClose={close} actions={<><Button onClick={close}>Keep reviewing</Button><Button variant="primary" onClick={reject}>Send back</Button></>}>
          <p class="eml-soft">{back.title} stays off the site. The owner sees your note and can send it again.</p>
          <TextField label="What should they fix?" multiline value={back.note} onValue={(note) => setBack({ ...back, note })} error={tried && !back.note.trim() ? 'Write a line first. The owner needs to know what to change.' : undefined} />
        </Dialog>
      )}
      {toast && <Toast onDone={() => setToast('')}>{toast}</Toast>}
    </>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { inr, plural } from '../../design/html';
import { FairRent } from './FairRent';
import { type Me, api } from './api';
import { Button, EmptyState, MoneyField, Notice, RowSkeleton, StatusBadge, TextField, Toast } from './ui';

const MISSING: Record<string, string> = {
  title: 'a headline', summary: 'one line about it', description: 'a description', 'location.city': 'the city', 'location.locality': 'the area', 'unit.configuration': 'the size', 'unit.bedrooms': 'the number of bedrooms',
  'unit.carpetAreaSqft': 'the carpet area', 'unit.furnishing': 'the furnishing', 'rental.expectedRent': 'the rent', 'rental.securityDeposit': 'the deposit', 'rental.availableFrom': 'a ready date', 'contact.name': 'your name', 'contact.phone': 'your phone number',
};
/** The server's list of gaps in everyday words: "the rent, the deposit and 2 more photos". */
export function missingWords(missing: string[]) {
  const words = [...new Set(missing.map((m) => {
    if (m.startsWith('contact method')) return 'a way for tenants to reach you';
    const p = /photos \(need (\d+), have (\d+)\)/.exec(m);
    return p ? plural(Number(p[1]) - Number(p[2]), 'more photo') : (MISSING[m] ?? m);
  }))];
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '');
}
export const place = (l: any) => [l.location?.society, l.location?.locality, l.location?.city].filter(Boolean).join(', ');

const line = (l: any) => ({
  draft: l.missing.length ? `Still needs ${missingWords(l.missing)}.` : 'Ready to send for review.',
  submitted: 'Sent for review. It goes live once approved.',
  published: `Tenants can see it. ${plural(l.photos.length, 'photo')}.`,
  rejected: 'Not public yet.',
  paused: 'Hidden from tenants until you re-open it.',
  rented: 'Off the site.',
} as Record<string, string>)[l.status];

type Say = { text: string; undo?: () => Promise<unknown> };

/** Rent, deposit and date of a live home: the three things that change at once, without a new review. */
function Terms({ l, onSaved, onError, onBack }: { l: any; onSaved: (undo: () => Promise<unknown>, text: string) => void; onError: (m: string) => void; onBack: () => void }) {
  const was = { rent: String(l.rental?.expectedRent ?? ''), deposit: String(l.rental?.securityDeposit ?? ''), from: l.rental?.availableFrom ?? '' };
  const [f, setF] = useState(was);
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(was), [l.id, was.rent, was.deposit, was.from]); // not on every reload: that would drop what is being typed
  const clean = JSON.stringify(f) === JSON.stringify(was);
  const months = Number(f.rent) ? Math.round((Number(f.deposit) / Number(f.rent)) * 10) / 10 : 0;
  const body = (now: typeof f, then: typeof f) => ({ rental: {
    ...(now.rent !== then.rent && now.rent ? { expectedRent: Number(now.rent) } : {}),
    ...(now.deposit !== then.deposit && now.deposit ? { securityDeposit: Number(now.deposit) } : {}),
    ...(now.from !== then.from && now.from ? { availableFrom: now.from } : {}),
  } });
  const save = async (e: Event) => {
    e.preventDefault();
    if (clean || busy) return;
    if (!f.rent || !f.deposit || !f.from) return onError('Fill in the rent, the deposit and the date first.');
    setBusy(true);
    try {
      const saved = await api('PATCH', `/api/listings/${l.id}`, body(f, was));
      onSaved(() => api('PATCH', `/api/listings/${l.id}?revision=${encodeURIComponent(saved.updatedAt)}`, body(was, f)), `Saved. The rent is ${inr(Number(f.rent))} a month.`);
    } catch (err: any) { onError(err.message); } finally { setBusy(false); }
  };
  return (
    <div class="eml-stick eml-side">
      <button type="button" class="eml-link eml-back eml-phone-only" onClick={onBack}>Back to my listings</button>
      <form class="eml-panel" onSubmit={save}>
        <div><h2 class="eml-heading">Rent and dates</h2><p class="eml-soft">{l.title}</p></div>
        <MoneyField label="Monthly rent" value={f.rent} onValue={(rent) => setF({ ...f, rent })} />
        <FairRent quiet city={l.location?.city} bedrooms={l.unit?.bedrooms} locality={l.location?.locality} furnishing={l.unit?.furnishing} rent={Number(f.rent)} />
        <MoneyField label="Deposit" value={f.deposit} onValue={(deposit) => setF({ ...f, deposit })} hint={!Number(f.deposit) ? 'Not set yet' : months === 1 ? 'One month of rent' : months ? `${months} months of rent` : undefined} />
        <TextField label="Ready from" type="date" value={f.from} onValue={(from) => setF({ ...f, from })} />
        <div class="eml-stack tight"><Button type="submit" size="lg" wide variant={clean ? undefined : 'primary'} disabled={clean} busy={busy}>Save changes</Button>
          <p class="eml-hint">{clean ? 'Change something to save it.' : 'Tenants see the new terms at once.'} <a class="eml-link" href={`#/edit/${l.id}`}>Edit everything else</a></p></div>
      </form>
    </div>
  );
}

export function Dashboard({ me }: { me: Me }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState<Say | null>(null);
  const [picked, setPicked] = useState('');
  const [open, setOpen] = useState(false); // phones show the list or the form, not both
  const [busy, setBusy] = useState('');
  const load = () => api<any[]>('GET', '/api/listings').then(setItems).catch((e) => setErr(e.message));
  useEffect(() => void load(), []);
  const run = async (id: string, fn: () => Promise<unknown>, text: string, undo?: () => Promise<unknown>) => {
    setErr(''); setBusy(id);
    try { await fn(); setToast({ text, undo }); } catch (e: any) { setErr(e.message); }
    await load(); setBusy('');
  };
  const move = (l: any, to: 'available' | 'paused' | 'rented', text: string) => {
    const post = (x: string, revision?: string) => api('POST', `/api/listings/${l.id}/availability`, { to: x, revision });
    let done = ''; // the version this change made: an undo only works while it is still the latest
    const back = l.status === 'published' ? 'available' : l.status;
    return run(l.id, () => post(to).then((r) => (done = r.updatedAt)), text, () => post(back, done));
  };
  const canList = me.canList || me.role === 'admin';
  const live = items?.filter((l) => l.status === 'published') ?? [];
  const current = live.find((l) => l.id === picked) ?? live[0];
  const add = <Button size="lg" icon="plus" href="#/new">Add a home</Button>;

  const actions = (l: any) => {
    const edit = (label: string) => <Button size="sm" href={`#/edit/${l.id}`}>{label}</Button>;
    const preview = <Button size="sm" href={`/l/${l.slug}/preview`}>Preview</Button>;
    const off = !!busy;
    if (l.status === 'draft') return <>{edit(l.missing.length ? 'Finish draft' : 'Check and send')}{preview}</>;
    if (l.status === 'submitted') return <>{preview}{edit('Edit')}</>;
    if (l.status === 'rejected') return <>{edit('Fix and send again')}{preview}</>;
    if (l.status === 'published') return (<>
      <Button size="sm" pressed={current?.id === l.id} onClick={() => (setPicked(l.id), setOpen(true), window.scrollTo(0, 0))}>Edit</Button>
      <Button size="sm" href={`/l/${l.slug}`}>View</Button>
      <Button size="sm" disabled={off} onClick={() => move(l, 'paused', 'Paused. Tenants cannot see it now.')}>Pause</Button>
      <Button size="sm" disabled={off} onClick={() => move(l, 'rented', 'Marked rented and taken off the site.')}>Mark rented</Button></>);
    return <>{l.publishedAt && <Button size="sm" disabled={off} onClick={() => move(l, 'available', 'Live again.')}>Re-open</Button>}{edit('Edit')}{preview}</>;
  };

  return (
    <div class={open && current ? 'eml-editing' : ''}>
      <div class="eml-head eml-intro eml-rows"><div class="eml-stack tight"><h1 class="eml-display">My listings</h1><p class="eml-lead" role="status">{!items ? 'Loading' : !items.length ? 'Nothing here yet' : `${plural(items.length, 'home')}, ${live.length ? `${live.length} live` : 'none live'}`}</p></div>{canList && !!items?.length && add}</div>
      <div class="eml-stack">
        {!canList && <Notice tone="attention" title="Listing is by invitation for now">You are signed in as {me.email}. Ask Aman to switch on your account.</Notice>}
        {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      </div>
      {!items && !err && <div class="eml-stack wide"><RowSkeleton /><RowSkeleton /></div>}
      {items?.length === 0 && canList && <EmptyState title="Add your first home" action={add}>Three photos and a few details. It takes about five minutes.</EmptyState>}
      {!!items?.length && (
        <div class={current ? 'eml-split s84' : ''}>
          <div class="eml-stack eml-rows eml-list-rows">
            {items.map((l) => (
              <article class="eml-owner" key={l.id}>
                <div class="eml-photo">{l.photos[0] && <img src={l.photos[0].url} alt="" />}</div>
                <div><div class="head"><h2 class="eml-subheading">{l.title}</h2><StatusBadge status={l.status} /></div>
                  <p>{l.rental?.expectedRent ? `${inr(l.rental.expectedRent)} a month` : 'Rent not set'}</p><p class="eml-soft">{line(l)}</p></div>
                <div class="do">{actions(l)}</div>
                {l.status === 'rejected' && l.reviewNote && <Notice tone="wrong" title="From the reviewer">{l.reviewNote}</Notice>}
                {l.confirmDue && (
                  <div class="eml-ask"><span>Is this home still available?</span><div class="eml-row">
                    <Button size="sm" disabled={!!busy} onClick={() => move(l, 'rented', 'Marked rented and taken off the site.')}>No, it is rented</Button>
                    <Button size="sm" variant="primary" disabled={!!busy} onClick={() => run(l.id, () => api('POST', `/api/listings/${l.id}/confirm`, {}), 'Thank you. We will ask again in 30 days.')}>Yes, still available</Button></div></div>
                )}
              </article>
            ))}
          </div>
          {current && <Terms l={current} onBack={() => setOpen(false)} onError={(m) => (setErr(m), window.scrollTo(0, 0))} onSaved={(undo, text) => (setErr(''), setOpen(false), setToast({ text, undo }), load())} />}
        </div>
      )}
      {toast && <Toast onDone={() => setToast(null)} onUndo={toast.undo && (() => { const undo = toast.undo!; setToast(null); run('undo', undo, 'Undone.'); })}>{toast.text}</Toast>}
    </div>
  );
}

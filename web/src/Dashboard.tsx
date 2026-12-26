import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { type DoorState, door } from '../../design/draw';
import { areaOf, coinKey, inr, monthlyOf, perSqft, plural, sqft } from '../../design/html';
import { FairRent } from './FairRent';
import { YourMove } from './Rentals';
import { api } from './api';
import { type RentalLine, joinWords } from './words';
import { Button, CoinPile, Dialog, Door, DoorsSkeleton, EmptyState, MoneyField, Notice, TextField, Toast, useToast } from './ui';

const MISSING: Record<string, string> = {
  title: 'a headline', summary: 'one line about it', description: 'a description', 'location.city': 'the city', 'location.locality': 'the area', 'unit.configuration': 'the size', 'unit.bedrooms': 'the number of bedrooms',
  'location.pincode': 'the pin code', 'unit.carpetAreaSqft': 'the carpet area', 'unit.furnishing': 'the furnishing', 'rental.expectedRent': 'the rent', 'rental.securityDeposit': 'the deposit', 'rental.availableFrom': 'a ready date', 'contact.name': 'your name', 'contact.phone': 'your phone number',
};
/** The server's list of gaps in everyday words: "the rent, the deposit and 2 more photos". */
export function missingWords(missing: string[]) {
  const words = [...new Set(missing.map((m) => {
    if (m.startsWith('contact method')) return 'a way for tenants to reach you';
    const p = /photos \(need (\d+), have (\d+)\)/.exec(m);
    return p ? plural(Number(p[1]) - Number(p[2]), 'more photo') : (MISSING[m] ?? m);
  }))];
  return joinWords(words);
}
export const place = (l: any) => [l.location?.society, l.location?.locality, l.location?.city].filter(Boolean).join(', ');

/** Where a listing stands: how its door looks, the words under it, and how to say it in a count. */
const STATE: Record<string, [DoorState, string, string]> = {
  published: ['open', 'Open to tenants', 'open'], submitted: ['ajar', 'With the reviewer', 'in review'], paused: ['shut', 'Paused', 'paused'],
  rented: ['locked', 'Rented', 'rented'], draft: ['planned', 'Draft', 'in draft'], rejected: ['off', 'Sent back to you', 'sent back'],
};
const count = (items: any[]) => Object.entries(STATE).map(([k, [, , words]]) => [items.filter((l) => l.status === k).length, words] as const).filter(([n]) => n).map(([n, words]) => `${n} ${words}`).join(', ');
const headline = (open: number) => (open === 0 ? 'No door is open' : open === 1 ? 'One door is open' : `${open} doors are open`);

/** A change waits beside the approved version. */
const change = (l: any) => l.edit && <>{l.edit === 'waiting' ? 'We are reading ' : 'We sent back '}<a class="eml-link" href={`/l/${l.slug}/preview`}>your change</a>. {l.status === 'published' ? 'Tenants see the earlier version until it is approved.' : ''}</>;
const line = (l: any) => ({
  draft: l.missing.length ? `Still needs ${missingWords(l.missing)}.` : 'Ready to send for review.',
  submitted: 'It opens once we have read it.',
  published: change(l) || `Tenants can see it. ${plural(l.photos.length, 'photo')}.`,
  rejected: l.publishedAt ? 'We took it off the site. Fix it and send it again.' : '',
  paused: <>Off the site until you open it again. {change(l)}</>,
  rented: <>It is off the site. {change(l)}</>,
} as Record<string, ComponentChildren>)[l.status];

/** Rent, deposit and date of a live home: the three things that change at once, without a new review. */
function Terms({ l, onSaved, onError }: { l: any; onSaved: (text: string, undo?: () => Promise<unknown>) => Promise<unknown>; onError: (m: string) => void }) {
  const was = { rent: String(l.rental?.expectedRent ?? ''), deposit: String(l.rental?.securityDeposit ?? ''), from: l.rental?.availableFrom ?? '' };
  const [f, setF] = useState(was);
  const [busy, setBusy] = useState(false);
  const seen = useRef({ id: l.id, ...was });
  // New saved values fill only the fields nobody has touched since: what is being typed stays.
  useEffect(() => {
    const old = seen.current;
    seen.current = { id: l.id, ...was };
    setF((now) => (old.id !== l.id ? was : { rent: now.rent === old.rent ? was.rent : now.rent, deposit: now.deposit === old.deposit ? was.deposit : now.deposit, from: now.from === old.from ? was.from : now.from }));
  }, [l.id, was.rent, was.deposit, was.from]);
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
      const patch = (now: typeof f, then: typeof f, revision: string) => api('PATCH', `/api/listings/${l.id}?revision=${encodeURIComponent(revision)}`, body(now, then));
      const saved = await patch(f, was, l.updatedAt);
      seen.current = { id: l.id, ...f }; // what was sent, so a field put back to its old value during the save stays too
      const filled = (['rent', 'deposit', 'from'] as const).every((k) => was[k] || f[k] === was[k]); // a field that was empty cannot be emptied again
      await onSaved(`Saved. The rent is ${inr(Number(f.rent))} a month.`, filled ? () => patch(was, f, saved.updatedAt) : undefined);
    } catch (err: any) { onError(err.message); } finally { setBusy(false); }
  };
  const rent = Number(f.rent), rate = perSqft(monthlyOf({ ...l.rental, expectedRent: rent }), l.unit?.carpetWithBalconiesSqft ?? l.unit?.carpetAreaSqft);
  return (
    <section class="eml-section" id="terms" aria-labelledby="terms-title">
      <h2 class="eml-heading" id="terms-title" tabIndex={-1}>Rent and dates</h2><p class="eml-soft eml-gap">{l.title}</p>
      <div class="eml-terms eml-box">
        <form onSubmit={save}>
          <MoneyField label="Monthly rent" value={f.rent} onValue={(rent) => setF({ ...f, rent })} />
          <div class="eml-form pair"><MoneyField label="Deposit" value={f.deposit} onValue={(deposit) => setF({ ...f, deposit })} hint={!Number(f.deposit) ? 'Not set yet' : months === 1 ? 'One month of rent' : months ? `${months} months of rent` : undefined} />
            <TextField label="Ready from" type="date" value={f.from} onValue={(from) => setF({ ...f, from })} /></div>
          <div class="eml-stack tight"><div class="eml-row wide"><Button type="submit" size="lg" variant={clean ? undefined : 'primary'} disabled={clean} busy={busy}>Save changes</Button><a class="eml-link" href={`#/edit/${l.id}`}>Edit everything else</a></div>
            <p class="eml-hint">{clean ? 'Change something to save it.' : 'Tenants see the new terms at once.'}</p></div>
        </form>
        <div class="eml-now"><p class="big">{rent ? inr(rent) : 'No rent yet'}</p><p class="eml-soft">{rate ? `a month, ${inr(rate)} a sq ft` : 'a month'}. {coinKey(rent)}</p><CoinPile rupees={rent} />
          <FairRent quiet city={l.location?.city} bedrooms={l.unit?.bedrooms} locality={l.location?.locality} furnishing={l.unit?.furnishing} rent={rent} /></div>
      </div>
    </section>
  );
}

/** `deals` are this person's agreements, `on` says whether that part of the app is switched on. */
export function Dashboard({ deals, on }: { deals: RentalLine[]; on: boolean }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const toast = useToast();
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState('');
  const [drop, setDrop] = useState<any>(null);
  const load = () => api<any[]>('GET', '/api/listings').then(setItems).catch((e) => setErr(e.message));
  useEffect(() => void load(), []);
  const run = async (id: string, fn: () => Promise<unknown>, text: string, undo?: () => Promise<unknown>) => {
    setErr(''); setBusy(id);
    try { await fn(); toast.say(text, undo); } catch (e: any) { setErr(e.message); }
    await load(); setBusy('');
  };
  const move = (l: any, to: 'available' | 'paused' | 'rented', text: string) => {
    const post = (x: string, revision: string) => api('POST', `/api/listings/${l.id}/availability`, { to: x, revision });
    let done = ''; // the version this change made. It is made on the version shown here, and undone only while it is the latest.
    const back = l.status === 'published' ? 'available' : l.status;
    return run(l.id, () => post(to, l.updatedAt).then((r) => (done = r.updatedAt)), text, () => post(back, done));
  };
  const live = items?.filter((l) => l.status === 'published') ?? [];
  const current = live.find((l) => l.id === picked) ?? live[0];
  const add = <Button size="lg" icon="plus" variant="primary" href="#/new">Add a home</Button>;
  const terms = (l: any) => {
    setPicked(l.id);
    requestAnimationFrame(() => { document.getElementById('terms-title')?.focus({ preventScroll: true }); document.getElementById('terms')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  };
  const rented = (l: any) => move(l, 'rented', 'Marked rented and taken off the site.');

  const actions = (l: any) => {
    const edit = (label: string) => <Button size="sm" href={`#/edit/${l.id}`}>{label}</Button>;
    const preview = <Button size="sm" href={`/l/${l.slug}/preview`}>Preview</Button>;
    const off = !!busy;
    const waits = l.edit && <>{edit(l.edit === 'waiting' ? 'Edit the change' : 'Fix and resend')}<Button size="sm" disabled={off} onClick={() => setDrop(l)}>Drop the change</Button></>;
    if (l.status === 'draft') return <>{edit(l.missing.length ? 'Finish draft' : 'Check and send')}{preview}</>;
    if (l.status === 'submitted') return <>{preview}{edit('Edit')}</>;
    if (l.status === 'rejected') return <>{edit('Fix and resend')}{preview}</>;
    if (l.status === 'published') return (<>
      <Button size="sm" onClick={() => terms(l)}>Rent and dates</Button>
      <Button size="sm" href={`/l/${l.slug}`}>View</Button>
      <Button size="sm" disabled={off} onClick={() => move(l, 'paused', 'Paused. Tenants cannot see it now.')}>Pause</Button>
      <Button size="sm" disabled={off} onClick={() => rented(l)}>Mark rented</Button>{waits}</>);
    return <>{l.publishedAt && <Button size="sm" disabled={off} onClick={() => move(l, 'available', 'Live again.')}>Open again</Button>}{waits || <>{edit('Edit')}{preview}</>}</>;
  };

  const agreementLine = (l: any) => {
    const mine = deals.filter((r) => r.part === 'owner' && r.listingId === l.id && r.status !== 'closed');
    const asks = mine.filter((r) => r.status === 'open' || r.status === 'sent').length, one = mine.find((r) => r.status !== 'open' && r.status !== 'sent');
    if (one) return <p><a class="eml-link" href={`#/rental/${one.id}`}>{one.status === 'registered' ? 'Its rent agreement' : 'The agreement you are making'}</a></p>;
    if (asks) return <p><a class="eml-link" href="#/rentals">{plural(asks, 'request')}</a></p>;
    return l.status === 'rented' && <p><a class="eml-link" href={`#/rentals/add/${l.id}`}>Add its rent agreement</a></p>;
  };

  const cell = (l: any) => {
    const [state, words] = STATE[l.status] ?? STATE.draft;
    const monthly = monthlyOf(l.rental ?? {});
    return (
      <article class={`eml-door${live.length > 1 && current?.id === l.id ? ' now' : ''}`} key={l.id}>
        <Door state={state} />
        <div class="words"><p class="st">{words}</p><h2 class="eml-subheading">{l.title}</h2>
        <p>{[sqft(areaOf(l.unit ?? {})), monthly ? `${inr(monthly)} a month` : 'Rent not set'].filter(Boolean).join(', ')}</p>
        {line(l) && <p class="eml-soft">{line(l)}</p>}
        {on && agreementLine(l)}
        {on && l.category === 'residential' && <p><a class="eml-link" href={`#/move-in/${l.id}`}>Steps for moving in and out</a></p>}
        {(l.status === 'rejected' || l.edit === 'sent_back') && l.reviewNote && <Notice tone="wrong" title="From the reviewer">{l.reviewNote}</Notice>}
        <div class="do">{actions(l)}</div></div>
      </article>
    );
  };
  const due = items?.filter((l) => l.confirmDue) ?? [];

  return (
    <>
      <div class="eml-head eml-intro"><div class="eml-stack tight"><h1 class="eml-title">{items?.length ? headline(live.length) : 'Your homes'}</h1><p class="eml-lead" role="status">{!items ? (err ? '' : 'Loading') : !items.length ? 'Nothing here yet.' : `${plural(items.length, 'home')}: ${items.length === 1 ? count(items).slice(2) : count(items)}.`}</p></div>{!!items?.length && add}</div>
      <div class="eml-stack">
        {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
        <YourMove items={deals} />
        {due.map((l) => (
          <section class="eml-still" key={l.id}><div><h2 class="eml-subheading">Is {l.title} still free?</h2><p>You last told us 30 days ago or more. Tenants count on this.</p></div><div class="eml-row">
            <Button disabled={!!busy} onClick={() => rented(l)}>No, it is rented</Button>
            <Button variant="primary" disabled={!!busy} onClick={() => run(l.id, () => api('POST', `/api/listings/${l.id}/confirm`, {}), 'Thank you. We will ask again in 30 days.')}>Yes, still free</Button></div></section>
        ))}
        {!items && !err && <DoorsSkeleton />}
        {items?.length === 0 && <EmptyState art={door('planned')} title="Add your first home" action={add}>Three photos and a few details. We read it, and then its door opens to tenants.</EmptyState>}
        {!!items?.length && <div class={`eml-cells eml-doors${items.length === 1 ? ' one' : items.length > 4 ? ' many' : ''}`} style={`--cols:${Math.min(4, items.length)}`}>{items.map(cell)}</div>}
      </div>
      {current && <Terms l={current} onError={(m) => (setErr(m), window.scrollTo(0, 0), void load())} onSaved={(text, undo) => (setErr(''), toast.say(text, undo), load())} />}
      {drop && <Dialog title="Drop the change?" onClose={() => setDrop(null)} actions={<><Button onClick={() => setDrop(null)}>Keep it</Button><Button variant="primary" onClick={() => (setDrop(null), void run(drop.id, () => api('DELETE', `/api/listings/${drop.id}/edit`), 'Dropped. The approved version stays.'))}>Drop the change</Button></>}>
        <p>What you changed on {drop.title} is deleted, new photos included. The approved version stays as it is.</p></Dialog>}
      {toast.said && <Toast said={toast.said} onDone={toast.clear} onUndo={toast.said.undo && (() => { const undo = toast.said!.undo!; toast.clear(); run('undo', undo, 'Undone.'); })} />}
    </>
  );
}

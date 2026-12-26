import { useEffect, useState } from 'preact/hooks';
import { agreement, door, tray } from '../../design/draw';
import { api } from './api';
import { Button, DoorsSkeleton, EmptyState, Figure, MoneyField, Notice, NumberField, SelectField, TextField } from './ui';
import { type RentalLine, gapWords, lineOf, stageOf, wrongFields } from './words';

const Rows = ({ items }: { items: RentalLine[] }) => (
  <ul class="eml-cells eml-queue">{items.map((r) => (
    <li key={r.id}><Figure svg={agreement(3, r.status === 'closed' ? 0 : stageOf(r.status))} /><div><h3 class="eml-subheading">{r.title}</h3><p class="eml-soft">{lineOf(r)}</p></div><Button href={`#/rental/${r.id}`}>Open<span class="eml-sr"> {r.title}, {lineOf(r)}</span></Button></li>
  ))}</ul>
);

/** Shown above "My homes" when something waits for this person. */
export function YourMove({ items }: { items: RentalLine[] }) {
  const mine = items.filter((r) => r.yourMove);
  if (!mine.length) return null;
  return <section class="eml-stack tight"><div class="eml-head"><h2 class="eml-heading">Waiting for you</h2>{mine.length > 3 && <a class="eml-link" href="#/rentals">See all {mine.length}</a>}</div><Rows items={mine.slice(0, 3)} /></section>;
}

export function Rentals({ items, on, err, owns }: { items: RentalLine[] | null; on: boolean; err: string; owns: boolean }) {
  if (items && !on) return <div class="eml-under"><EmptyState level="h1" art={door('planned')} title="Agreements are not switched on yet" action={<Button href="#/">Go to my homes</Button>}>You will find requests, drafts and registered agreements here.</EmptyState></div>;
  const mine = items?.filter((r) => r.yourMove) ?? [], rest = items?.filter((r) => !r.yourMove) ?? [];
  return (
    <>
      <div class="eml-head eml-intro"><div class="eml-stack tight"><h1 class="eml-title">Agreements</h1><p class="eml-lead" role="status">{!items ? (err ? '' : 'Loading') : !items.length ? 'Nothing here yet.' : mine.length ? (mine.length === 1 ? 'One waits for you.' : `${mine.length} wait for you.`) : 'Nothing waits for you.'}</p></div>
        {owns && !!items?.length && <Button href="#/rentals/add" icon="plus">Add one you already have</Button>}</div>
      <div class="eml-stack wide">
        {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
        {!items && !err && <DoorsSkeleton />}
        {items?.length === 0 && <EmptyState art={tray()} title={owns ? 'Requests land here' : 'Find a home first'} action={owns ? <Button href="#/rentals/add" icon="plus">Add one you already have</Button> : <Button href="/browse">See the homes</Button>}>{owns ? 'When somebody wants to visit or rent one of your homes, you see it here. An agreement you made before can be kept here too, for you and your tenants.' : 'Open a home you like and choose “Visit or rent this home”. Your request, the draft and the registered agreement then stay here.'}</EmptyState>}
        {mine.length > 0 && <section><h2 class="eml-heading eml-gap">Waiting for you</h2><Rows items={mine} /></section>}
        {rest.length > 0 && <section>{mine.length > 0 && <h2 class="eml-heading eml-gap">Everything else</h2>}<Rows items={rest} /></section>}
      </div></>
  );
}

/** Where "Visit or rent this home" leads: opens the request, or the one that is there already. */
export function StartRental({ slug }: { slug: string }) {
  const [err, setErr] = useState('');
  useEffect(() => void api('POST', '/api/rentals', { home: slug }).then((r) => location.replace(`#/rental/${r.id}`)).catch((e) => setErr(e.message)), [slug]);
  return <div class="eml-under" aria-busy={!err}>{err ? <EmptyState level="h1" art={door('shut')} title="This home does not take a request now" action={<Button href="/browse">See other homes</Button>}>{err}</EmptyState> : <><h1 class="eml-sr">Ask for this home</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></>}</div>;
}

/** An agreement that was registered before: its facts, and who may open its papers. */
export function AddExisting({ home }: { home?: string }) {
  const [homes, setHomes] = useState<any[] | null>(null);
  const [f, setF] = useState<Record<string, string>>({ home: home ?? '', start: '', months: '11', rent: '', deposit: '', number: '', on: '', emails: '' });
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fail = (m: string) => { setErr(m); window.scrollTo(0, 0); };
  const pick = (id: string, list = homes) => { const l = list?.find((x) => x.id === id); return { home: id, rent: String(l?.rental?.expectedRent ?? ''), deposit: String(l?.rental?.securityDeposit ?? '') }; };
  useEffect(() => void api<any[]>('GET', '/api/listings').then((list) => { setHomes(list); const id = home ?? list[0]?.id; if (id) setF((was) => ({ ...was, ...pick(id, list) })); }).catch((e) => fail(e.message)), []);
  const text = (k: string) => ({ value: f[k], onValue: (v: string) => setF({ ...f, [k]: v }), error: wrong[k] });
  const save = async (e: Event) => {
    e.preventDefault();
    const emails = f.emails.split(/[\s,;]+/).filter(Boolean);
    const odd = emails.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    const empty = { ...(!f.start && { start: 'Pick the first day.' }), ...(!Number(f.months) && { months: 'Between 1 and 60.' }), ...(!Number(f.rent) && { rent: 'An amount above zero.' }), ...(f.deposit === '' && { deposit: 'An amount, or 0.' }), ...(!!f.number !== !!f.on && { [f.number ? 'on' : 'number']: 'Fill in both, or neither.' }), ...((!emails.length || odd) && { emails: odd ? `${odd} does not look like an email address.` : 'Add at least one tenant.' }) } as Record<string, string>;
    setWrong(empty); setErr('');
    if (Object.keys(empty).length) return;
    setBusy(true);
    try {
      const { id } = await api('POST', '/api/rentals/existing', { home: f.home, start: f.start, months: Number(f.months), rent: Number(f.rent), deposit: Number(f.deposit), emails, ...(f.number ? { registration: { number: f.number, on: f.on } } : {}) });
      location.replace(`#/rental/${id}`);
    } catch (x: any) { const w = wrongFields(x); setWrong(w); fail(Object.keys(w).length ? `Check the ${gapWords(Object.keys(w))}.` : x.message); setBusy(false); }
  };
  if (homes && !homes.length) return <div class="eml-under"><EmptyState level="h1" art={door('planned')} title="Add the home first" action={<Button variant="primary" href="#/new">Add a home</Button>}>An agreement belongs to one of your homes. A draft is enough, it does not have to be on the site.</EmptyState></div>;
  return (
    <form class="eml-add" onSubmit={save} noValidate>
      <div class="eml-stack tight eml-intro"><a class="eml-link eml-back" href="#/rentals">All agreements</a><h1 class="eml-title">Add an agreement</h1><p class="eml-lead">One you made before, or somewhere else. You add its papers on the next page, and you and your tenants can open them here.</p></div>
      {err && <Notice tone="wrong" title="Not saved yet">{err}</Notice>}
      <div class="eml-parts">
        <section><h2 class="eml-heading">What was agreed</h2><div class="eml-form">
          {homes && homes.length > 1 && <div class="full"><SelectField label="Home" options={homes.map((l) => [l.id, l.title])} value={f.home} onValue={(id) => setF({ ...f, ...pick(id) })} /></div>}
          {homes?.length === 1 && <p class="full"><b>{homes[0].title}</b></p>}
          <TextField label="First day" type="date" {...text('start')} /><NumberField label="Months" {...text('months')} /><MoneyField label="Monthly rent" {...text('rent')} /><MoneyField label="Deposit" {...text('deposit')} />
          <TextField label="Registration number" note="Optional" {...text('number')} /><TextField label="Registered on" note="Optional" type="date" {...text('on')} /></div></section>
        <section><div><h2 class="eml-heading">Who the tenants are</h2><p class="eml-soft">They sign in with Google at these addresses and say that it is theirs. Then they can open the papers. We do not write to them, so tell them yourself.</p></div>
          <TextField label="Email addresses" multiline hint="One on each line, up to six." {...text('emails')} /></section></div>
      <div class="eml-dock"><div /><div class="eml-row"><Button type="submit" variant="primary" size="lg" busy={busy} disabled={!homes}>Save and add the papers</Button></div></div>
    </form>
  );
}

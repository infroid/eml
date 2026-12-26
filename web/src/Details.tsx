import { useEffect, useState } from 'preact/hooks';
import { door } from '../../design/draw';
import { api } from './api';
import { Button, Checkbox, Choice, Dialog, DoorsSkeleton, EmptyState, Notice, NumberField, TextField, Toast, useToast } from './ui';
import { gapWords, wrongFields } from './words';

type F = Record<string, any>;
export const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
export const GENDERS: [string, string][] = [['female', 'Female'], ['male', 'Male'], ['other', 'Other']];

/** Leaves out what is empty and turns the number fields into numbers: the server takes no empty text. */
export function filled(o: F, numbers: string[] = []): F | undefined {
  const out = Object.entries(o).flatMap(([k, v]) => {
    const x = v && typeof v === 'object' && !Array.isArray(v) ? filled(v, numbers) : typeof v === 'string' ? v.trim() : v;
    return x === undefined || x === '' || x === null ? [] : [[k, numbers.includes(k) ? Number(x) : x]];
  });
  return out.length ? Object.fromEntries(out) : undefined;
}

/** `police`: whether the police station has to be named. Left out, it is not asked for. */
export function AddressFields({ at, value, onValue, wrong, police }: { at: string; value: F; onValue: (v: F) => void; wrong: Record<string, string>; police?: boolean }) {
  const f = (k: string) => ({ value: value[k] ?? '', onValue: (v: string) => onValue({ ...value, [k]: v }), error: wrong[`${at}.${k}`] });
  return (
    <div class="eml-form"><div class="full"><TextField label="House, street and area" autocomplete={at === 'home' ? 'street-address' : 'off'} {...f('line')} /></div>
      <TextField label="City or village" {...f('city')} /><TextField label="Taluka" note="Optional" {...f('taluka')} /><TextField label="District" {...f('district')} /><TextField label="State" list={STATES} {...f('state')} />
      <TextField label="Pin code" inputMode="numeric" maxLength={6} {...f('pincode')} />{police !== undefined && <TextField label="Police station" note={police ? undefined : 'Only for tenants'} hint="The one nearest to this address" {...f('policeStation')} />}</div>
  );
}

const TOLD: Record<string, string> = {
  owner: 'The tenants read your name, age, address, mobile number and email in the draft, with most of your PAN hidden.',
  tenant: 'The owner sees your name, age, work and mobile number once you send a request. Your address and email are in the draft, with most of your PAN hidden.',
};

/** What an agreement needs to know about you. `as` is what you are in the agreement you came from, `back` leads to it. `name` is the one on the account. */
export function MyDetails({ as, back, name }: { as?: 'owner' | 'tenant'; back?: string; name?: string }) {
  const [f, setF] = useState<F | null>(null);
  const [had, setHad] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);
  const [yes, setYes] = useState(false);
  const [err, setErr] = useState<{ title: string; text: string } | null>(null);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const toast = useToast();
  const fill = (d: F | null) => { setF({ ...d, name: d?.name ?? name ?? '', age: d?.age ?? '', home: d?.home ?? {}, now: d?.now ?? {}, kin: d?.kin ?? {} }); setHad(!!d); setYes(!!d); setElsewhere(!!d?.now); };
  useEffect(() => void api('GET', '/api/me/details').then((r) => fill(r.details)).catch((e) => setErr({ title: 'We could not open your details', text: e.message })), []);
  if (!f) return <div class="eml-under" aria-busy={!err}>{err ? <EmptyState level="h1" art={door('shut')} title={err.title} action={<Button href="#/">Go to my homes</Button>}>{err.text}</EmptyState> : <><h1 class="eml-sr">Your details</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></>}</div>;

  const text = (k: string) => ({ value: f[k] ?? '', onValue: (v: string) => setF({ ...f, [k]: v }), error: wrong[k] });
  const kin = (k: string) => ({ value: f.kin[k] ?? '', onValue: (v: string) => setF({ ...f, kin: { ...f.kin, [k]: v } }), error: wrong[`kin.${k}`] });
  const fail = (title: string, text: string) => { setErr({ title, text }); window.scrollTo(0, 0); };
  const save = async (e: Event) => {
    e.preventDefault();
    if (!yes) return fail('One tick is missing', 'We keep your details only if you agree. The box is at the end of this page.');
    setBusy(true); setErr(null); setWrong({});
    try {
      const { now, noPan, pan, ...rest } = f;
      const r = await api('PUT', '/api/me/details', { ...filled({ ...rest, ...(noPan ? {} : { pan }), ...(elsewhere ? { now } : {}) }, ['age']), ...(noPan ? { noPan: true } : {}), consent: true });
      fill(r.details);
      const gaps: string[] = as ? r.gaps[as] : [];
      if (gaps.length) fail('Saved, but not complete', `The agreement still needs your ${gapWords(gaps)}.`);
      else if (back) location.hash = back;
      else { toast.say('Saved.'); window.scrollTo(0, 0); }
    } catch (x: any) {
      const w = wrongFields(x);
      setWrong(w);
      fail('Not saved yet', Object.keys(w).length ? `Check your ${gapWords(Object.keys(w))}.` : x.message);
    } finally { setBusy(false); }
  };
  const remove = async () => {
    setAsking(false); setBusy(true); setErr(null);
    try { await api('DELETE', '/api/me/details'); fill(null); toast.say('Your details are deleted.'); } catch (x: any) { fail('Not deleted', x.message); } finally { setBusy(false); }
  };
  const group = (title: string, note: string, body: preact.ComponentChildren) => <section><div><h2 class="eml-heading">{title}</h2>{note && <p class="eml-soft">{note}</p>}</div>{body}</section>;
  return (
    <form class="eml-add" onSubmit={save} noValidate>
      <div class="eml-stack tight eml-intro">{back && <a class="eml-link eml-back" href={back}>Back to the agreement</a>}<h1 class="eml-title">Your details</h1>
        <p class="eml-lead">You type them once. Every agreement you make here starts from them.</p></div>
      <div class="eml-stack">
        {err && <Notice tone="wrong" title={err.title}>{err.text}</Notice>}
        <Notice title="Never type your Aadhaar number here">Nobody needs it on this site. When you sign, you type it yourself on the state’s own website.</Notice></div>
      <div class="eml-split form"><div class="eml-parts">
        {group('You', 'As they stand on your PAN card and your Aadhaar.', <>
          <div class="eml-form"><TextField label="Full name" autocomplete="name" {...text('name')} /><NumberField label="Age" maxLength={3} {...text('age')} /></div>
          <Choice label="Gender" options={GENDERS} value={f.gender ?? ''} onValue={(gender) => setF({ ...f, gender })} />
          <div class="eml-form"><TextField label="Mobile number linked to your Aadhaar" type="tel" inputMode="tel" autocomplete="tel-national" placeholder="9800000000" hint="The code for signing comes to this number." {...text('phone')} />
            {!f.noPan && <TextField label="PAN" autocomplete="off" maxLength={10} placeholder="ABCDE1234F" {...text('pan')} />}</div>
          <Checkbox label="I have no PAN" checked={!!f.noPan} onValue={(noPan) => setF({ ...f, noPan })} />
          <TextField label="Email for notices" note="Optional" type="email" autocomplete="email" hint="It stands in the agreement, so the other side can write to you there." {...text('email')} /></>)}
        {group('Your permanent address', '', <><AddressFields at="home" police={as !== 'owner'} value={f.home} wrong={wrong} onValue={(home) => setF({ ...f, home })} />
          {as !== 'owner' && <Checkbox label="I live somewhere else now" hint="The police form asks where you lived before you move in." checked={elsewhere} onValue={setElsewhere} />}
          {as !== 'owner' && elsewhere && <div class="eml-stack"><h3 class="eml-subheading">Where you live now</h3><AddressFields at="now" police value={f.now} wrong={wrong} onValue={(now) => setF({ ...f, now })} /></div>}</>)}
        {as !== 'owner' && group('For the police form', 'Only tenants need this part. Tell your family member that you name them.', <>
          <TextField label="Your work" hint="What you do, and where" {...text('work')} />
          <div class="eml-form"><TextField label="A family member" hint="Full name" {...kin('name')} /><TextField label="Relation" hint="Mother, husband, brother" {...kin('relation')} /><NumberField label="Their age" maxLength={3} {...kin('age')} /></div></>)}
        <section><Checkbox label="Keep these details to make my agreements" hint="Encrypted, and only until you delete them." checked={yes} onValue={setYes} /></section></div>
        <aside class="eml-stick eml-box eml-stack tight"><h2 class="eml-subheading">Who sees this</h2>
          {(as ? [as] : ['tenant', 'owner']).map((k) => <p key={k}>{!as && <b>{k === 'tenant' ? 'When you rent. ' : 'When you let. '}</b>}{TOLD[k]}</p>)}
          <p>Only the person who registers the agreement sees all of it, while they do that. {as !== 'owner' && 'Whoever does the police verification sees it without the PAN, and only if you said yes to that person. '}The admin pages and AI assistants cannot open it.</p>
          <p><a class="eml-link" href="/privacy/" target="_blank" rel="noopener">How we handle it</a></p>
          {had && <div><Button size="sm" icon="trash" disabled={busy} onClick={() => setAsking(true)}>Delete my details</Button></div>}</aside></div>
      <div class="eml-dock"><div /><div class="eml-row"><Button type="submit" variant="primary" size="lg" busy={busy}>{back ? 'Save and go back' : 'Save my details'}</Button></div></div>
      {asking && <Dialog title="Delete your details?" onClose={() => setAsking(false)} actions={<><Button onClick={() => setAsking(false)}>Keep them</Button><Button variant="primary" onClick={() => void remove()}>Delete</Button></>}>
        <p>They are gone at once. An agreement you are making now stops until you fill them in again. What is with somebody who is registering an agreement stays with them until that is done.</p></Dialog>}
      {toast.said && <Toast said={toast.said} onDone={toast.clear} />}
    </form>
  );
}

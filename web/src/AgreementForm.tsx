import { useEffect, useState } from 'preact/hooks';
import { MAHARASHTRA, costs as costsOf, endOf } from '../../worker/src/services/draft';
import { filled } from './Details';
import { Costs } from './Draft';
import { api } from './api';
import { Button, Choice, MoneyField, Notice, NumberField, SelectField, TextField } from './ui';
import { day, gapWords, joinWords, wrongFields } from './words';

type F = Record<string, any>;
const NUMBERS = ['floor', 'areaSqft', 'months', 'rent', 'dueDay', 'deposit', 'lockIn', 'notice', 'renewalPercent'];
const CASH_LIMIT = 20_000;
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

const toForm = (t: F, partner: string | null): F => ({
  ...Object.fromEntries(['start', 'depositBy', 'depositRef', 'depositOn', 'maintenanceBy', 'costsBy', 'place', ...NUMBERS.slice(2)].map((k) => [k, t[k] ?? ''])),
  premises: { ...t.premises, floor: t.premises?.floor ?? '', municipal: t.premises?.municipal === undefined ? '' : t.premises.municipal ? 'yes' : 'no' },
  items: (t.items ?? []).join('\n'), extra: (t.extra ?? []).join('\n'), partner: partner ?? '',
});
/** The terms as the server takes them. */
function toTerms(f: F) {
  const { items, extra, partner: _, premises: { municipal, ...premises }, ...rest } = f;
  if (!Number(rest.deposit)) for (const k of ['depositBy', 'depositRef', 'depositOn']) delete rest[k];
  const t = filled({ ...rest, premises }, NUMBERS) ?? {};
  return { ...t, premises: { ...t.premises, ...(municipal ? { municipal: municipal === 'yes' } : {}) }, items: lines(items), extra: lines(extra) };
}

interface Props { r: any; onStep: (step: string, body?: unknown) => Promise<any>; onChanged: (r: any) => void; onDirty: (dirty: boolean) => void }
/** The owner writes the terms. What we know already is filled in, and nothing goes to the tenants before "Send". */
export function AgreementForm({ r, onStep, onChanged, onDirty }: Props) {
  const [f, setF] = useState<F>(() => toForm(r.terms ?? {}, r.partnerId));
  const [saved, setSaved] = useState(() => JSON.stringify(toForm(r.terms ?? {}, r.partnerId)));
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [wrong, setWrong] = useState<F>({});
  const [msg, setMsg] = useState<{ title: string; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const dirty = JSON.stringify(f) !== saved;
  useEffect(() => onDirty(dirty), [dirty]);
  useEffect(() => void api('GET', '/api/partners').then(setPeople).catch(() => {}), []);
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', stay);
    return () => removeEventListener('beforeunload', stay);
  }, [dirty]);

  const put = (k: string) => (v: unknown) => setF({ ...f, [k]: v });
  const text = (k: string) => ({ value: f[k] ?? '', onValue: put(k), error: wrong[k] });
  const home = (k: string) => ({ value: f.premises[k] ?? '', onValue: (v: unknown) => setF({ ...f, premises: { ...f.premises, [k]: v } }), error: wrong[`premises.${k}`] });
  const bad = (title: string, t: string) => { setMsg({ title, text: t }); document.getElementById('terms-top')?.scrollIntoView({ block: 'start' }); };

  async function save(): Promise<any> {
    setMsg(null); setWrong({});
    const now = JSON.stringify(f);
    try {
      const next = await api('POST', `/api/rentals/${r.id}/terms`, { terms: toTerms(f), partner: f.partner || null });
      setSaved(now);
      onChanged(next);
      return next;
    } catch (e: any) {
      const w = wrongFields(e), at = Object.keys(w);
      setWrong(Object.fromEntries(at.map((k) => [k.replace(/^terms\./, ''), w[k]])));
      bad('Not saved yet', at.length ? `Check the ${gapWords(at)}.` : e.message);
    }
  }
  const run = (what: string, fn: () => Promise<unknown>) => async () => { setBusy(what); await fn(); setBusy(''); };
  const keep = run('save', save);
  const send = run('send', async () => {
    const now = dirty || r.status === 'reading' ? await save() : r;
    if (!now) return;
    const gaps = now.gaps ?? { terms: [], owner: [], tenants: [] };
    if (gaps.terms.length) setWrong(Object.fromEntries(gaps.terms.map((k: string) => [k, 'Still missing.'])));
    if (gaps.terms.length) return bad('Something is still missing', `The state’s form also needs the ${gapWords(gaps.terms)}.`);
    if (gaps.owner.length) return bad('Your own details are missing', `The agreement needs your ${gapWords(gaps.owner)}. There is a link at the top of this page.`);
    if (gaps.tenants.length) return bad('Not everybody is ready', `We still wait for ${joinWords(gaps.tenants)}.`);
    if (now.status === 'chosen') await onStep('share');
  });

  const months = Number(f.months), start = f.start as string;
  const end = start && months > 0 && months <= 60 ? endOf(start, months) : null;
  const cost = costsOf({ rent: Number(f.rent) || undefined, months: months > 0 && months <= 60 ? months : undefined, deposit: Number(f.deposit) || 0, premises: { municipal: f.premises.municipal === 'yes' } } as any);
  const cash = f.depositBy === 'cash' && Number(f.deposit) >= CASH_LIMIT;
  const group = (title: string, note: preact.ComponentChildren, body: preact.ComponentChildren) => <section><div><h3 class="eml-heading">{title}</h3>{note && <p class="eml-soft">{note}</p>}</div>{body}</section>;
  return (
    <form class="eml-add" id="terms-top" noValidate onSubmit={(e) => (e.preventDefault(), void send())}>
      {msg && <Notice tone="wrong" title={msg.title}>{msg.text}</Notice>}
      {f.premises.state !== MAHARASHTRA && <Notice title="Drafts work for homes in Maharashtra only">Other states have their own rules and forms. If this home is in Maharashtra, pick the state below.</Notice>}
      <div class="eml-split form"><div class="eml-parts">
        {group('The terms', '', <>
          <div class="eml-form pair"><TextField label="First day" type="date" {...text('start')} /><NumberField label="Months" hint={end ? `The last day is ${day(end)}.` : 'Most agreements run for 11 months.'} {...text('months')} />
            <MoneyField label="Monthly rent" {...text('rent')} /><NumberField label="Rent is due by day" hint="Of each month" {...text('dueDay')} /></div>
          <div class="eml-form pair"><MoneyField label="Deposit" {...text('deposit')} />{Number(f.deposit) > 0 && <SelectField label="Paid by" options={[['', 'Pick one'], ['bank', 'Bank transfer or UPI'], ['cheque', 'Cheque'], ['cash', 'Cash']]} {...text('depositBy')} />}
            {Number(f.deposit) > 0 && <><TextField label="Reference" note="If paid" {...text('depositRef')} /><TextField label="Paid on" note="If paid" type="date" {...text('depositOn')} /></>}</div>
          {cash && <Notice title="Think twice about cash">Tax law does not allow a loan or deposit of ₹20,000 or more in cash. Whether that covers a rent deposit is a question for your accountant. A bank transfer avoids it.</Notice>}
          <div class="eml-form pair"><NumberField label="Lock-in" suffix="months" hint="Nobody ends it before. 0 for none." {...text('lockIn')} /><NumberField label="Notice" suffix="months" {...text('notice')} /><TextField label="Rise on renewal" note="Optional" suffix="%" inputMode="decimal" {...text('renewalPercent')} /></div>
          <Choice label="Society maintenance is paid by" options={[['owner', 'Me'], ['tenant', 'The tenants']]} value={f.maintenanceBy} onValue={put('maintenanceBy')} />
          <Choice label="Stamp duty and registration are paid by" options={[['owner', 'Me'], ['tenant', 'The tenants'], ['both', 'Both, half each']]} value={f.costsBy} onValue={put('costsBy')} /></>)}
        {group('The home', 'The state’s form asks for all of this. Survey number, village and taluka are in your purchase agreement and on its Index II.', <>
          <div class="eml-form pair"><TextField label="Flat number" {...home('flat')} /><NumberField label="Floor" {...home('floor')} /></div>
          <div class="eml-form"><TextField label="Building and society" {...home('building')} /><NumberField label="Carpet area" suffix="sq ft" {...home('areaSqft')} />
            <div class="full"><TextField label="Address" {...home('address')} /></div><TextField label="Road" note="Optional" {...home('road')} /><TextField label="Survey number" {...home('surveyNumber')} />
            <TextField label="Village" {...home('village')} /><TextField label="Taluka" {...home('taluka')} /><TextField label="District" {...home('district')} />
            <SelectField label="State" options={[...(f.premises.state === MAHARASHTRA ? [] : [[f.premises.state ?? '', f.premises.state || 'Pick one'] as [string, string]]), MAHARASHTRA]} {...home('state')} />
            <TextField label="Pin code" inputMode="numeric" maxLength={6} {...home('pincode')} /><TextField label="Police station" hint="The one this home belongs to" {...home('policeStation')} /></div>
          <Choice label="Is it inside a municipal corporation?" options={[['yes', 'Yes'], ['no', 'No, a village or council']]} {...home('municipal')} /></>)}
        {group('What stays in the home', 'One thing on each line, with its number: “Four ceiling fans”.', <TextField label="Fittings and furniture" multiline {...text('items')} />)}
        {group('Also agreed', 'Anything else you both agreed on. Each line becomes a clause of its own.', <TextField label="Extra clauses" note="Optional" multiline placeholder="One cat may live in the home." {...text('extra')} />)}
        {group('Who registers it', people.length ? 'A partner types the agreement into the state’s form and helps everybody sign. They get it only after all tenants have agreed.' : 'You type it into the state’s form. After the tenants agree, you get every field in the right order.', <div class="eml-form">
          {people.length > 0 && <SelectField label="Registered by" options={[['', 'I do it myself'], ...people.map((p) => [p.id, p.name] as [string, string])]} {...text('partner')} />}<TextField label="Place of signing" placeholder="Pune" {...text('place')} /></div>)}
      </div>
        <aside class="eml-stick eml-box eml-stack tight"><h3 class="eml-subheading">What registering costs</h3>{cost ? <Costs costs={cost} /> : <p class="eml-soft">Fill in the rent and the months to see it.</p>}
          <p class="eml-hint">The law makes the owner responsible for registering it.</p></aside></div>
      <div class="eml-dock"><p class="eml-soft eml-wide-only" role="status">{dirty ? 'Not saved yet' : 'Saved'}</p><div class="eml-row">
        <Button size="lg" variant="plain" busy={busy === 'save'} disabled={!dirty || !!busy} onClick={() => void keep()}>Save</Button>
        <Button type="submit" variant="primary" size="lg" busy={busy === 'send'} disabled={!!busy || (r.status === 'reading' && !dirty)}>{r.status === 'reading' ? 'Save and ask them again' : 'Send to the tenants'}</Button></div></div>
    </form>
  );
}

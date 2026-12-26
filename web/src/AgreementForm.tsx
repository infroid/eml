import { useEffect, useState } from 'preact/hooks';
import { inr } from '../../design/html';
import { cautionsIn, costs as costsOf, endOf, paidOf, problemsIn } from '../../worker/src/services/draft';
import { type Partner, feesOf } from '../../worker/src/services/fees';
import { LAWS, lawOf } from '../../worker/src/services/law';
import { OwnersSide, Witnesses } from './AgreementRows';
import { filled } from './Details';
import { Costs } from './Draft';
import { Services } from './Police';
import { api } from './api';
import { Button, Choice, MoneyField, Notice, NumberField, SelectField, TextField } from './ui';
import { day, gapWords, joinWords, wrongFields } from './words';

type F = Record<string, any>;
const NUMBERS = ['floor', 'areaSqft', 'months', 'rent', 'yearlyRise', 'dueDay', 'lateInterest', 'deposit', 'refundDays', 'maintenance', 'repairLimit', 'lockIn', 'notice', 'renewalPercent', 'amount', 'age'];
const TEXTS = ['start', 'depositBy', 'maintenanceBy', 'costsBy', 'place', ...NUMBERS.slice(2, -2)];
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const STATES = LAWS.map((l) => l.state);

const toForm = ({ terms, partnerId, police }: any, t: F = terms ?? {}): F => ({
  ...Object.fromEntries(TEXTS.map((k) => [k, t[k] ?? ''])),
  premises: { ...t.premises, floor: t.premises?.floor ?? '', municipal: t.premises?.municipal === undefined ? '' : t.premises.municipal ? 'yes' : 'no' },
  pets: t.pets ? 'yes' : 'no', ownerAbroad: t.ownerAbroad ? 'yes' : 'no', side: t.side ?? [], witnesses: t.witnesses ?? [],
  others: (t.others ?? []).join('\n'), items: (t.items ?? []).join('\n'), extra: (t.extra ?? []).join('\n'), partner: partnerId ?? '', police: police?.name ? police.who : '',
});
/** The terms as the server takes them. What does not apply any more is left out. */
function toTerms(f: F) {
  const { others, items, extra, partner: _, police: __, premises: { municipal, ...premises }, side, witnesses, pets, ownerAbroad, ...rest } = f;
  if (!Number(rest.deposit)) for (const k of ['depositBy', 'refundDays']) delete rest[k];
  if (!(Number(rest.months) > 12)) delete rest.yearlyRise;
  if (rest.maintenanceBy !== 'tenant') delete rest.maintenance;
  const rows = (list: F[]) => list.map((x) => filled(x, NUMBERS) ?? {});
  const t = filled({ ...rest, premises }, NUMBERS) ?? {};
  return {
    ...t, premises: { ...t.premises, ...(municipal ? { municipal: municipal === 'yes' } : {}) }, pets: pets === 'yes', ownerAbroad: ownerAbroad === 'yes',
    side: rows(side.map(({ pan, deed, ...x }: F) => ({ ...x, ...(x.noPan ? {} : { pan }), ...(x.as === 'attorney' ? { deed } : {}) }))), witnesses: rows(witnesses),
    others: lines(others), items: lines(items), extra: lines(extra),
  };
}

interface Props { r: any; onStep: (step: string, body?: unknown) => Promise<any>; onChanged: (r: any) => void; onDirty: (dirty: boolean) => void }
/** The owner writes the terms. What we know already is filled in, and nothing goes to the tenants before "Send". */
export function AgreementForm({ r, onStep, onChanged, onDirty }: Props) {
  const [f, setF] = useState<F>(() => toForm(r));
  const [saved, setSaved] = useState(() => JSON.stringify(toForm(r)));
  const [people, setPeople] = useState<Partner[]>([]);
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
      const next = await api('POST', `/api/rentals/${r.id}/terms`, { terms: toTerms(f), partner: f.partner || null, police: f.police || null });
      setSaved(now);
      onChanged(next);
      return next;
    } catch (e: any) {
      const w = wrongFields(e), at = Object.keys(w);
      setWrong({ ...w, ...wrongFields(e, true) });
      bad('Not saved yet', at.length ? `Check the ${gapWords(at)}.` : e.message);
    }
  }
  const run = (what: string, fn: () => Promise<unknown>) => async () => { setBusy(what); await fn(); setBusy(''); };
  const keep = run('save', save);
  const send = run('send', async () => {
    const now = dirty || r.status === 'reading' ? await save() : r;
    if (!now) return;
    const gaps = now.gaps ?? { terms: [], problems: [], owner: [], tenants: [] };
    if (gaps.problems.length) return bad('Something has to change first', gaps.problems.join(' '));
    if (gaps.terms.length) setWrong(Object.fromEntries(gaps.terms.map((k: string) => [k, 'Still missing.'])));
    if (gaps.terms.length) return bad('Something is still missing', `The agreement also needs the ${gapWords(gaps.terms)}.`);
    if (gaps.owner.length) return bad('Your own details are missing', `The agreement needs your ${gapWords(gaps.owner)}. There is a link at the top of this page.`);
    if (gaps.tenants.length) return bad('Not everybody is ready', `We still wait for ${joinWords(gaps.tenants)}.`);
    if (now.status === 'chosen') await onStep('share');
  });

  const now = toTerms(f) as any, law = lawOf(f.premises.state), online = law?.sign === 'online';
  const months = Number(f.months), start = f.start as string, deposit = Number(f.deposit) || 0;
  const end = start && months > 0 && months <= 60 ? endOf(start, months) : null;
  const paid = { depositPaid: r.terms?.depositPaid ?? [] }; // from the record of payments (Money.tsx), which stands above this form
  const sums = { ...now, ...paid, deposit, ...(end ? {} : { months: undefined }) };
  const cost = costsOf(sums), look = [...problemsIn(sums), ...cautionsIn(sums)];
  const registrars = people.filter((p) => p.registers), tellers = people.filter((p) => p.police);
  const registrar = registrars.find((p) => p.id === f.partner), teller = tellers.find((p) => p.id === f.police), fees = feesOf(registrar, teller);
  const names = (list: Partner[]) => [['', 'I do it myself'], ...list.map((p) => [p.id, p.name] as [string, string])] as [string, string][];
  const group = (title: string, note: preact.ComponentChildren, body: preact.ComponentChildren) => <section><div><h3 class="eml-heading">{title}</h3>{note && <p class="eml-soft">{note}</p>}</div>{body}</section>;
  return (
    <form class="eml-add" id="terms-top" noValidate onSubmit={(e) => (e.preventDefault(), void send())}>
      {msg && <Notice tone="wrong" title={msg.title}>{msg.text}</Notice>}
      {!law && <Notice title={f.premises.state ? `We cannot write a draft for ${f.premises.state} yet` : 'Which state is the home in?'}>Each state has its own rules for letting a home. Drafts work in {joinWords(STATES)}.</Notice>}
      <div class="eml-split form"><div class="eml-parts">
        {group('The terms', '', <>
          <div class="eml-form pair"><TextField label="First day" type="date" {...text('start')} /><NumberField label="Months" hint={end ? `The last day is ${day(end)}.` : 'Most agreements run for 11 months.'} {...text('months')} />
            <MoneyField label="Monthly rent" {...text('rent')} /><NumberField label="Rent is due by day" hint="Of each month" {...text('dueDay')} />
            {months > 12 && <TextField label="Yearly rise" suffix="%" inputMode="decimal" hint="After each 12 months. Empty for none." {...text('yearlyRise')} />}
            <TextField label="Late interest" suffix="% a year" inputMode="decimal" hint="For both sides, the deposit too. Empty for none." {...text('lateInterest')} /></div>
          <div class="eml-form pair"><NumberField label="Lock-in" suffix="months" hint="Nobody ends it before. 0 for none." {...text('lockIn')} /><NumberField label="Notice" suffix="months" {...text('notice')} /><TextField label="Rise on renewal" suffix="%" inputMode="decimal" hint="Empty if it is open." {...text('renewalPercent')} /></div>
          <Choice label="Society maintenance is paid by" options={[['owner', 'Me'], ['tenant', 'The tenants']]} value={f.maintenanceBy} onValue={put('maintenanceBy')} />
          <div class="eml-form pair">{f.maintenanceBy === 'tenant' && <MoneyField label="Maintenance a month" note="Optional" {...text('maintenance')} />}<MoneyField label="Small repairs the tenants pay" hint="Up to this much each. Everything above is yours." {...text('repairLimit')} /></div>
          <Choice label="Stamp duty and registration are paid by" options={[['owner', 'Me'], ['tenant', 'The tenants'], ['both', 'Both, half each']]} value={f.costsBy} onValue={put('costsBy')} />
          {look.length > 0 && <Notice title="Look at this again"><>{look.map((x) => <span key={x} class="eml-line">{x}</span>)}</></Notice>}</>)}
        {group('The deposit', 'The draft also names each payment from the list above that you wrote down or said yes to.', <>
          <div class="eml-form pair"><MoneyField label="Deposit" {...text('deposit')} />{deposit > 0 && !law?.refundAtOnce && <NumberField label="Returned within" suffix="days" hint="After they hand back the home. 0 for the same day." {...text('refundDays')} />}</div>
          {deposit > 0 && law?.refundAtOnce && <p class="eml-soft">In {law.state} it goes back on the day they hand back the home.</p>}
          {paidOf(paid) > 0 && <p class="eml-soft">{deposit > paidOf(paid) ? `${inr(paidOf(paid))} is paid. ${inr(deposit - paidOf(paid))} is still open.` : 'All of it is paid.'}</p>}
          {deposit > paidOf(paid) && <div class="eml-form pair"><SelectField label={paidOf(paid) ? 'The rest is paid by' : 'Paid by'} options={[['', 'Pick one'], ['bank', 'Bank transfer or UPI'], ['cheque', 'Cheque'], ['cash', 'Cash']]} {...text('depositBy')} /></div>}</>)}
        {group('The home', online ? 'The state’s form asks for all of this. Survey number, village and taluka are in your purchase agreement and on its Index II.' : 'As it stands in your purchase agreement.', <>
          <div class="eml-form pair"><TextField label="Flat number" {...home('flat')} /><NumberField label="Floor" {...home('floor')} /></div>
          <div class="eml-form"><TextField label="Building and society" {...home('building')} /><NumberField label="Carpet area" suffix="sq ft" {...home('areaSqft')} />
            <div class="full"><TextField label="Address" {...home('address')} /></div><TextField label="Road" note="Optional" {...home('road')} /><TextField label="Parking" note="Optional" hint="The number of the place" {...home('parking')} />
            {online && <><TextField label="Survey number" {...home('surveyNumber')} /><TextField label="Village" {...home('village')} /><TextField label="Taluka" {...home('taluka')} /></>}<TextField label="District" {...home('district')} />
            <SelectField label="State" options={[...(law ? [] : [[f.premises.state ?? '', f.premises.state || 'Pick one'] as [string, string]]), ...STATES]} {...home('state')} />
            <TextField label="Pin code" inputMode="numeric" maxLength={6} {...home('pincode')} />{online && <TextField label="Police station" hint="The one this home belongs to" {...home('policeStation')} />}</div>
          {online && <Choice label="Is it inside a municipal corporation?" options={[['yes', 'Yes'], ['no', 'No, a village or council']]} {...home('municipal')} />}</>)}
        {group('Living there', '', <>
          <TextField label="Who lives there without signing" note="Optional" hint="One person on each line: “Anaya, daughter”." multiline {...text('others')} />
          <Choice label="Pets" options={[['yes', 'Welcome'], ['no', 'Only if I agree']]} value={f.pets} onValue={put('pets')} />
          <TextField label="Fittings and furniture that stay" hint="One thing on each line, with its number: “Four ceiling fans”." multiline {...text('items')} /></>)}
        {group('Your side', 'Everybody who owns the home signs. Ask them before you type their details.', <>
          <OwnersSide rows={f.side} onRows={put('side')} wrong={wrong} />{wrong.side && <p class="eml-error">{wrong.side}</p>}
          <Choice label="Where do you live, for income tax?" options={[['no', 'In India'], ['yes', 'Outside India']]} value={f.ownerAbroad} onValue={put('ownerAbroad')} /></>)}
        {group('Also agreed', 'Anything else you both agreed on. Each line becomes a clause of its own.', <TextField label="Extra clauses" note="Optional" multiline placeholder="The balcony plants stay and are watered." {...text('extra')} />)}
        {group('Signing', online ? (registrars.length ? 'A partner types the agreement into the state’s form and helps everybody sign. They get it only after all tenants have agreed.' : 'You type it into the state’s form. After the tenants agree, you get every field in the right order.') : 'It is signed on stamp paper. After the tenants agree, you get the text to print and what to do, step by step.', <>
          <div class="eml-form">{registrars.length > 0 && <SelectField label={online ? 'Registered by' : 'Arranged by'} options={names(registrars)} {...text('partner')} />}
            {tellers.length > 0 && <SelectField label="Police verification by" hint={registrar?.police && registrar.fees.both != null && registrar !== teller ? `${registrar.name} does both for ${inr(registrar.fees.both)}.` : 'It starts once the agreement is registered.'} options={names(tellers)} {...text('police')} />}<TextField label="Place of signing" placeholder="Pune" {...text('place')} /></div>
          {(registrar || teller) && <div class="eml-stack tight"><Services registers={{ name: registrar?.name ?? null, fee: fees.registration }} police={{ name: teller?.name ?? null, fee: fees.police }} both={!!registrar && registrar === teller} chargesIn={fees.charges} self="You" />
            <p class="eml-hint">{[...new Set([registrar, teller])].map((p) => p?.includes && <span key={p.id} class="eml-line">The fee of {p.name} includes: {p.includes}</span>)}You pay them yourself. The tenants see this with the draft.</p></div>}
          <div><h4 class="eml-subheading">Two witnesses</h4><p class="eml-soft">You can add them now or find them later. {online ? 'Each needs an Aadhaar card.' : 'Any two adults who are not in the agreement.'}</p></div>
          <Witnesses rows={f.witnesses} onRows={put('witnesses')} wrong={wrong} /></>)}
      </div>
        <aside class="eml-stick eml-box eml-stack tight"><h3 class="eml-subheading">What registering costs</h3>{fees.charges && <p>{inr(fees.registration!)}, the fee of {registrar!.name}. The stamp duty and the state’s charges are in it, so nothing comes on top.{f.costsBy !== 'owner' && ' You pay it, and the tenants give you their part.'}</p>}{cost ? <Costs costs={cost} part={fees.charges} /> : <p class="eml-soft">{law && !online ? 'The stamp vendor or the state’s stamp office tells you the amount.' : 'Fill in the rent and the months to see it.'}</p>}
          <p class="eml-hint">{online ? 'The law makes the owner responsible for registering it.' : law ? `This draft follows the law of ${law.state} as we read it in December 2026.` : ''}</p></aside></div>
      <div class="eml-dock"><p class="eml-soft eml-wide-only" role="status">{dirty ? 'Not saved yet' : 'Saved'}</p><div class="eml-row">
        <Button size="lg" variant="plain" busy={busy === 'save'} disabled={!dirty || !!busy} onClick={() => void keep()}>Save</Button>
        <Button type="submit" variant="primary" size="lg" busy={busy === 'send'} disabled={!!busy || (r.status === 'reading' && !dirty)}>{r.status === 'reading' ? 'Save and ask them again' : 'Send to the tenants'}</Button></div></div>
    </form>
  );
}

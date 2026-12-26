// The two services of an agreement, registration and police verification, as people read them: who does which (Services), and
// the police verification of a registered agreement, for the owner and the tenants (Police) and for the partner broker who does it (PolicePage).
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { inr } from '../../design/html';
import type { Partner } from '../../worker/src/services/fees';
import { FilingSheet, SheetRows } from './Draft';
import { Papers } from './Papers';
import { Head, HomeLine, type Part, type Question, phoneLink } from './Rental';
import { api } from './api';
import { Button, More, Notice, SelectField, Table } from './ui';
import { joinWords } from './words';

export const feeWords = (fee: number | null) => (fee == null ? 'no fee named yet' : fee ? inr(fee) : 'no fee');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What the broker who registers gets, said to them. */
export const myFee = ({ fee, both, policeFee, chargesIn }: any) => (!fee ? '' : `${both && policeFee === 0 ? `Your fee is ${inr(fee)} for both.` : `Your fee is ${inr(fee)}${both && policeFee ? `, and ${inr(policeFee)} for the police verification` : ''}.`}${chargesIn ? ' You pay the stamp duty and the state’s charges out of it.' : ''}`);

export interface Does { name: string | null; fee: number | null }
/** Who does what, what they ask for it, and what they get to see. `self` is how the owner is called when no broker does it. */
export function Services({ registers, police, both, chargesIn, self }: { registers: Does; police: Does; both: boolean; chargesIn: boolean; self: string }) {
  const one = both && police.fee === 0; // one price for both services
  const row = (key: string, what: string, sees: string, { name, fee }: Does, said: string) => ({ key, cells: [<>{what}<span class="eml-hint">{sees}</span></>, name ?? self, name ? <>{said || cap(feeWords(fee))}{key === 'registration' && chargesIn && <span class="eml-hint">With stamp duty and the state’s charges</span>}</> : ''] });
  return <Table caption="Who does what" columns={['Service', 'Who does it', 'Fee']} rows={[
    row('registration', 'Signing and registration', 'Sees every detail, PAN included, until that is done.', registers, one && registers.fee ? `${inr(registers.fee)} for both` : ''),
    row('police', 'Police verification', 'Sees what the police ask for until their report is here. No PAN, rent or deposit.', police, one ? 'Included' : '')]} />;
}
/** The same for an agreement that is there already. */
export const WhoDoes = ({ r, note }: { r: any; note?: string }) => (
  <section class="eml-stack tight"><div><h2 class="eml-heading">Who does what</h2>{note && <p class="eml-soft">{note}</p>}</div>
    <Services registers={{ name: r.partnerName, fee: r.fee }} police={r.police} both={r.police.both} chargesIn={r.chargesIn} self={r.part === 'owner' ? 'You' : (r.ownerName ?? 'The owner')} /></section>
);

const HowTo = ({ how }: { how: any }) => <><ol class="eml-list num">{how.steps.map((x: string) => <li key={x}>{x}</li>)}</ol>{how.link && <p><a class="eml-link" href={how.link[0]} target="_blank" rel="noopener">Open {how.link[1]}</a></p>}</>;

// ---------- the owner and the tenants, once it is registered ----------
function Chooser({ r, step, busy, onDone }: Pick<Part, 'r' | 'step' | 'busy'> & { onDone: () => void }) {
  const [people, setPeople] = useState<Partner[]>([]);
  const running = ['picked', 'open'].includes(r.police.state), mine = running && !r.police.name;
  const others = people.filter((p) => p.police && !(running && p.id === r.police.who));
  const options: [string, string][] = [...(mine ? [] : [['', 'I do it myself'] as [string, string]]), ...others.map((p) => [p.id, `${p.name}, ${feeWords(p.fees.police)}`] as [string, string])];
  const [who, setWho] = useState<string | null>(null);
  useEffect(() => void api('GET', '/api/partners').then(setPeople).catch(() => {}), []);
  const picked = who ?? options[0]?.[0] ?? '';
  const go = async (e: Event) => { e.preventDefault(); if (await step('police', { who: picked || null }, 'Saved. Where it stands is written here.')) onDone(); };
  if (!options.length) return <p class="eml-soft">There is no partner broker for this yet.</p>;
  if (!r.people.length) return <p class="eml-soft">Add the tenants below first. Each of them says yes to the person who does it.</p>;
  return <form class="eml-inline" onSubmit={go}><SelectField label="Who does it?" options={options} value={picked} onValue={setWho} /><Button type="submit" busy={busy === 'police'} disabled={!!busy}>Go ahead</Button></form>;
}

export function Police({ r, step, busy }: Pick<Part, 'r' | 'step' | 'busy'>) {
  const [change, setChange] = useState(false);
  const { state, name, who, both, fee, note, waiting, how, sheet } = r.police, owner = r.part === 'owner';
  const by = name ?? r.ownerName ?? 'The owner';
  const box = (body: ComponentChildren) => <section class="eml-stack tight"><h2 class="eml-heading">Police verification</h2>{body}</section>;
  if (state === 'done') return null; // the report is among the papers
  if (!owner) {
    if (state === 'none' || state === 'returned') return null;
    if (r.police.allowed) return box(<p class="eml-soft">{state === 'open' ? `${by} does it now. The report lands here, under Papers.` : `You said yes to ${by}. The others have not all answered yet.`}</p>);
    const ready = r.people.find((p: any) => p.me)?.ready;
    return (
      <section class="eml-still"><div><h2 class="eml-subheading">May {by} do your police verification?</h2>
          <p>They then see your name, age, gender, mobile number, email, addresses, work and the family member you named, until the report is here. They never see your PAN, the rent or the deposit.{r.ownerPhone && <> If you do not want that, call the owner: {phoneLink(r.ownerPhone)}</>}</p>{!ready && <p><b>Your own details are not complete yet.</b></p>}</div>
        {ready ? <Button variant="primary" busy={busy === 'allow'} disabled={!!busy} onClick={() => void step('allow', { who }, 'You said yes.')}>Yes, they may</Button> : <Button variant="primary" href={`#/me/tenant/${r.id}`}>Fill in my details</Button>}</section>
    );
  }
  const pick = <Chooser r={r} step={step} busy={busy} onDone={() => setChange(false)} />;
  if (state === 'none') return box(<><p class="eml-soft">The police want to know who rents a home. You can tell them yourself, or a partner broker does it for you. Each tenant says yes first, because that person sees their details.</p>{pick}</>);
  if (state === 'returned') return box(<><Notice tone="wrong" title={`${name} gave it back`}>{note}</Notice>{pick}</>);
  const pay = name && (both && !fee ? ' It is part of their fee for both services.' : fee ? ` Their fee is ${inr(fee)}.` : '');
  return box(
    <>{state === 'picked' ? <p>{name ? `You picked ${name}.` : 'You do it yourself.'}{pay} First {joinWords(waiting)} {waiting.length > 1 ? 'have' : 'has'} to say yes here. We do not write to them, so tell them yourself.</p>
      : name ? <p>{name} does it now, and sees what the police ask for until the report is here.{pay}</p>
      : <><HowTo how={how} /><More title="The details for the police form"><SheetRows parts={sheet} /></More></>}
      {change ? pick : <div><Button size="sm" disabled={!!busy} onClick={() => setChange(true)}>{name ? 'Change who does it' : 'Let somebody else do it'}</Button></div>}</>);
}

// ---------- the partner broker who does it ----------
export function PolicePage({ r, step, busy, reload, ask }: Part & { ask: (q: Question) => void }) {
  const [tried, setTried] = useState(false);
  const has = r.papers.length > 0;
  return (
    <><Head r={r} steps={false} title="Do the police verification" lead={<>For <HomeLine r={r} />. The agreement is registered, and the tenants said yes to you having these details. You see them until you are done.{r.fee ? ` Your fee is ${inr(r.fee)}.` : r.fee === 0 ? ' It is part of your fee for both services.' : ''}</>} />
      <div class="eml-stack wide">
        <section class="eml-stack tight"><h2 class="eml-heading">How it goes</h2><HowTo how={r.how} /></section>
        <FilingSheet parts={r.sheet} use="police" />
        <section class="eml-stack tight"><h2 class="eml-heading">When you have the report</h2><Papers id={r.id} papers={r.papers} mayAdd trace only="police" onChange={reload} /></section>
        {tried && !has && <Notice tone="wrong" title="The report is missing">Add what the police gave you as a PDF first.</Notice>}
        <div class="eml-row"><Button size="lg" variant="primary" busy={busy === 'policeDone'} disabled={!!busy} onClick={() => (setTried(true), has && void step('policeDone'))}>It is done</Button>
          <Button disabled={!!busy} onClick={() => ask({ title: 'Give it back?', text: 'The owner reads your note and can pick somebody else. You no longer see the details.', action: 'Give it back', note: { label: 'What is wrong?', empty: 'Write a line first.' }, run: (note) => void step('policeReturn', { note }) })}>Something is wrong</Button></div>
      </div></>
  );
}

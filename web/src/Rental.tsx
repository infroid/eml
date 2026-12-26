import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { agreement, door, months } from '../../design/draw';
import { inr, plural } from '../../design/html';
import { endOf } from '../../worker/src/services/draft';
import { AgreementForm } from './AgreementForm';
import { Differences, Draft, FilingSheet } from './Draft';
import { Handover } from './Handover';
import { Closing, LastDay, OUT, Reopen, stageOut, todayIn } from './Leaving';
import { Money } from './Money';
import { Moving, NextSteps } from './MoveIn';
import { Papers } from './Papers';
import { Police, PolicePage, WhoDoes, myFee } from './Police';
import { NoteDialog } from './Review';
import { api } from './api';
import { Button, Dialog, DoorsSkeleton, EmptyState, Facts, Figure, Notice, NumberField, SelectField, Steps, Table, TextField, Toast, useToast } from './ui';
import { SLOTS, STAGES, day, dayAt, gapWords, joinWords, stageOf, visitWords, wrongFields } from './words';

type R = any; // what getRental gives this person (worker/src/services/rentals.ts)
type Step = (step: string, body?: unknown, said?: string) => Promise<R | null>;
export interface Part { r: R; busy: string; step: Step; reload: () => Promise<unknown>; fail: (m: string) => void }
export interface Question { title: string; text: string; action: string; note?: { label: string; empty: string }; run: (note: string) => void }

export const phoneLink = (n: string) => <a class="eml-link" href={`tel:${/^\d{10}$/.test(n) ? `+91${n}` : n}`}>{n}</a>;
const names = (r: R) => joinWords(r.people.map((p: any) => p.name ?? p.email));

/** The page's first lines: what this is, where it stands, and what comes next. */
export const Head = ({ r, title, lead, steps = true, children }: { r: R; title: string; lead: ComponentChildren; steps?: boolean | { items: string[]; current: number }; children?: ComponentChildren }) => (
  <div class="eml-stack eml-intro"><div class="eml-stack tight"><a class="eml-link eml-back" href="#/rentals">All agreements</a><h1 class="eml-title">{title}</h1><p class="eml-lead">{lead}</p></div>
    {steps && r.status !== 'closed' && <Steps {...(steps === true ? { items: STAGES, current: stageOf(r.status) } : steps)} />}{children}</div>
);
/** The home by its title, and where it is unless the title says so. */
export const HomeLine = ({ r: { home } }: { r: R }) => <>{home.live ? <a class="eml-link" href={`/l/${home.slug}`}>{home.title}</a> : <b>{home.title}</b>}{!home.place.split(', ').some((x: string) => home.title.includes(x)) && `, ${home.place}`}</>;

/** Who is in it. With `onAsk`, the one who may can add people by email and take them off. */
function People({ r, step, busy, edit, title = 'Who is moving in', note }: Pick<Part, 'r' | 'step' | 'busy'> & { edit: boolean; title?: string; note?: string }) {
  const [email, setEmail] = useState('');
  const registered = r.status === 'registered';
  const add = async (e: Event) => { e.preventDefault(); if (email.trim() && (await step('invite', { email }, registered ? 'Added. Tell them to sign in here and say yes.' : 'Added. Tell them to sign in here and accept.'))) setEmail(''); };
  const state = (p: any) => (!p.joined ? 'Has not said yes yet' : registered ? 'Can open the papers' : p.ready === false ? 'Details missing' : r.status === 'reading' ? (p.agreed ? 'Agreed' : p.wants ? 'Asks for a change' : 'Still reading') : p.ready ? 'Details complete' : 'Accepted');
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">{title}</h2>{note && <p class="eml-soft">{note}</p>}
      <Table acts caption={title} columns={['Person', 'State', '']} rows={r.people.map((p: any) => ({ key: p.email, cells: [
        <>{p.name ?? p.email}{p.me && ' (you)'}<span class="eml-hint">{[p.name && p.email, p.age && `${p.age} years`, p.work].filter(Boolean).join(', ')}</span>{p.phone && <span class="eml-hint">{phoneLink(p.phone)}</span>}{p.wants && <span class="eml-words">“{p.wants}”</span>}</>,
        state(p), edit && !p.lead && !p.me && !(registered && p.joined) && <Button size="sm" disabled={!!busy || (registered && r.people.length === 1)} onClick={() => void step('remove', { email: p.email }, 'Taken off the list.')}>Remove<span class="eml-sr"> {p.name ?? p.email}</span></Button>] }))} />
      {edit && r.people.length < 6 && <form class="eml-inline" onSubmit={add} noValidate><TextField label={registered ? 'Add a tenant by email' : 'Add a co-tenant by email'} type="email" autocomplete="off" value={email} onValue={setEmail} hint="The address they use with Google. We do not write to them, so tell them yourself." /><Button type="submit" busy={busy === 'invite'} disabled={!email.trim() || !!busy}>Add</Button></form>}</section>
  );
}

// ---------- a tenant, before the request is sent ----------
function Visit({ r, step, busy, fail }: Part) {
  const [me, setMe] = useState<any>(null);
  const [f, setF] = useState({ on: r.visit?.on ?? '', slot: r.visit?.slot ?? 'morning', name: '', phone: '', yes: false });
  const [again, setAgain] = useState(!r.visit || r.visit.ok === false);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  useEffect(() => void api('GET', '/api/me/details').then((x) => (setMe(x.details ?? {}), setF((was) => ({ ...was, name: x.details?.name ?? r.people.find((p: any) => p.me)?.name ?? '', phone: x.details?.phone ?? '' })))).catch((e) => fail(e.message)), []);
  const known = me?.name && me?.phone;
  const ask = async (e: Event) => {
    e.preventDefault(); setWrong({});
    if (!f.on) return setWrong({ on: 'Pick a day.' });
    try { if (!known) setMe((await api('PUT', '/api/me/details', { ...me, name: f.name, phone: f.phone, consent: f.yes })).details); } catch (x: any) { const w = wrongFields(x); setWrong(w); return Object.keys(w).length ? undefined : fail(x.message); }
    if (await step('visit', { on: f.on, slot: f.slot }, 'Asked. The owner answers here, so look in again.')) setAgain(false);
  };
  if (!again) return (
    <div class="eml-stack tight"><Notice tone={r.visit.ok ? 'good' : 'info'} title={r.visit.ok ? `You visit on ${visitWords(r.visit)}` : `You asked for ${visitWords(r.visit)}`}>{r.visit.ok ? (r.ownerPhone ? <>Call {r.ownerName ?? 'the owner'} if something changes: {phoneLink(r.ownerPhone)}</> : 'The owner expects you.') : 'The owner has not answered yet. We do not send messages, so look in again.'}</Notice>
      <div><Button size="sm" onClick={() => setAgain(true)}>Pick another day</Button></div></div>
  );
  return (
    <form class="eml-stack" onSubmit={ask} noValidate>{r.visit?.ok === false && <Notice title={`The owner cannot do ${day(r.visit.on)}`}>Pick another day.</Notice>}
      <div class="eml-form"><TextField label="Day" type="date" value={f.on} onValue={(on) => setF({ ...f, on })} error={wrong.on ?? (f.on && f.on < todayIn() ? 'This day is over.' : undefined)} /><SelectField label="Time" options={SLOTS} value={f.slot} onValue={(slot) => setF({ ...f, slot })} />
        {me && !known && <><TextField label="Your name" autocomplete="name" value={f.name} onValue={(name) => setF({ ...f, name })} error={wrong.name} /><TextField label="Your mobile number" type="tel" inputMode="tel" autocomplete="tel-national" placeholder="9800000000" value={f.phone} onValue={(phone) => setF({ ...f, phone })} error={wrong.phone} /></>}</div>
      {me && !known && <label class="eml-check"><input type="checkbox" checked={f.yes} onChange={(e) => setF({ ...f, yes: e.currentTarget.checked })} /><span>Keep my name and number, and show them to the owner<span class="eml-hint">Encrypted. You can delete them under My details.</span></span></label>}
      <div><Button type="submit" busy={busy === 'visit'} disabled={!me || !!busy}>Ask for this day</Button></div></form>
  );
}

function Asking(p: Part) {
  const { r, step, busy } = p;
  const me = r.people.find((x: any) => x.me);
  const [f, setF] = useState({ moveIn: r.wish.moveIn ?? (r.home.availableFrom > todayIn() ? r.home.availableFrom : ''), months: String(r.wish.months ?? r.home.months ?? 11), note: r.wish.note ?? '', others: (r.wish.others ?? []).join('\n') });
  const [tried, setTried] = useState(false);
  const waiting = r.people.filter((x: any) => !x.joined).length;
  const send = (e: Event) => { e.preventDefault(); setTried(true); if (f.moveIn && Number(f.months)) void step('send', { moveIn: f.moveIn, months: Number(f.months), note: f.note.trim(), others: f.others.split('\n').map((x: string) => x.trim()).filter(Boolean) }, 'Sent. The owner sees your request now.'); };
  if (!r.lead) return <><Head r={r} title="You are on the list" lead={<>{r.leadName ?? 'Somebody'} is asking for <HomeLine r={r} />.</>} /><div class="eml-stack wide"><OwnDetails r={r} ready={me.ready} /><People {...p} edit={false} /><Leave step={step} busy={busy} /></div></>;
  const group = (title: string, note: string, body: ComponentChildren) => <section><div><h2 class="eml-heading">{title}</h2><p class="eml-soft">{note}</p></div>{body}</section>;
  return (
    <><Head r={r} title="Ask for this home" lead={<><HomeLine r={r} />. {r.home.rent && `${inr(r.home.rent)} a month`}{r.home.deposit ? `, ${inr(r.home.deposit)} deposit` : ''}. Nothing here binds you: an agreement counts only once it is signed and registered.</>} />
      <div class="eml-parts">
        {group('See it first', 'You can skip this if you have been there.', <Visit {...p} />)}
        <section><People {...p} edit note="Everybody who will sign. Each person accepts here and types their own details. You can add people later too." /></section>
        {group('Your details', 'What the agreement needs from you. You type it once.', <OwnDetails r={r} ready={me.ready} plain />)}
        {group('Send your request', `${r.ownerName ?? 'The owner'} sees your name, age, work, mobile number and what you write here.`, <form class="eml-stack" onSubmit={send} noValidate>
          <div class="eml-form"><TextField label="Move in on" type="date" value={f.moveIn} onValue={(moveIn) => setF({ ...f, moveIn })} error={tried && !f.moveIn ? 'Pick a day.' : undefined} /><NumberField label="For how many months" value={f.months} onValue={(v) => setF({ ...f, months: v })} error={tried && !Number(f.months) ? 'Between 1 and 60.' : undefined} />
            <div class="full"><TextField label="Who else will live there" note="Optional" hint="People who do not sign, like children or parents. One on each line: “Anaya, daughter”." multiline maxLength={600} value={f.others} onValue={(others) => setF({ ...f, others })} /></div>
            <div class="full"><TextField label="A line to the owner" note="Optional" multiline maxLength={600} value={f.note} onValue={(note) => setF({ ...f, note })} /></div></div>
          {!me.ready ? <Notice title="Your details come first">You can send this once they are complete.</Notice> : waiting > 0 && <Notice title={`${plural(waiting, 'co-tenant')} ${waiting === 1 ? 'has' : 'have'} not accepted yet`}>You can send it now. The draft waits until everybody is in.</Notice>}
          <div class="eml-row wide"><Button type="submit" size="lg" variant={me.ready ? 'primary' : undefined} busy={busy === 'send'} disabled={!me.ready || !!busy}>Send my request</Button></div></form>)}
      </div></>
  );
}
const OwnDetails = ({ r, ready, plain }: { r: R; ready: boolean; plain?: boolean }) => {
  const open = <Button href={`#/me/tenant/${r.id}`} variant={ready ? undefined : 'primary'}>{ready ? 'Look at my details' : 'Fill in my details'}</Button>;
  if (plain) return <div class="eml-row wide">{open}<span>{ready ? 'Complete.' : 'Not complete yet.'}</span></div>;
  return ready ? <p class="eml-row wide"><span>Your own details are complete.</span><a class="eml-link" href={`#/me/tenant/${r.id}`}>Look at them</a></p> : <Notice title="Your details are missing" action={open}>The agreement cannot be written without them.</Notice>;
};
const Leave = ({ step, busy }: Pick<Part, 'step' | 'busy'>) => <div><Button size="sm" disabled={!!busy} onClick={() => void step('leave')}>I am not moving in</Button></div>;

// ---------- a tenant, after that ----------
function Waiting(p: Part & { ask: (q: Question) => void }) {
  const { r, step, busy, ask } = p;
  const me = r.people.find((x: any) => x.me), chosen = r.status !== 'sent';
  const owner = r.ownerName ?? 'The owner';
  const reading = r.status === 'reading';
  const left = r.people.filter((x: any) => !x.agreed).length;
  const [title, lead] = r.status === 'sent' ? ['Your request is with the owner', <>You asked for <HomeLine r={r} />. {owner} may have other requests too, and picks one.</>]
    : r.status === 'chosen' ? ['The owner chose you', <>{owner} is writing the draft for <HomeLine r={r} />. You read it here before it goes anywhere.</>]
    : reading ? (me.agreed ? ['You agreed to this draft', left ? `${plural(left, 'person', 'people')} still ${left === 1 ? 'has' : 'have'} to read it.` : `Everybody agreed. ${owner} hands it over for registration next.`] : ['Read the draft', <>For <HomeLine r={r} />. Take your time. If something is wrong, ask for a change.</>])
    : ['It is being registered', <>{r.partnerName ?? owner} {r.draft?.sign === 'paper' ? 'gets the stamp paper and calls you to sign it in front of two witnesses.' : 'types it into the state’s form. Each of you then signs on the state’s own website, with Aadhaar.'}</>];
  return (
    <><Head r={r} title={title as string} lead={lead}>
        {reading && !me.agreed && me.wants && <Notice title="You asked for a change">“{me.wants}” {owner} sees it here. A new draft asks you again.</Notice>}
        {!me.ready && r.status !== 'filing' && <OwnDetails r={r} ready={false} />}</Head>
      <div class="eml-stack wide">
        {r.ownerPhone && <p>Questions? Call {owner}: {phoneLink(r.ownerPhone)}</p>}
        <Money {...p} />
        {r.differences?.length > 0 && r.status === 'reading' && <Differences rows={r.differences} />}
        {r.draft && <Draft draft={r.draft} />}
        {reading && !r.draft && <Notice title="The draft waits for details">Somebody’s details are not complete any more. It shows again once they are.</Notice>}
        {r.draft && <WhoDoes r={r} note={reading ? 'Your yes to the draft is a yes to this too.' : undefined} />}
        {reading && r.draft && !me.agreed && <section class="eml-still"><div><h2 class="eml-subheading">Is this what you agreed on?</h2><p>Your yes counts for this version only. If one word changes, we ask you again. You sign later{r.draft.sign === 'paper' ? ', on stamp paper' : ', on the state’s website'}.</p></div>
          <div class="eml-row"><Button disabled={!!busy} onClick={() => ask({ title: 'Ask for a change', text: `${owner} reads this and changes the draft, or calls you.`, action: 'Send it', note: { label: 'What should change?', empty: 'Write a line first.' }, run: (note) => void step('ask', { note }, 'Sent to the owner.') })}>Ask for a change</Button>
            <Button variant="primary" busy={busy === 'agree'} disabled={!!busy || !me.ready} onClick={() => void step('agree', { version: r.version }, 'You agreed to this version.')}>Yes, I agree</Button></div></section>}
        <People {...p} edit={r.lead && ['sent', 'chosen'].includes(r.status)} />
        {r.status !== 'filing' && <><OwnLine r={r} ready={me.ready} />{r.lead ? <div><Button size="sm" disabled={!!busy} onClick={() => ask({ title: 'Withdraw your request?', text: chosen ? 'The owner chose you already. The draft is deleted and they can go ahead with somebody else.' : 'The owner no longer sees it. You can ask again while the home is open.', action: 'Withdraw', run: () => void step('withdraw') })}>Withdraw my request</Button></div> : <Leave step={step} busy={busy} />}</>}
      </div></>
  );
}
const OwnLine = ({ r, ready }: { r: R; ready: boolean }) => (ready ? <OwnDetails r={r} ready /> : null);

// ---------- the owner ----------
function Choosing({ ask, others, ...p }: Part & { ask: (q: Question) => void; others: number }) {
  const { r, step, busy } = p;
  const visit = r.status === 'open', lead = r.people[0];
  const decline = <Button size="lg" disabled={!!busy} onClick={() => ask({ title: `Say no to ${lead.name ?? 'them'}?`, text: 'The request closes. They see your words here, and we do not write to them.', action: 'Say no', note: { label: 'A line for them', empty: '' }, run: (note) => void step('decline', { note }) })}>Say no</Button>;
  if (visit) {
    const v = r.visit;
    return (
      <><Head r={r} title={v.ok == null ? `${lead.name} would like to visit` : v.ok ? `${lead.name} visits` : `${lead.name} looks for another day`} lead={<><HomeLine r={r} />, on {visitWords(v)}.</>} />
        <div class="eml-stack wide"><Facts rows={[['Name', lead.name], ['Mobile number', phoneLink(lead.phone)], ['Email', lead.email], ['Coming with', r.people.length > 1 && plural(r.people.length - 1, 'other')]]} />
          <p class="eml-soft">{v.ok ? 'They see your number now. If they like the home, they send a request here.' : v.ok === false ? 'You said this day does not work. They can pick another one here, or you call them.' : 'Say yes, and they see your number. We do not write to them, so a call helps.'}</p>
          <div class="eml-row">{decline}{v.ok == null && <><Button size="lg" disabled={!!busy} onClick={() => void step('answer', { ok: false }, 'They can pick another day.')}>Not that day</Button><Button size="lg" variant="primary" busy={busy === 'answer'} disabled={!!busy} onClick={() => void step('answer', { ok: true }, 'Agreed. They see your number now.')}>Yes, that works</Button></>}</div></div></>
    );
  }
  return (
    <><Head r={r} title={`${lead.name ?? lead.email} would like to rent it`} lead={<><HomeLine r={r} />.{others > 0 && <> <a class="eml-link" href="#/rentals">{plural(others, 'more request')}</a> for this home.</>}</>} />
      <div class="eml-stack wide">
        <Facts rows={[['Move in', day(r.wish.moveIn)], ['For', plural(r.wish.months ?? 0, 'month')], ['People who sign', String(r.people.length)], ['Also living there', r.wish.others?.join('; ')], ['Visit', r.visit?.ok ? `Agreed for ${visitWords(r.visit)}` : 'None through this site']]} />
        <Money {...p} />
        {r.wish.note && <div><h2 class="eml-subheading">What they wrote</h2><p class="eml-copy eml-words">{r.wish.note}</p></div>}
        <People {...p} edit={false} />
        <Notice title="Meet them before you choose">Talk to them, and see an ID and proof of work. We have not checked any of this.</Notice>
        <div class="eml-row">{decline}<Button size="lg" variant="primary" busy={busy === 'choose'} disabled={!!busy} onClick={() => void step('choose', {}, 'Chosen. Now write the draft.')}>Go ahead with them</Button></div></div></>
  );
}

function Writing({ ask, onChanged, ...p }: Part & { ask: (q: Question) => void; onChanged: (r: R) => void }) {
  const { r, step, busy } = p;
  const [dirty, setDirty] = useState(false);
  const [edit, setEdit] = useState(false);
  const reading = r.status === 'reading', left = r.people.filter((x: any) => !x.agreed), asks = r.people.filter((x: any) => x.wants);
  const other = <Button size="sm" disabled={!!busy} onClick={() => ask({ title: 'Go back to choosing?', text: `${names(r)} go back to your list of requests, and you can pick somebody else. What you wrote stays with them.`, action: 'Go back', run: () => void step('unchoose', {}, 'Back on the list.') })}>Choose somebody else</Button>;
  const who = r.partnerName ?? 'you';
  const file = <Button size="lg" variant="primary" busy={busy === 'file'} disabled={!!busy || left.length > 0 || dirty} onClick={() => (r.partnerName ? ask({ title: `Hand it to ${who}?`, text: `${who} sees every detail of you and the tenants, PAN included, until it is registered. You can take it back.${r.police.name && !r.police.both ? ` After that, ${r.police.name} sees what the police ask for.` : ''}`, action: 'Hand it over', run: () => void step('file', {}, `${who} has it now.`) }) : void step('file', {}, 'Now have it signed. The steps are below.'))}>{r.partnerName ? `Hand it to ${who}` : 'Start registering'}</Button>;
  const own = r.gaps.owner.length > 0 && <Notice title="Your own details are missing" action={<Button href={`#/me/owner/${r.id}`}>Fill them in</Button>}>The agreement needs your {gapWords(r.gaps.owner)}.{dirty && ' Save the terms below first.'}</Notice>;
  const theirs = r.gaps.tenants.length > 0 && <Notice title={`Waiting for ${joinWords(r.gaps.tenants)}`}>They have to accept here and fill in their details. You can write the terms meanwhile.</Notice>;
  return (
    <><Head r={r} title={!reading ? 'Write the draft' : left.length ? (asks.length ? 'They ask for a change' : 'The tenants are reading') : 'Everybody agreed'}
        lead={!reading ? <>For {names(r)}, who rent <HomeLine r={r} />. We filled in what we know.</> : left.length ? <>{names(r)} read the draft for <HomeLine r={r} />. {r.people.length - left.length} of {r.people.length} agreed.</> : r.partnerName ? <>{who} registers it next.</> : <>You have it signed next. We show you what to do, step by step.</>}>
        {r.note && <Notice tone="wrong" title={`${r.partnerName ?? 'The partner'} sent it back`}>{r.note}</Notice>}{own}{theirs}</Head>
      <div class="eml-stack wide">
        {reading && !edit && <div class="eml-split form"><People {...p} edit={false} title="Who has read it" /><Figure svg={agreement(r.people.length, r.people.length - left.length)} /></div>}
        {reading && !edit && <div class="eml-row">{file}<Button size="lg" disabled={!!busy} onClick={() => setEdit(true)}>Change the terms</Button></div>}
        {reading && edit && <Notice title="A change asks everybody again" action={<Button size="sm" onClick={() => (setEdit(false), setDirty(false))}>Leave it as it is</Button>}>Everybody who agreed reads the new version.</Notice>}
        <Money {...p} />
        {(!reading || edit) && <AgreementForm key={r.id} r={r} onDirty={setDirty} onChanged={(next) => { onChanged(next); if (reading) setEdit(false); }} onStep={(s, b) => step(s, b, 'Sent. The tenants can read it now.')} />}
        {reading && !edit && (r.partnerName || r.police.name) && <WhoDoes r={r} note="You pay them yourself. No money goes through this site." />}
        {r.differences.length > 0 && !edit && <Differences rows={r.differences} />}
        {r.draft && !edit && <Draft draft={r.draft} />}
        {!reading && <People {...p} edit={false} title="The tenants" />}<div>{other}</div></div></>
  );
}

// ---------- whoever registers it ----------
function Filing({ ask, ...p }: Part & { ask: (q: Question) => void }) {
  const { r, step, busy, reload } = p;
  const partner = r.part === 'partner', paper = r.draft?.sign === 'paper', has = r.papers.some((x: any) => x.kind === 'agreement');
  const [f, setF] = useState({ number: '', on: '' });
  const [tried, setTried] = useState(false);
  const done = (e: Event) => { e.preventDefault(); setTried(true); if (f.number.trim() && f.on && has) void step('done', { number: f.number, on: f.on }, r.both ? 'Registered. The police verification is next.' : 'Registered. The papers are here for everybody.'); };
  const back = partner
    ? <Button disabled={!!busy} onClick={() => ask({ title: 'Send it back?', text: 'The owner reads your note, fixes the draft and asks the tenants again. Until then you do not see it.', action: 'Send it back', note: { label: 'What needs fixing?', empty: 'Write a line first.' }, run: (note) => void step('return', { note }) })}>Something is wrong</Button>
    : <Button disabled={!!busy} onClick={() => ask({ title: 'Take it back?', text: `${r.partnerName ? `${r.partnerName} no longer sees it. ` : ''}You can change the draft, and the tenants read it again.`, action: 'Take it back', run: () => void step('takeback', {}, 'It is yours again.') })}>Take it back</Button>;
  if (!r.mayFile) return (
    <><Head r={r} title={`${r.partnerName} ${paper ? 'gets it signed' : 'registers it'}`} lead={<>For <HomeLine r={r} />. {paper ? `You sign on stamp paper when ${r.partnerName} calls you.` : `You sign on the state’s own website when ${r.partnerName} tells you.`} The papers land here.</>} />
      <div class="eml-stack wide"><WhoDoes r={r} /><NextSteps home={r.home.id} />{r.papers.length > 0 && <Papers id={r.id} papers={r.papers} mayAdd owner onChange={reload} />}<Money {...p} />{r.draft && <Draft draft={r.draft} />}<People {...p} edit={false} title="The tenants" /><div>{back}</div></div></>
  );
  return (
    <><Head r={r} title={paper ? 'Get it signed' : 'Register it'} lead={<>For <HomeLine r={r} />. Everybody agreed to this version.{partner && ` You see it until it is registered.${r.both ? ' After that you do the police verification.' : ''} ${myFee(r)}`}</>} />
      <div class="eml-stack wide">
        <section class="eml-stack tight"><h2 class="eml-heading">How it goes</h2><ol class="eml-list num">{r.how.steps.map((x: string) => <li key={x}>{x}</li>)}</ol>{r.how.link && <p><a class="eml-link" href={r.how.link[0]} target="_blank" rel="noopener">Open {r.how.link[1]}</a></p>}</section>
        {paper && <Draft draft={r.draft} final />}
        <FilingSheet parts={r.sheet} use={paper ? 'paper' : 'online'} />
        <section class="eml-stack tight"><h2 class="eml-heading">When it is {paper ? 'signed' : 'registered'}</h2><Papers id={r.id} papers={r.papers} mayAdd owner={!partner} onChange={reload} /></section>
        <form class="eml-stack" onSubmit={done} noValidate><div class="eml-form"><TextField label={r.how.number} value={f.number} onValue={(number) => setF({ ...f, number })} error={tried && !f.number.trim() ? 'As printed on the agreement.' : undefined} /><TextField label={paper ? 'Signed or registered on' : 'Registered on'} type="date" value={f.on} onValue={(on) => setF({ ...f, on })} error={tried && !f.on ? 'Pick a day.' : undefined} /></div>
          {tried && !has && <Notice tone="wrong" title="The agreement is missing">Add the {paper ? 'signed' : 'registered'} agreement as a PDF first.</Notice>}
          <div class="eml-row"><Button type="submit" size="lg" variant="primary" busy={busy === 'done'} disabled={!!busy}>{paper ? 'It is signed' : 'It is registered'}</Button>{back}</div></form>
        <Money {...p} />
        {!partner && <NextSteps home={r.home.id} />}
        {r.draft && !paper && <Draft draft={r.draft} />}</div></>
  );
}

// ---------- when it is done ----------
function Registered(p: Part) {
  const { r, reload, step, busy } = p, x = r.exit, owner = r.part === 'owner', over = !!x.ended, going = x.leaving || over;
  const them = r.people.length ? names(r) : null;
  const lead = over ? <>This stay ended on {dayAt(x.ended)}. The papers, the photos and the payments stay here for both sides.</>
    : owner ? (them ? `Rented by ${them}.` : 'No tenant is on the list.') : `Rented from ${r.ownerName ?? 'the owner'}.`;
  const record = <Handover r={r} busy={busy} step={step} reload={reload} />, last = <LastDay {...p} />;
  // While somebody leaves, the page follows the way out: the day, the home, the money, the end. Before that it is about living there.
  return (
    <><Head r={r} title={r.home.title} lead={lead} steps={going ? { items: OUT, current: stageOut(x) } : true} />
      <div class="eml-stack wide">
        {going && last}<Reopen r={r} reload={reload} />
        {!over && !(going && r.police.state === 'none') && <Police r={r} step={step} busy={busy} />}{r.moveIn && <Moving key={r.moveIn.phase} r={r} step={step} busy={busy} />}
        {going ? <>{record}<Money {...p} />{!over && <Closing {...p} />}<Agreed r={r} /></> : <><Agreed r={r} />{record}<Money {...p} /></>}
        <section class="eml-stack tight"><h2 class="eml-heading">Papers</h2><Papers id={r.id} papers={r.papers} mayAdd={owner && !over} owner={owner} trace onChange={reload} /></section>
        <People {...p} edit={owner && !over} title={over ? 'Who lived here' : owner ? 'Who can open them' : 'Who lives here'} note={owner && !over ? 'Add only the people who are in the agreement. Who has said yes keeps the papers and payments.' : undefined} />
        {!going && last}
        {owner && <p class="eml-soft">For the next agreement on this home, we start from the terms of this one.</p>}</div></>
  );
}
/** What was agreed, in a few lines. */
function Agreed({ r }: { r: R }) {
  const l = r.lease, owner = r.part === 'owner', today = todayIn();
  // Months that are over: endOf(start, n) is the last day of month n.
  const gone = Array.from({ length: l.months }, (_, i) => endOf(l.start, i + 1)).filter((d) => d < today).length;
  return (
    <div class="eml-split form"><section class="eml-stack tight"><h2 class="eml-heading">The agreement</h2>
        <Facts rows={[['First day', day(l.start)], [r.exit.leaving || r.exit.ended ? 'Ends by itself on' : 'Last day', day(endOf(l.start, l.months))], ['Months', gone ? `${l.months}, ${gone} of them over` : String(l.months)], ['Rent', `${inr(l.rent)} a month${l.yearlyRise ? `, ${l.yearlyRise}% more after each 12 months` : ''}`], ['Deposit', l.deposit ? inr(l.deposit) : 'None'], ['Number of the agreement', l.registration?.number], ['Signed or registered on', day(l.registration?.on)], [owner ? '' : 'The owner’s number', !owner && r.ownerPhone && phoneLink(r.ownerPhone)]]} /></section>
      <Figure svg={months(l.months, gone)} /></div>
  );
}

// ---------- somebody who was added by email ----------
function Invited({ r, step, busy }: Part) {
  const living = r.status === 'registered', by = living ? r.ownerName ?? 'The owner' : r.leadName ?? 'Somebody';
  return (
    <><Head r={r} title={living ? `${by} says that you live here` : `${by} would like to rent with you`} lead={<><HomeLine r={r} />.{!living && r.home.rent && ` ${inr(r.home.rent)} a month.`}</>} />
      <div class="eml-stack"><p class="eml-copy">{living ? 'Say yes if you are a tenant in the agreement. Then you can open its papers here. The owner and the other tenants see your name and email address.' : 'Say yes if you will live there and sign the agreement. Then you fill in your own details. The others on the list see your name and email address, and the owner sees your name, age, work and mobile number.'}</p>
        <div class="eml-row"><Button size="lg" disabled={!!busy} onClick={() => void step('leave')}>No, not me</Button><Button size="lg" variant="primary" busy={busy === 'join'} disabled={!!busy} onClick={() => void step('join', {}, living ? 'The papers are open to you.' : 'You are in. Now fill in your details.')}>{living ? 'Yes, I live here' : 'Yes, I am moving in'}</Button></div></div></>
  );
}

/** `onMoved` lets the menu count again what waits for this person. */
export function Rental({ id, others, onMoved }: { id: string; others: (r: R) => number; onMoved: () => void }) {
  const [r, setR] = useState<R | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [q, ask] = useState<Question | null>(null);
  const toast = useToast();
  const reload = () => api('GET', `/api/rentals/${id}`).then(setR);
  useEffect(() => void reload().catch((e) => setErr(e.message)), [id]);
  const fail = (m: string) => { setErr(m); window.scrollTo(0, 0); };
  const step: Step = async (name, body = {}, said) => {
    if (busy) return null;
    setBusy(name); setErr(''); toast.clear();
    try {
      const next = await api('POST', `/api/rentals/${id}/${name}`, body);
      onMoved();
      if (next.left) { location.hash = '#/rentals'; return next; }
      if (next.status !== r?.status) window.scrollTo(0, 0);
      setR(next);
      if (said) toast.say(said);
      return next;
    } catch (e: any) {
      fail(e.message);
      if (e.status === 409) await reload().catch(() => {});
      return null;
    } finally { setBusy(''); }
  };
  if (!r) return <div class="eml-under" aria-busy={!err}>{err ? <EmptyState level="h1" art={door('shut')} title="We could not open this" action={<Button href="#/rentals">See all agreements</Button>}>{err}</EmptyState> : <><h1 class="eml-sr">Agreement</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></>}</div>;
  const p: Part = { r, busy, step, reload, fail };
  const body = r.status === 'closed' ? <><Head r={r} title="This one is over" lead={<><HomeLine r={r} />. {r.note}</>}><div><Button href={r.part === 'owner' ? '#/rentals' : '/browse'}>{r.part === 'owner' ? 'See all agreements' : 'Look at other homes'}</Button></div></Head>{r.record && <div class="eml-stack wide"><Money {...p} /></div>}</>
    : r.part === 'invited' ? <Invited {...p} />
    : r.service === 'police' ? <PolicePage {...p} ask={ask} />
    : r.status === 'registered' ? <Registered {...p} />
    : r.part === 'partner' || (r.part === 'owner' && r.status === 'filing') ? <Filing {...p} ask={ask} />
    : r.part === 'owner' ? (['chosen', 'reading'].includes(r.status) ? <Writing {...p} ask={ask} onChanged={(next) => (setR(next), toast.say('Saved.'))} /> : <Choosing {...p} ask={ask} others={others(r)} />)
    : r.status === 'open' ? <Asking {...p} /> : <Waiting {...p} ask={ask} />;
  return (
    <>{err && <div class="eml-under"><Notice tone="wrong" title="That did not work">{err}</Notice></div>}
      {body}
      {q && (q.note ? <NoteDialog title={q.title} text={q.text} label={q.note.label} empty={q.note.empty} optional={!q.note.empty} action={q.action} onClose={() => ask(null)} onSend={(note) => (ask(null), q.run(note))} />
        : <Dialog title={q.title} onClose={() => ask(null)} actions={<><Button onClick={() => ask(null)}>Cancel</Button><Button variant="primary" onClick={() => (ask(null), q.run(''))}>{q.action}</Button></>}><p>{q.text}</p></Dialog>)}
      {toast.said && <Toast said={toast.said} onDone={toast.clear} />}</>
  );
}

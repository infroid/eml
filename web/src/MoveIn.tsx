// The steps after a registered agreement: the list in the agreement (MovingIn), the list an owner keeps for a home
// (MoveInPage, #/move-in/<home>), and the form behind both.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { agreement, door } from '../../design/draw';
import { plural } from '../../design/html';
import { MAIL_WORDS, bracesIn, isMailWord } from '../../worker/src/mail-words';
import { api } from './api';
import { Button, Checkbox, DoorsSkeleton, EmptyState, Facts, Figure, Icon, Notice, SelectField, TextField, Toast, useToast } from './ui';
import { day, joinWords } from './words';

type By = 'owner' | 'each' | 'one';
interface Mail { to: string; copyTenants?: boolean; subject: string; body: string }
interface Typed { id?: string; title: string; by: By; due?: number; note?: string; link?: string; mail?: Mail }
interface Plan { title: string; steps: Typed[]; revision: string | null }
const plan = (home: string) => api<Plan>('GET', `/api/listings/${home}/move-in`);

const BY: [By, string][] = [['each', 'Every tenant, each for themselves'], ['one', 'One tenant, for all of them'], ['owner', 'The owner']];
const WHO: Record<By, string> = { each: 'Every tenant', one: 'One of the tenants', owner: 'The owner' };
const dueWords = (n: number) => (n === 0 ? 'on the first day' : n < 0 ? `${plural(-n, 'day')} before the first day` : `within ${plural(n, 'day')} after the first day`);
const DUE = [-14, -7, -3, 0, 3, 7, 14, 30];

/** Steps most homes need. They hold no names and no addresses: the owner adds what is true for this home. */
const IDEAS: Typed[] = [
  { title: 'Register in the society’s app', by: 'each', due: 3, note: 'Install the app the society uses, such as NoBrokerHood or MyGate. Pick the society and the flat, and register as a tenant.' },
  { title: 'Tell the society office who moves in', by: 'owner', due: 3, mail: { to: '', copyTenants: true, subject: 'Tenant details for flat {flat}, {building} ({first day} to {last day})', body: 'Dear Sir or Madam,\n\nI am the owner of flat {flat}, {building}. I have rented it out, and these tenants will live there from {first day} to {last day} ({months}):\n\n{tenants}\n\nThe leave and licence agreement was registered on {registered on}. Its registration number is {registration number}.\n\nPlease update the society’s records. If you need a form or a document from me or from the tenants, please let me know.\n\nRegards,\n{owner}' } },
  { title: 'Book a slot for moving day', by: 'one', due: -3, note: 'Ask the society office whether the lift or the gate needs a slot, a form or a charge.' },
  { title: 'Hand over the keys', by: 'owner', due: 0, note: 'Count the keys and access cards together. Take a photo of the electricity and gas meters.' },
  { title: 'Report what does not work', by: 'one', due: 7, note: 'Try the taps, lights, geyser and appliances. Send the owner photos of anything broken or marked, so that nobody argues about it when you move out.' },
  { title: 'Keep the police verification', by: 'owner', due: 7, note: 'Ask whoever registered the agreement for proof that the police have the tenants’ details, and add it under Papers. The rule differs from state to state.' },
];

// ---------- the form ----------
interface Line { key: number; id?: string; title: string; by: By; due: string; note: string; link: string; mailed: boolean; mail: Required<Mail> }
let keys = 0;
const EMPTY: Typed = { title: '', by: 'each' };
const toLine = (s: Typed): Line => ({ key: ++keys, id: s.id, title: s.title, by: s.by, due: s.due == null ? '' : String(s.due), note: s.note ?? '', link: s.link ?? '', mailed: !!s.mail, mail: s.mail ? { ...s.mail, copyTenants: !!s.mail.copyTenants } : { to: '', copyTenants: true, subject: '', body: '' } });
const toStep = (l: Line): Typed => ({
  ...(l.id && { id: l.id }), title: l.title.trim(), by: l.by, ...(l.due !== '' && { due: Number(l.due) }), ...(l.note.trim() && { note: l.note.trim() }), ...(l.link.trim() && { link: l.link.trim() }),
  ...(l.mailed && l.by === 'owner' && { mail: { ...l.mail, to: l.mail.to.trim() } }),
});
/** What keeps a step from being saved, by field. The server checks the same again. */
function wrongIn(l: Line): Record<string, string> {
  const odd = (s: string) => bracesIn(s).find((w) => !isMailWord(w));
  const text = (s: string, min: number, empty: string) => (s.trim().length < min ? empty : odd(s) != null ? `We cannot fill in {${odd(s)}}.` : '');
  const all = {
    title: l.title.trim().length < 3 ? 'Say what has to be done.' : '', link: l.link.trim() && !/^https:\/\/[^\s/]+\.\S+$/.test(l.link.trim()) ? 'A link that starts with https://.' : '',
    ...(l.mailed && l.by === 'owner' && { to: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.mail.to.trim()) ? '' : 'The email address it goes to.', subject: text(l.mail.subject, 3, 'A subject.'), body: text(l.mail.body, 10, 'What you want to say.') }),
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v));
}

function StepsForm({ start, action, busy, onSave, onCancel, children }: { start: Typed[]; action: string; busy: boolean; onSave: (steps: Typed[]) => void; onCancel?: () => void; children?: ComponentChildren }) {
  const [lines, setLines] = useState(() => start.map(toLine));
  const [open, setOpen] = useState<number | null>(null);
  const [tried, setTried] = useState(0); // how often they tried to save what is not filled in
  const list = useRef<HTMLOListElement>(null), was = useRef<number | null>(null);
  // The button that was pressed is gone, so the keyboard goes on where the person is: in the open step, at what is wrong in it,
  // or back at its Change button.
  useEffect(() => {
    const li = list.current?.children[lines.findIndex((l) => l.key === (open ?? was.current))];
    const at = open == null ? li?.querySelector('.do button') : li?.querySelector('[aria-invalid="true"]') ?? li?.querySelector('input');
    (at as HTMLElement | null | undefined)?.focus();
    was.current = open;
  }, [open, tried]);
  const put = (key: number, to: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...to } : l)));
  const add = (s: Typed) => { const l = toLine(s); setLines([...lines, l]); setOpen(l.key); setTried(0); };
  const up = (i: number) => setLines(lines.map((l, n) => (n === i - 1 ? lines[i] : n === i ? lines[i - 1] : l)));
  const save = (e: Event) => {
    e.preventDefault();
    const bad = lines.find((l) => Object.keys(wrongIn(l)).length);
    if (bad) { setTried(tried + 1); return setOpen(bad.key); }
    onSave(lines.map(toStep));
  };
  const ideas = IDEAS.filter((s) => !lines.some((l) => l.title === s.title));
  return (
    <form onSubmit={save} noValidate><fieldset class="eml-stack" disabled={busy}>
      {lines.length > 0 && <ol class="eml-cells eml-moves" ref={list}>{lines.map((l, i) => {
        const wrong = tried ? wrongIn(l) : {}, name = <span class="eml-sr"> {l.title || `step ${i + 1}`}</span>;
        const mail = (k: 'to' | 'subject' | 'body') => ({ value: l.mail[k], onValue: (v: string) => put(l.key, { mail: { ...l.mail, [k]: v } }), error: wrong[k] });
        return (
          <li key={l.key}><i>{i + 1}</i>{open !== l.key
            ? <div><h3 class="eml-subheading">{l.title || 'No title yet'}</h3><p class="eml-soft">{WHO[l.by]}{l.due !== '' && `, ${dueWords(Number(l.due))}`}.{l.mailed && l.by === 'owner' && ' An email.'}</p></div>
            : <div class="eml-stack"><div class="eml-form">
              <div class="full"><TextField label="What has to be done" maxLength={100} value={l.title} onValue={(title) => put(l.key, { title })} error={wrong.title} /></div>
              <SelectField label="Who does it" options={BY} value={l.by} onValue={(by) => put(l.key, { by: by as By })} />
              <SelectField label="By when" options={[['', 'No date'], ...[...new Set([...DUE, ...(l.due === '' ? [] : [Number(l.due)])])].sort((a, b) => a - b).map((n): [string, string] => { const w = dueWords(n); return [String(n), w[0].toUpperCase() + w.slice(1)]; })]} value={l.due} onValue={(due) => put(l.key, { due })} />
              <div class="full"><TextField label="How" note="Optional" multiline maxLength={600} value={l.note} onValue={(note) => put(l.key, { note })} /></div>
              <div class="full"><TextField label="Link" note="Optional" type="url" placeholder="https://" value={l.link} onValue={(link) => put(l.key, { link })} error={wrong.link} /></div></div>
              {l.by === 'owner' && <Checkbox label="It is an email" hint="We fill it in from the agreement. You send it from your own mail app." checked={l.mailed} onValue={(mailed) => put(l.key, { mailed })} />}
              {l.by === 'owner' && l.mailed && <div class="eml-form"><div class="full"><TextField label="Send it to" type="email" autocomplete="off" {...mail('to')} /></div><div class="full"><TextField label="Subject" maxLength={200} {...mail('subject')} /></div>
                <div class="full eml-letter"><TextField label="Text" multiline maxLength={3000} {...mail('body')} hint={`Filled in for each agreement: ${MAIL_WORDS.map((w) => `{${w}}`).join(' ')}`} /></div>
                <div class="full"><Checkbox label="Put the tenants in copy" checked={l.mail.copyTenants} onValue={(copyTenants) => put(l.key, { mail: { ...l.mail, copyTenants } })} /></div></div>}
            </div>}
            <div class="do">{open === l.key ? <Button size="sm" onClick={() => setOpen(null)}>Close{name}</Button> : <Button size="sm" onClick={() => setOpen(l.key)}>Change{name}</Button>}
              {i > 0 && open !== l.key && <Button size="sm" onClick={() => up(i)}>Move up{name}</Button>}<Button size="sm" onClick={() => setLines(lines.filter((x) => x !== l))}>Remove{name}</Button></div></li>
        );
      })}</ol>}
      <div class="eml-stack tight"><h3 class="eml-subheading">{lines.length ? 'Add a step' : 'Start with what most homes need'}</h3>
        <div class="eml-row">{ideas.map((s) => <Button size="sm" icon="plus" key={s.title} disabled={lines.length >= 20} onClick={() => add(s)}>{s.title}</Button>)}<Button size="sm" icon="plus" disabled={lines.length >= 20} onClick={() => add(EMPTY)}>Something else</Button></div></div>
      {children}
      <div class="eml-row">{onCancel && <Button size="lg" disabled={busy} onClick={onCancel}>Cancel</Button>}{(lines.length > 0 || start.length > 0) && <Button type="submit" size="lg" variant="primary" busy={busy}>{action}</Button>}</div>
    </fieldset></form>
  );
}

// ---------- in an agreement ----------
const ABOUT: Record<string, string> = { tenants: 'your names', flat: 'the flat', 'first day': 'the first day', 'last day': 'the last day', 'registration number': 'the registration number', 'registered on': 'the day it was registered', owner: 'the owner’s name' };
const mailto = (m: any) => `mailto:${encodeURIComponent(m.to)}?${[m.cc.length && `cc=${m.cc.map(encodeURIComponent).join(',')}`, `subject=${encodeURIComponent(m.subject)}`, `body=${encodeURIComponent(m.body.replace(/\n/g, '\r\n'))}`].filter(Boolean).join('&')}`;

function ReadyMail({ mail }: { mail: any }) {
  const [copied, setCopied] = useState('');
  const copy = () => void navigator.clipboard.writeText(mail.body).then(() => setCopied('Copied.'), () => setCopied('Your browser did not allow it. Select the text instead.'));
  return (
    <details class="eml-mail"><summary>The email, filled in for you<Icon name="down" /></summary>
      <div class="eml-stack"><Facts rows={[['To', mail.to], ['Copy', mail.cc.join(', ')], ['Subject', mail.subject]]} /><p class="eml-words">{mail.body}</p>
        {mail.gaps.length > 0 && <Notice title="Fill in what is in square brackets">We do not know the {joinWords(mail.gaps)}.</Notice>}
        <div class="eml-row wide"><Button size="sm" href={mailto(mail)}>Open it in my mail app</Button><Button size="sm" onClick={copy}>Copy the text</Button><span class="eml-hint" role="status">{copied}</span></div></div></details>
  );
}

/** One step, said to the person who reads it. */
function Step({ s, n, owner, ownerName, busy, onTick }: { s: any; n: number; owner: boolean; ownerName: string; busy: boolean; onTick: (tick: boolean) => void }) {
  const who = s.by === 'owner' ? (owner ? 'You' : ownerName) : s.by === 'one' ? (owner ? 'One of the tenants' : 'One of you') : owner ? 'Every tenant' : 'Each of you';
  const late = s.on && !s.done && s.on < new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const [did, not] = [true, false].map((x) => (s.each ?? []).filter((p: any) => p.done === x).map((p: any) => (p.me ? 'you' : p.name)));
  const said = joinWords(did), upper = said && said[0].toUpperCase() + said.slice(1);
  return (
    <li class={s.done ? 'done' : undefined}><i>{s.done ? <Icon name="check" size={18} /> : n}</i>
      <div class="eml-stack tight"><div><h3 class="eml-subheading">{s.title}</h3>
        <p class="eml-soft">{s.done ? `${s.each ? 'Everybody has done it' : s.undo ? 'You did it' : s.by === 'owner' && !owner ? `${ownerName} did it` : s.doneBy ? `${s.doneBy} did it` : 'Done'}, ${day(s.doneOn.slice(0, 10))}.` : <><b>{who}</b>{s.on && (late ? `. It was due by ${day(s.on)}` : `, by ${day(s.on)}`)}.{did.length > 0 && ` ${upper} ${did.length > 1 || said === 'you' ? 'have' : 'has'} done it, ${joinWords(not)} ${not.length > 1 || not[0] === 'you' ? 'have' : 'has'} not.`}</>}</p></div>
        {!s.done && s.note && <p class="eml-copy eml-words">{s.note}</p>}
        {!s.done && s.link && <p><a class="eml-link" href={s.link} target="_blank" rel="noopener noreferrer">Open {new URL(s.link).hostname.replace(/^www\./, '')}</a></p>}
        {!s.done && s.tells && <p class="eml-hint">An email to {s.tells.to}{s.tells.about.some((w: string) => ABOUT[w]) && ` with ${joinWords(s.tells.about.map((w: string) => ABOUT[w]).filter(Boolean))}`}.{s.tells.copy && ' You get a copy.'}</p>}
        {s.mail && <ReadyMail mail={s.mail} />}</div>
      <div class="do">{s.mine && (s.undo ? <Button size="sm" disabled={busy} onClick={() => onTick(false)}>Not done yet<span class="eml-sr">: {s.title}</span></Button> : !s.settled && <Button size="sm" disabled={busy} onClick={() => onTick(true)}>Mark as done<span class="eml-sr">: {s.title}</span></Button>)}</div></li>
  );
}

/** What owner and tenants still have to do once the agreement is registered. Both see the same list, and each ticks their own. */
export function MovingIn({ r, step, busy }: { r: any; step: (step: string, body?: unknown, said?: string) => Promise<any>; busy: string }) {
  const owner = r.part === 'owner', { steps, typed } = r.moveIn;
  // What the form was opened with: the agreement's version of the list, and the home's.
  const [edit, setEdit] = useState<{ start: Typed[]; seen: string | null; home: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [keep, setKeep] = useState(false);
  const [err, setErr] = useState('');
  if (!steps.length && !owner) return null;
  const change = () => {
    setErr('');
    // Without steps of its own, the agreement starts from what the owner keeps for the home.
    void plan(r.home.id).then((p) => (setKeep(false), setEdit({ start: typed.length ? typed : p.steps, seen: r.moveIn.revision, home: p.revision }))).catch((e) => setErr(e.message));
  };
  const save = async (list: Typed[]) => {
    setSaving(true);
    try {
      if (!(await step('movein', { steps: list, revision: edit!.seen }, 'Saved. Your tenants see the same list.'))) return;
      if (keep) await api('PUT', `/api/listings/${r.home.id}/move-in`, { steps: list.map(({ id: _, ...s }) => s), revision: edit!.home }).catch((e) => setErr(`Saved for this agreement, but not for the next one. ${e.message}`));
      setEdit(null);
    } finally { setSaving(false); }
  };
  const done = steps.filter((s: any) => s.done).length, mine = steps.filter((s: any) => s.mine && !s.settled).length;
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">Moving in</h2>
      {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      {edit ? <StepsForm start={edit.start} action="Save the steps" busy={saving} onSave={(s) => void save(s)} onCancel={() => setEdit(null)}><Checkbox label="Keep these steps for the next agreement on this home too" hint="The next tenants read them, so leave out the names of these ones." checked={keep} onValue={setKeep} /></StepsForm>
        : <><p class="eml-soft">{!steps.length ? 'Write down what has to happen now, like the society’s app or an email to its office. Your tenants see the same list, and each of you ticks their own steps.' : `${done === steps.length ? 'Everything is done.' : `${done} of ${steps.length} done.${mine ? ` ${mine === 1 ? 'One waits' : `${mine} wait`} for you.` : ''}`}`}</p>
          {steps.length > 0 && <ol class="eml-cells eml-moves">{steps.map((s: any, i: number) => <Step key={s.id} s={s} n={i + 1} owner={owner} ownerName={r.ownerName ?? 'The owner'} busy={!!busy} onTick={(t) => void step(t ? 'tick' : 'untick', { id: s.id }, t ? 'Done. Everybody in the agreement sees it.' : 'Open again.')} />)}</ol>}
          {owner && <div><Button size="sm" icon={steps.length ? undefined : 'plus'} onClick={change}>{steps.length ? 'Change the steps' : 'Add the steps'}</Button></div>}</>}
    </section>
  );
}

/** While an agreement is being registered: the owner sees what the tenants get next, or that there is nothing yet. */
export function NextSteps({ home }: { home: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => void plan(home).then((p) => setN(p.steps.length)).catch(() => {}), [home]);
  if (n == null) return null;
  return <Notice title={n ? `${plural(n, 'move-in step')} ${n === 1 ? 'comes' : 'come'} next` : 'What happens after that?'} action={<Button size="sm" href={`#/move-in/${home}`}>{n ? 'Look at them' : 'Write the steps'}</Button>}>{n ? 'You and your tenants see them here as soon as it is registered.' : 'Write down the steps for moving in, and your tenants see them here as soon as it is registered.'}</Notice>;
}

// ---------- for a home ----------
export function MoveInPage({ id }: { id: string }) {
  const [p, setP] = useState<Plan | null>(null);
  const [err, setErr] = useState('');
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = () => plan(id).then((x) => (setP(x), setErr(''), setStale(false))).catch((e) => setErr(e.message));
  useEffect(() => void load(), [id]);
  const save = async (steps: Typed[]) => {
    setBusy(true); setErr(''); setStale(false); toast.clear();
    try { setP(await api('PUT', `/api/listings/${id}/move-in`, { steps, revision: p!.revision })); toast.say('Saved. The next agreement takes these steps.'); } catch (e: any) { setErr(e.message); setStale(e.status === 409); window.scrollTo(0, 0); } finally { setBusy(false); }
  };
  if (!p) return <div class="eml-under" aria-busy={!err}>{err ? <EmptyState level="h1" art={door('shut')} title="We could not open this" action={<Button href="#/">Go to my homes</Button>}>{err}</EmptyState> : <><h1 class="eml-sr">Move-in steps</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></>}</div>;
  return (
    <><div class="eml-split form eml-intro"><div class="eml-stack tight"><a class="eml-link eml-back" href="#/">My homes</a><h1 class="eml-title">Move-in steps</h1>
        <p class="eml-lead">What has to happen at <b>{p.title}</b> once a rent agreement is registered. You and your tenants then see this list in the agreement, and each of you ticks your own steps.</p></div><Figure svg={agreement(Math.max(3, Math.min(6, p.steps.length)), 0)} /></div>
      <div class="eml-stack wide">
        {err && <Notice tone="wrong" title="Not saved" action={stale && <Button size="sm" onClick={() => void load()}>Load the newer list</Button>}>{stale ? 'This list was changed somewhere else after you opened it, maybe by your AI. Loading it drops what you typed here.' : err}</Notice>}
        <StepsForm key={p.revision ?? 'new'} start={p.steps} action="Save the steps" busy={busy} onSave={(s) => void save(s)} />
        <p class="eml-soft">Every agreement takes a copy when it is registered. To change one that is registered already, open it under <a class="eml-link" href="#/rentals">Agreements</a>.</p>
        <section class="eml-still"><div><h2 class="eml-subheading">Or let your own AI write them</h2><p>Tell it: “Set the move-in steps for {p.title}. The tenants register in the society’s app, and I email the society office.” It asks you for what it does not know, and it never sees your tenants.</p></div><Button href="/ai/">How to connect it</Button></section>
      </div>{toast.said && <Toast said={toast.said} onDone={toast.clear} />}</>
  );
}

// The way out of an agreement: who leaves when, and the end (worker/src/services/exit.ts). The record of the home is in
// Handover.tsx, and the deposit in Money.tsx.
import { useState } from 'preact/hooks';
import { inr } from '../../design/html';
import { type Rules, earliest, noticeWords, remarksOn } from '../../worker/src/services/leave';
import { NoteDialog } from './Review';
import { ReadyMail } from './MoveIn';
import { api } from './api';
import { Button, Dialog, Facts, More, Notice, NumberField, TextField } from './ui';
import { day, dayAt } from './words';

type Step = (step: string, body?: unknown, said?: string) => Promise<any>;
interface Props { r: any; busy: string; step: Step; reload: () => Promise<unknown> }
type Side = 'owner' | 'tenant';
interface Said { id: string; mine: boolean; side: Side; who: string | null; lastDay: string; at: string; state: 'open' | 'yes' | 'no' | 'back'; why: string | null; answerWho: string | null; answerNote: string | null; answeredAt: string | null }

export const todayIn = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const inIndia = (at: string) => new Date(Date.parse(at) + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const other = (r: any) => (r.part === 'owner' ? 'the tenants' : 'the owner');
export const Other = (r: any) => (r.part === 'owner' ? 'The tenants' : 'The owner');
/** "say" for tenants, "says" for one owner. */
export const verb = (r: any, one: string) => (r.part === 'owner' ? one : one === 'have' ? 'has' : `${one}s`);

export const OUT = ['Agree on the last day', 'Hand over the home', 'Settle the deposit'];
export const stageOut = (x: any) => (x.ended ? 3 : !x.last.agreed ? 0 : x.handover.out?.agreedAt ? 2 : 1);

const Remarks = ({ rules, side, lastDay, on }: { rules: Rules; side: Side; lastDay: string; on: string }) => <>{remarksOn(rules, side, lastDay, on).map((t) => <p key={t}>{t}</p>)}</>;

/** What an agreement on paper says about leaving. Without it nobody here can say which day keeps to it, or when the deposit is due. */
function FactsForm({ rules, step, busy, onClose }: { rules: Rules; step: Step; busy: string; onClose: () => void }) {
  const [f, setF] = useState({ notice: String(rules.notice ?? ''), lockIn: '', refundDays: String(rules.refundDays ?? '') });
  const [tried, setTried] = useState(false);
  const field = (k: keyof typeof f, max: number) => ({ value: f[k], onValue: (v: string) => setF({ ...f, [k]: v }), error: tried && (f[k] === '' || Number(f[k]) > max) ? `Between 0 and ${max}.` : undefined });
  const save = async (e: Event) => {
    e.preventDefault(); setTried(true);
    if (f.notice === '' || Number(f.notice) > 6 || f.lockIn === '' || Number(f.lockIn) > 60 || f.refundDays === '' || Number(f.refundDays) > 60) return;
    if (await step('facts', { notice: Number(f.notice), lockIn: Number(f.lockIn), refundDays: Number(f.refundDays) }, 'Saved. Your tenants see it too.')) onClose();
  };
  return (
    <form class="eml-stack" onSubmit={save} noValidate><div class="eml-form"><NumberField label="Notice, in months" hint="0 if it asks for less than a month" {...field('notice', 6)} /><NumberField label="Lock-in, in months" hint="0 if there is none" {...field('lockIn', 60)} /><NumberField label="Days to return the deposit" hint="Counted from the last day" {...field('refundDays', 60)} /></div>
      <div class="eml-row"><Button disabled={!!busy} onClick={onClose}>Cancel</Button><Button type="submit" busy={busy === 'facts'}>Save</Button></div></form>
  );
}

function NameDay({ r, step, busy, onClose }: Omit<Props, 'reload'> & { onClose: () => void }) {
  const x = r.exit, side = r.part as Side, today = todayIn(), first = earliest(x.rules, side, today);
  const [f, setF] = useState({ lastDay: first && first >= today ? first : '', why: '' });
  const [tried, setTried] = useState(false);
  const bad = !f.lastDay ? 'Pick a day.' : f.lastDay < today ? 'This day is over.' : '';
  const save = async (e: Event) => {
    e.preventDefault(); setTried(true);
    if (!bad && (await step('notice', { lastDay: f.lastDay, why: f.why.trim(), seen: x.pending?.id ?? null }, `Written down. Now tell ${other(r)}.`))) onClose();
  };
  return (
    <form class="eml-stack" onSubmit={save} noValidate>
      <div class="eml-form"><TextField label="The last day" type="date" value={f.lastDay} onValue={(lastDay) => setF({ ...f, lastDay })} error={tried && bad ? bad : undefined} /><div class="full"><TextField label="Why" note="Optional" hint="It is part of the notice." multiline maxLength={400} value={f.why} onValue={(why) => setF({ ...f, why })} /></div></div>
      {!bad && <div class="eml-soft" role="status"><Remarks rules={x.rules} side={side} lastDay={f.lastDay} on={today} /></div>}
      <div class="eml-row"><Button size="lg" disabled={!!busy} onClick={onClose}>Cancel</Button><Button type="submit" size="lg" variant="primary" busy={busy === 'notice'}>Name this day</Button></div></form>
  );
}

const SAID = { open: 'No answer yet', yes: 'Agreed', no: 'Not agreed', back: 'Taken back' };
const History = ({ list }: { list: Said[] }) => (
  <More title={`Every day that was named, ${list.length}`}><Facts rows={list.map((n) => [day(n.lastDay)!, <>{SAID[n.state]}<span class="eml-hint">{n.who ?? 'Somebody'}, {dayAt(n.at)}{n.why && `: “${n.why}”`}</span>{n.answerWho && <span class="eml-hint">{n.answerWho} said {n.state === 'no' ? 'no' : 'yes'}, {dayAt(n.answeredAt!)}{n.answerNote && `: “${n.answerNote}”`}</span>}</>])} /></More>
);

/** The last day: named by one side, answered by the other. Before anybody names one, what the agreement says about leaving. */
export function LastDay({ r, step, busy }: Props) {
  const x = r.exit, side = r.part as Side, owner = side === 'owner', rules = x.rules as Rules, today = todayIn();
  const [naming, setNaming] = useState(false);
  const [facts, setFacts] = useState(false);
  const [no, setNo] = useState(false);
  const n: Said | null = x.pending, known = rules.notice !== undefined, first = earliest(rules, 'tenant', today);
  const name = (label: string) => <Button size={n ? 'sm' : undefined} disabled={!!busy} onClick={() => setNaming(true)}>{label}</Button>;
  const yes = (label: string) => <Button variant="primary" busy={busy === 'noticeAnswer'} disabled={!!busy} onClick={() => void step('noticeAnswer', { id: n!.id, say: 'yes' }, `Agreed. The last day is ${day(n!.lastDay)}.`)}>{label}</Button>;
  const back = <Button size="sm" disabled={!!busy} onClick={() => void step('noticeBack', { id: n!.id }, 'Taken back. It stays readable below.')}>Take it back</Button>;
  const remarks = n && <Remarks rules={rules} side={n.side} lastDay={n.lastDay} on={inIndia(n.at)} />;
  const stood = <p class="eml-copy">{x.last.day < today || x.ended ? 'The last day was' : 'The last day is'} <b>{day(x.last.day)}</b>.{x.last.agreed && (x.notices.some((k: Said) => k.state === 'yes') ? ' Both sides agreed to it.' : ' That is the end of the agreement.')}</p>;
  if (x.ended) return <section class="eml-stack tight"><h2 class="eml-heading">The last day</h2>{stood}{x.notices.length > 0 && <History list={x.notices} />}</section>;
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">{x.leaving ? 'The last day' : 'Leaving'}</h2>
      {!x.leaving && <p class="eml-copy">The agreement ends by itself on {day(rules.ends)}. {!known ? '' : first === rules.ends || !first ? `With its notice and lock-in, that is also the earliest day the tenants can leave without the owner’s yes.` : `With ${noticeWords(rules.notice!)} of notice, the tenants can leave from ${day(first)}.`} Another day needs a yes from both sides. Either side names it here.</p>}
      {x.last.agreed && x.leaving && stood}
      {n && (n.mine
        ? <Notice title={n.state === 'no' ? `${n.answerWho ?? Other(r)} said no to ${day(n.lastDay)}` : `You named ${day(n.lastDay)}`}>{n.state === 'no' ? `“${n.answerNote}” Name another day, or talk to them. A no can still become a yes.` : `${Other(r)} ${verb(r, 'have')} not answered yet. An agreement asks for a notice in writing, so send them the one below too.`}</Notice>
        : n.state === 'no' ? <Notice title={`You said no to ${day(n.lastDay)}`} action={yes('Yes after all')}>{`${Other(r)} ${verb(r, 'see')} your reason: “${n.answerNote}”`}</Notice>
        : <div class="eml-still"><div><h3 class="eml-subheading">{n.who ?? Other(r)} names {day(n.lastDay)} as the last day</h3>{n.why && <p class="eml-words">“{n.why}”</p>}<div class="eml-soft">{remarks}</div></div><div class="eml-row"><Button disabled={!!busy} onClick={() => setNo(true)}>No</Button>{yes('Yes, I agree')}</div></div>)}
      {n?.mine && <div class="eml-soft">{remarks}</div>}
      {x.mail && <ReadyMail mail={x.mail} title="The notice as an email, ready to send" />}
      {x.mail && !x.mail.to && <p class="eml-hint">We do not know the owner’s address for notices. It stands in your agreement.</p>}
      {naming ? <NameDay r={r} step={step} busy={busy} onClose={() => setNaming(false)} /> : <div class="eml-row wide">{n?.mine && back}{name(!x.leaving || (!n && !x.notices.length) ? 'Name the last day' : 'Name another day')}</div>}
      {x.byHand && (facts ? <FactsForm rules={rules} step={step} busy={busy} onClose={() => setFacts(false)} />
        : owner ? <Notice title={known ? 'From your agreement' : 'What does your agreement say?'} action={<Button size="sm" onClick={() => setFacts(true)}>{known ? 'Change it' : 'Fill it in'}</Button>}>{known ? `${rules.notice ? `${noticeWords(rules.notice)} of notice` : 'Less than a month of notice'}, ${rules.lockInEnds ? `locked in until ${day(rules.lockInEnds)}` : 'no lock-in'}, and the deposit back ${rules.refundDays ? `within ${rules.refundDays} days` : 'on the last day'}.` : 'Notice, lock-in and the days to return the deposit. Then you both see here which day keeps to it.'}</Notice>
        : !known && <p class="eml-hint">The notice and the lock-in stand in your agreement, under Papers. The owner can add them here.</p>)}
      {x.notices.length > (n ? 1 : 0) && <History list={x.notices} />}
      {no && <NoteDialog title={`Say no to ${day(n!.lastDay)}?`} text={`${Other(r)} ${verb(r, 'see')} your words. You can still say yes later, or name another day yourself.`} label="Why" empty="Write a line first." action="Say no" onClose={() => setNo(false)} onSend={(note) => (setNo(false), void step('noticeAnswer', { id: n!.id, say: 'no', note }, `You said no. ${Other(r)} ${verb(r, 'see')} your words here.`))} />}</section>
  );
}

/** Once the last day stands, the owner can look for the next tenants. */
export function Reopen({ r, reload }: Pick<Props, 'r' | 'reload'>) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (r.part !== 'owner' || !r.home.reopens || !r.exit.leaving || !r.exit.last.agreed) return null;
  const open = () => { setBusy(true); setErr(''); void api('POST', `/api/listings/${r.home.id}/availability`, { to: 'available' }).then(reload).catch((e) => setErr(e.message)).finally(() => setBusy(false)); };
  return <Notice tone={err ? 'wrong' : 'info'} title={err ? 'That did not work' : 'Look for the next tenants'} action={<Button size="sm" busy={busy} onClick={open}>Show it on the site</Button>}>{err || (r.exit.last.day >= todayIn() ? 'Your home goes back on the site, free from the day after the last day.' : 'Your home goes back on the site. Check the rent and the day it is free first.')}</Notice>;
}

/** What is still open, in the words of a warning, before somebody says that nothing is. */
function openPoints(r: any): string[] {
  const a = r.record?.account, x = r.exit, owed = a ? Math.max(0, a.left - a.open.kept) : 0;
  return [
    owed > 0 && `${inr(owed)} of the deposit ${a.open.back ? 'is not confirmed as returned' : 'is not written down as returned'}`,
    a && a.left < 0 && a.held < a.kept && `the tenants still owe ${inr(-a.left)}`,
    a && a.open.kept > 0 && `you do not agree on ${inr(a.open.kept)} that the owner keeps back`,
    a && a.held === 0 && r.lease.deposit > 0 && 'the deposit itself is not on the list, or not agreed',
    !x.handover.out?.agreedAt && 'you have not both agreed how the home was handed back',
  ].filter(Boolean) as string[];
}

/** The last step: each side says that nothing is open between them, and then the stay is over. */
export function Closing({ r, step, busy }: Props) {
  const [ask, setAsk] = useState(false);
  const x = r.exit, open = openPoints(r), alone = x.mayClose === 'alone';
  const say = () => (setAsk(false), void step('settle', { seen: r.record.height }, alone || x.done.other ? 'It is over. Everything stays readable here.' : `Written down. It is over once ${other(r)} ${verb(r, 'say')} so too.`));
  if (!x.mayClose) return <section class="eml-stack tight"><h2 class="eml-heading">The end</h2><p class="eml-soft">On the last day, or once you both agree how the home was handed back, each side can say here that nothing is open. Then it is over, and everything stays readable.</p></section>;
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">The end</h2>
      {x.done.mine ? <Notice title="You said that nothing is open" action={<Button size="sm" disabled={!!busy} onClick={() => void step('unsettle', {}, 'Taken back.')}>Take it back</Button>}>It is over once {other(r)} {verb(r, 'say')} so too. If anything is added here before that, we ask you again.</Notice>
        : <div class="eml-still"><div><h3 class="eml-subheading">{x.done.other ? `${Other(r)} ${verb(r, 'say')} that nothing is open` : alone ? 'Everything is settled' : 'Is anything still open between you?'}</h3>
          <p>{open.length ? `Here it says that ${open.join(', and ')}.` : alone ? 'Both sides agreed to every line, and nothing is left to return.' : 'If not, say so. It is over once both sides did.'}</p></div>
          <Button variant={open.length ? undefined : 'primary'} busy={busy === 'settle'} disabled={!!busy} onClick={() => setAsk(true)}>{alone ? 'End it' : 'Nothing is open'}</Button></div>}
      {ask && <Dialog title={alone || x.done.other ? 'End it for good?' : 'Is nothing open?'} onClose={() => setAsk(false)} actions={<><Button onClick={() => setAsk(false)}>Cancel</Button><Button variant="primary" onClick={say}>{alone || x.done.other ? 'End it' : 'Nothing is open'}</Button></>}>
        {open.length > 0 && <p><b>Here it says that {open.join(', and ')}.</b> Say yes only if that is fine with you.</p>}
        <p>{alone || x.done.other ? 'After this nobody can add or change anything here, and it cannot be opened again. The agreement, the photos and the payments stay readable for both sides.' : `Then ${other(r)} ${verb(r, 'say')} so too, and it is over.`}</p></Dialog>}</section>
  );
}

// The record of payments: the deposit first, then rent and anything else, and at the end what the owner keeps back and returns
// (worker/src/services/deposit.ts).
import { useState } from 'preact/hooks';
import { inr } from '../../design/html';
import { AddFiles, type Proof } from './Handover';
import { NoteDialog } from './Review';
import { todayIn } from './Leaving';
import { api } from './api';
import { Button, Facts, MoneyField, Notice, SelectField, Table, TextField } from './ui';
import { KEPT_FOR, PAID_BY, PAID_FOR, day, dayAt, wrongFields } from './words';

type Say = 'yes' | 'no' | 'keep' | 'strike';
interface Mark { say: Say; to: string; who: string | null; note: string | null; at: string }
interface Line { id: string; what: string; amount: number; on: string; by?: string; why?: string; ref?: string; note?: string; side: 'owner' | 'tenant'; state: string; who: string | null; at: string | null; mine: boolean; waits: boolean; can: Say[]; marks: Mark[] }
interface Props { r: any; busy: string; step: (step: string, body?: unknown, said?: string) => Promise<unknown>; reload: () => Promise<unknown> }

const LABEL: Record<Say, string> = { yes: 'Yes', no: 'No', keep: 'Keep it', strike: 'Strike out' };
const KIND: Record<string, string> = { deposit: 'deposit', rent: 'rent', refund: 'returned', deduction: 'kept back', other: 'other payment' };
type Form = 'payment' | 'refund' | 'deduction';
/** The income tax law bars repaying a deposit in cash from this sum on (docs/findings/move-out.md). Whether that holds for a rent deposit is for an accountant to say. */
const CASH_LIMIT = 20_000;

/** What somebody did to a line, in the words of what came of it. */
const markWords = (k: Mark) => (k.say === 'yes' ? 'said yes' : k.say === 'no' ? 'said no' : k.say === 'keep' ? 'keeps it' : k.to === 'asked' ? 'wants to strike it out' : 'struck it out');
function stateWords(l: Line, them: string) {
  if (l.state === 'open') return l.mine ? `Waits for ${them}` : 'Is this right?';
  if (l.state === 'agreed') return 'Both sides agree';
  if (l.state === 'asked') return l.mine ? `Struck out once ${them} say${them === 'the owner' ? 's' : ''} yes` : 'Strike it out?';
  if (l.state === 'refused') return l.mine ? 'They said no' : 'You said no';
  return l.state === 'struck' ? 'Struck out' : 'You do not agree on it';
}

interface Account { held: number; kept: number; back: number; open: { held: number; kept: number; back: number }; left: number; due: number }
/** The deposit once somebody leaves: what was paid, what stays with the owner, what came back, and what is due now. */
function Balance({ a, r }: { a: Account; r: any }) {
  const back = r.exit?.refund, over = a.left < 0 && a.held < a.kept, owner = r.part === 'owner';
  const early = !!r.exit && !r.exit.handover.out && todayIn() < r.exit.last.day, when = early ? 'after the last day' : 'now';
  const by = !back || a.due <= 0 || r.exit.ended ? '' : back.late ? `It was due by ${day(back.by)}.${back.interest ? ` The agreement adds ${back.percent}% a year for late money: ${inr(back.interest)} so far.` : ''}` : `Due by ${day(back.by)}, by the agreement.`;
  return (
    <><Facts rows={[['Deposit paid', inr(a.held)], ['Paid, not agreed yet', a.open.held > 0 && inr(a.open.held)], ['Kept back, agreed', a.kept > 0 && inr(a.kept)], ['Kept back, not agreed', a.open.kept > 0 && inr(a.open.kept)], ['Returned', a.back > 0 && inr(a.back)], ['Returned, not confirmed yet', a.open.back > 0 && inr(a.open.back)],
        over ? ['The tenants still owe', inr(-a.left)] : r.exit?.ended ? ['Not returned', a.left > 0 && inr(a.left)] : [`To ${owner ? 'return' : 'come back'} ${when}`, a.due > 0 ? inr(a.due) : a.left > 0 ? 'Nothing more until you agree' : a.held > 0 ? 'Nothing' : 'Write down the deposit first']]} />
      {(by || (a.open.kept > 0 && a.due > 0)) && <p class="eml-soft">{by}{a.open.kept > 0 && a.due > 0 && ` You do not have to agree on the ${inr(a.open.kept)} first: the rest can go back now.`}</p>}</>
  );
}
const paper = (l: Line) => (l.what === 'refund' ? 'Receipt' : 'Bill');

export function Money({ r, busy, step, reload }: Props) {
  const [adding, setAdding] = useState<Form | null>(null);
  const [err, setErr] = useState('');
  const [q, ask] = useState<{ line: Line; say: Say } | null>(null);
  if (!r.record) return null;
  const { of, agreed, claimed, kinds, lines, account } = r.record as { of: number | null; agreed: number; claimed: number; kinds: string[]; lines: Line[]; account: Account | null };
  const proofs = (l: Line): Proof[] => (r.exit?.proofs ?? []).filter((p: Proof) => p.about === l.id && !p.removed);
  const mayProve = (l: Line) => !!r.exit && !r.exit.ended && (l.what === 'deduction' || l.what === 'refund') && ['open', 'refused', 'differ'].includes(l.state) && proofs(l).filter((p) => p.mine).length < 3;
  const them = r.part === 'owner' ? 'the tenants' : 'the owner', open = (of ?? 0) - agreed - claimed;
  const answer = (line: Line, say: Say, note = '') => void step('line', { id: line.id, say, ...(note && { note }) }, say === 'yes' ? 'You said yes.' : say === 'no' ? 'You said no. They see your words here.' : say === 'keep' ? 'It stays on the list.' : line.mine && line.state === 'agreed' ? `Struck out once ${them} agree${them === 'the owner' ? 's' : ''}.` : 'Struck out. It stays readable.');
  const table = (title: string, list: Line[]) => list.length > 0 && (
    <Table acts caption={title} columns={[title, 'State', '']} rows={list.map((l) => {
      const what = `${inr(l.amount)} ${KIND[l.what] ?? l.what}, ${day(l.on)}`, how = l.what === 'deduction' ? KEPT_FOR.find(([k]) => k === l.why)?.[1] : PAID_BY.find(([k]) => k === l.by)?.[1];
      return { key: l.id, cells: [
        <>{l.state === 'struck' ? <s class="eml-soft">{what}</s> : what}<span class="eml-hint">{how}{l.ref && `, ${l.ref}`}</span>{l.note && <span class="eml-hint">{l.note}</span>}
          <span class="eml-hint">Written by {l.who ?? 'somebody'}{l.at && `, ${dayAt(l.at)}`}</span>
          {l.marks.map((k, i) => <span class="eml-hint" key={i}>{k.who ?? 'Somebody'} {markWords(k)}{k.note ? `: “${k.note}”` : ''}</span>)}
          {proofs(l).map((p, i) => <a class="eml-link eml-hint" key={p.id} href={`/api/rentals/${r.id}/proofs/${p.id}`} target="_blank" rel="noopener">{p.type === 'application/pdf' ? paper(l) : 'Photo'} {i + 1}, from {p.who ?? 'somebody'}</a>)}</>,
        stateWords(l, them),
        (l.can.length > 0 || mayProve(l)) && <div class="eml-row end">{mayProve(l) && <AddFiles id={r.id} about={l.id} pdf label={<>Add a {paper(l).toLowerCase()}<span class="eml-sr">: {inr(l.amount)}, {day(l.on)}</span></>} disabled={!!busy} onDone={reload} onError={setErr} />}{l.can.map((say) => <Button key={say} size="sm" disabled={!!busy} onClick={() => (say === 'yes' ? answer(l, say) : ask({ line: l, say }))}>{LABEL[say]}<span class="eml-sr">: {inr(l.amount)}, {day(l.on)}</span></Button>)}</div>] };
    })} />
  );
  const add = (form: Form, label: string) => <Button size="sm" icon="plus" onClick={() => setAdding(form)}>{label}</Button>;
  const ended = !!r.exit?.ended;
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">Deposit and payments</h2>{err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      <p class="eml-soft">{ended ? 'As it stood at the end. Nothing here can change any more.' : lines.length ? 'Both sides write here, and each payment waits for the other side’s yes. Nothing can be deleted: a mistake is struck out and stays readable.' : `Was something paid already, like a token? Write it down with its transaction ID. ${them === 'the owner' ? 'The owner sees it here and says' : 'The tenants see it here and say'} yes or no.`}</p>
      {account ? <Balance a={account} r={r} /> : (agreed > 0 || claimed > 0) && <Facts rows={[['Deposit, agreed by both sides', of ? `${inr(agreed)} of ${inr(of)}` : inr(agreed)], ['Deposit, not agreed yet', claimed > 0 && inr(claimed)], ['Deposit, not paid or not on this list', open > 0 && inr(open)]]} />}
      {table('Deposit', lines.filter((l) => l.what === 'deposit'))}
      {table('Kept back and returned', lines.filter((l) => l.what === 'deduction' || l.what === 'refund'))}
      {table('Rent and other payments', lines.filter((l) => l.what === 'rent' || l.what === 'other'))}
      {adding ? <AddLine id={r.id} form={adding} due={account?.due ?? 0} onClose={() => setAdding(null)} onSaved={reload} />
        : kinds.length > 0 && <div class="eml-row wide">{kinds.includes('deduction') && add('deduction', 'Keep something back')}{kinds.includes('refund') && add('refund', r.part === 'owner' ? 'I returned money' : 'I got money back')}{kinds.includes('deposit') && add('payment', 'Add a payment')}</div>}
      {r.status === 'reading' && r.part === 'owner' && <p class="eml-hint">The draft names what was paid of the deposit. If that changes, the tenants read it again.</p>}
      {q && <AskWhy {...q} them={them} onClose={() => ask(null)} onSend={(note) => (ask(null), answer(q.line, q.say, note))} />}</section>
  );
}

function AskWhy({ line: l, say, them, onClose, onSend }: { line: Line; say: Say; them: string; onClose: () => void; onSend: (note: string) => void }) {
  const sum = `${inr(l.amount)}, ${day(l.on)}`, They = them === 'the owner' ? 'The owner sees' : 'The tenants see';
  if (say === 'no') return <NoteDialog title="What is wrong with it?" text={`${sum}. ${They} your words. It stays on the list, marked as not agreed.`} label="What is wrong" empty="Write a line first." action="Say no" onClose={onClose} onSend={onSend} />;
  if (say === 'keep') return <NoteDialog title="Keep it on the list?" text={`${sum}. ${They} that you stand by it.`} label="A line for them" empty="" optional action="Keep it" onClose={onClose} onSend={onSend} />;
  const text = !l.mine ? 'It does not count any more, and stays readable. This cannot be taken back.' : l.state === 'agreed' ? `Both sides agreed on this one, so it counts until ${them} say${them === 'the owner' ? 's' : ''} yes.` : 'It does not count any more, and both sides can still read it. This cannot be taken back.';
  return <NoteDialog title={`Strike out ${inr(l.amount)}?`} text={text} label={l.mine ? 'Why' : 'A line for them'} empty="Write a line first." optional={!l.mine} action="Strike it out" onClose={onClose} onSend={onSend} />;
}

const EMPTY = { what: 'deposit', why: 'damage', amount: '', on: '', by: 'upi', ref: '', note: '' };
const FORMS = { payment: { on: 'Paid on', by: 'Paid by', save: 'Save the payment' }, refund: { on: 'Returned on', by: 'Returned by', save: 'Save the refund' }, deduction: { on: 'Written down on', by: '', save: 'Keep it back' } };

/** One new line. What is kept back always has a reason, and no way it was paid. */
function AddLine({ id, form, due, onClose, onSaved }: { id: string; form: Form; due: number; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const keeps = form === 'deduction', say = FORMS[form];
  const [f, setF] = useState({ ...EMPTY, ...(form === 'refund' && due > 0 ? { amount: String(due) } : {}) });
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const text = (k: keyof typeof EMPTY) => ({ value: f[k], onValue: (v: string) => setF({ ...f, [k]: v }), error: wrong[k] });
  const save = async (e: Event) => {
    e.preventDefault(); setErr('');
    const empty = { ...(!Number(f.amount) && { amount: 'An amount above zero.' }), ...(!keeps && !f.on && { on: 'Pick a day.' }), ...(keeps && f.note.trim().length < 3 && { note: 'Say what it is for.' }) } as Record<string, string>;
    setWrong(empty);
    if (Object.keys(empty).length) return;
    setBusy(true);
    try {
      await api('POST', `/api/rentals/${id}/pay`, keeps ? { what: form, why: f.why, amount: Number(f.amount), on: todayIn(), note: f.note }
        : { what: form === 'refund' ? form : f.what, amount: Number(f.amount), on: f.on, by: f.by, ...(f.ref.trim() && { ref: f.ref }), ...(f.note.trim() && { note: f.note }) });
      await onSaved();
      onClose();
    } catch (x: any) { const w = wrongFields(x); setWrong(w); if (!Object.keys(w).length) setErr(x.message); setBusy(false); }
  };
  return (
    <form class="eml-stack" onSubmit={save} noValidate>{err && <Notice tone="wrong" title="Not saved yet">{err}</Notice>}
      {keeps ? <><p class="eml-soft">The tenants read each line and say yes or no. Add the bill or a photo afterwards. Normal wear from living there, like faded paint, is not damage.</p>
          <div class="eml-form"><SelectField label="For" options={KEPT_FOR} {...text('why')} /><MoneyField label="Amount" {...text('amount')} /><div class="full"><TextField label="What it is for" hint="One thing on each line, like “Lock of the balcony door, broken”" maxLength={200} autocomplete="off" {...text('note')} /></div></div></>
        : <div class="eml-form">{form === 'payment' && <SelectField label="Paid for" options={PAID_FOR} {...text('what')} />}<MoneyField label="Amount" {...text('amount')} /><TextField label={say.on} type="date" {...text('on')} /><SelectField label={say.by} options={PAID_BY} {...text('by')} />
          <TextField label="Transaction ID" note="Optional" hint="As on the receipt" autocomplete="off" {...text('ref')} /><TextField label="Note" note="Optional" hint={form === 'refund' ? 'Whose account it went to' : 'Who paid it, or with which app'} autocomplete="off" {...text('note')} /></div>}
      {form === 'refund' && f.by === 'cash' && Number(f.amount) >= CASH_LIMIT && <Notice title="Better not in cash">Cash is hard to prove. The income tax law also bars repaying deposits of {inr(CASH_LIMIT)} or more in cash. If you did, ask a chartered accountant.</Notice>}
      <div class="eml-row"><Button disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{say.save}</Button></div></form>
  );
}

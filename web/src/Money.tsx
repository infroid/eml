// The record of payments: the deposit first, then rent and anything else (worker/src/services/deposit.ts).
import { useState } from 'preact/hooks';
import { inr } from '../../design/html';
import { NoteDialog } from './Review';
import { api } from './api';
import { Button, Facts, MoneyField, Notice, SelectField, Table, TextField } from './ui';
import { PAID_BY, PAID_FOR, day, dayAt, wrongFields } from './words';

type Say = 'yes' | 'no' | 'keep' | 'strike';
interface Mark { say: Say; to: string; who: string | null; note: string | null; at: string }
interface Line { id: string; what: string; amount: number; on: string; by: string; ref?: string; note?: string; side: 'owner' | 'tenant'; state: string; who: string | null; at: string | null; mine: boolean; waits: boolean; can: Say[]; marks: Mark[] }
interface Props { r: any; busy: string; step: (step: string, body?: unknown, said?: string) => Promise<unknown>; reload: () => Promise<unknown> }

const LABEL: Record<Say, string> = { yes: 'Yes', no: 'No', keep: 'Keep it', strike: 'Strike out' };
const KIND: Record<string, string> = { deposit: 'deposit', rent: 'rent', other: 'other payment' };
const EMPTY = { what: 'deposit', amount: '', on: '', by: 'upi', ref: '', note: '' };

/** What somebody did to a line, in the words of what came of it. */
const markWords = (k: Mark) => (k.say === 'yes' ? 'said yes' : k.say === 'no' ? 'said no' : k.say === 'keep' ? 'keeps it' : k.to === 'asked' ? 'wants to strike it out' : 'struck it out');
function stateWords(l: Line, them: string) {
  if (l.state === 'open') return l.mine ? `Waits for ${them}` : 'Is this right?';
  if (l.state === 'agreed') return 'Both sides agree';
  if (l.state === 'asked') return l.mine ? `Struck out once ${them} say${them === 'the owner' ? 's' : ''} yes` : 'Strike it out?';
  if (l.state === 'refused') return l.mine ? 'They said no' : 'You said no';
  return l.state === 'struck' ? 'Struck out' : 'You do not agree on it';
}

export function Money({ r, busy, step, reload }: Props) {
  const [adding, setAdding] = useState(false);
  const [q, ask] = useState<{ line: Line; say: Say } | null>(null);
  if (!r.record) return null;
  const { of, agreed, claimed, mayAdd, lines } = r.record as { of: number | null; agreed: number; claimed: number; mayAdd: boolean; lines: Line[] };
  const them = r.part === 'owner' ? 'the tenants' : 'the owner', open = (of ?? 0) - agreed - claimed;
  const answer = (line: Line, say: Say, note = '') => void step('line', { id: line.id, say, ...(note && { note }) }, say === 'yes' ? 'You said yes.' : say === 'no' ? 'You said no. They see your words here.' : say === 'keep' ? 'It stays on the list.' : line.mine && line.state === 'agreed' ? `Struck out once ${them} agree${them === 'the owner' ? 's' : ''}.` : 'Struck out. It stays readable.');
  const table = (title: string, list: Line[]) => list.length > 0 && (
    <Table acts caption={title} columns={[title, 'State', '']} rows={list.map((l) => {
      const what = `${inr(l.amount)} ${KIND[l.what] ?? l.what}, ${day(l.on)}`;
      return { key: l.id, cells: [
        <>{l.state === 'struck' ? <s class="eml-soft">{what}</s> : what}<span class="eml-hint">{PAID_BY.find(([k]) => k === l.by)?.[1]}{l.ref && `, ${l.ref}`}</span>{l.note && <span class="eml-hint">{l.note}</span>}
          <span class="eml-hint">Written by {l.who ?? 'somebody'}{l.at && `, ${dayAt(l.at)}`}</span>
          {l.marks.map((k, i) => <span class="eml-hint" key={i}>{k.who ?? 'Somebody'} {markWords(k)}{k.note ? `: “${k.note}”` : ''}</span>)}</>,
        stateWords(l, them),
        l.can.length > 0 && <div class="eml-row end">{l.can.map((say) => <Button key={say} size="sm" disabled={!!busy} onClick={() => (say === 'yes' ? answer(l, say) : ask({ line: l, say }))}>{LABEL[say]}<span class="eml-sr">: {inr(l.amount)}, {day(l.on)}</span></Button>)}</div>] };
    })} />
  );
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">Deposit and payments</h2>
      <p class="eml-soft">{lines.length ? 'Both sides write here, and each payment waits for the other side’s yes. Nothing can be deleted: a mistake is struck out and stays readable.' : `Was something paid already, like a token? Write it down with its transaction ID. ${them === 'the owner' ? 'The owner sees it here and says' : 'The tenants see it here and say'} yes or no.`}</p>
      {(agreed > 0 || claimed > 0) && <Facts rows={[['Deposit, agreed by both sides', of ? `${inr(agreed)} of ${inr(of)}` : inr(agreed)], ['Deposit, not agreed yet', claimed > 0 && inr(claimed)], ['Deposit, not paid or not on this list', open > 0 && inr(open)]]} />}
      {table('Deposit', lines.filter((l) => l.what === 'deposit'))}
      {table('Rent and other payments', lines.filter((l) => l.what !== 'deposit'))}
      {mayAdd && (adding ? <AddPayment id={r.id} onClose={() => setAdding(false)} onSaved={reload} />
        : <div><Button size="sm" icon="plus" onClick={() => setAdding(true)}>Add a payment</Button></div>)}
      {r.status === 'reading' && r.part === 'owner' && <p class="eml-hint">The draft names what was paid of the deposit. If that changes, the tenants read it again.</p>}
      {q && <AskWhy {...q} them={them} onClose={() => ask(null)} onSend={(note) => (ask(null), answer(q.line, q.say, note))} />}</section>
  );
}

function AskWhy({ line: l, say, them, onClose, onSend }: { line: Line; say: Say; them: string; onClose: () => void; onSend: (note: string) => void }) {
  const sum = `${inr(l.amount)}, ${day(l.on)}`, They = them === 'the owner' ? 'The owner sees' : 'The tenants see';
  if (say === 'no') return <NoteDialog title="What is wrong with it?" text={`${sum}. ${They} your words. The payment stays on the list, marked as not agreed.`} label="What is wrong" empty="Write a line first." action="Say no" onClose={onClose} onSend={onSend} />;
  if (say === 'keep') return <NoteDialog title="Keep it on the list?" text={`${sum}. ${They} that you stand by it.`} label="A line for them" empty="" optional action="Keep it" onClose={onClose} onSend={onSend} />;
  const text = !l.mine ? 'It does not count any more, and stays readable. This cannot be taken back.' : l.state === 'agreed' ? `Both sides agreed on this one, so it counts until ${them} say${them === 'the owner' ? 's' : ''} yes.` : 'It does not count any more, and both sides can still read it. This cannot be taken back.';
  return <NoteDialog title={`Strike out ${inr(l.amount)}?`} text={text} label={l.mine ? 'Why' : 'A line for them'} empty="Write a line first." optional={!l.mine} action="Strike it out" onClose={onClose} onSend={onSend} />;
}

function AddPayment({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [f, setF] = useState(EMPTY);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const text = (k: keyof typeof EMPTY) => ({ value: f[k], onValue: (v: string) => setF({ ...f, [k]: v }), error: wrong[k] });
  const save = async (e: Event) => {
    e.preventDefault(); setErr('');
    const empty = { ...(!Number(f.amount) && { amount: 'An amount above zero.' }), ...(!f.on && { on: 'Pick a day.' }) } as Record<string, string>;
    setWrong(empty);
    if (Object.keys(empty).length) return;
    setBusy(true);
    try {
      await api('POST', `/api/rentals/${id}/pay`, { what: f.what, amount: Number(f.amount), on: f.on, by: f.by, ...(f.ref.trim() && { ref: f.ref }), ...(f.note.trim() && { note: f.note }) });
      await onSaved();
      onClose();
    } catch (x: any) { const w = wrongFields(x); setWrong(w); if (!Object.keys(w).length) setErr(x.message); setBusy(false); }
  };
  return (
    <form class="eml-stack" onSubmit={save} noValidate>{err && <Notice tone="wrong" title="Not saved yet">{err}</Notice>}
      <div class="eml-form"><SelectField label="Paid for" options={PAID_FOR} {...text('what')} /><MoneyField label="Amount" {...text('amount')} /><TextField label="Paid on" type="date" {...text('on')} /><SelectField label="Paid by" options={PAID_BY} {...text('by')} />
        <TextField label="Transaction ID" note="Optional" hint="As on the receipt" autocomplete="off" {...text('ref')} /><TextField label="Note" note="Optional" hint="Who paid it, or with which app" autocomplete="off" {...text('note')} /></div>
      <div class="eml-row"><Button disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>Save the payment</Button></div></form>
  );
}

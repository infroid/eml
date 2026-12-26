import { useState } from 'preact/hooks';
import { inr } from '../../design/html';
import { api } from './api';
import { Button, MoneyField, Notice, SelectField, Table, TextField } from './ui';
import { PAID_BY, PAID_FOR, day, wrongFields } from './words';

export interface Payment { id: string; what: string; amount: number; on: string; by: string; ref?: string; note?: string }
const said = (options: [string, string][], k: string) => options.find(([x]) => x === k)?.[1] ?? k;
const EMPTY = { what: 'deposit', amount: '', on: '', by: 'upi', ref: '', note: '' };

/** What was paid under a registered agreement. The owner writes it down, the tenants see the same list. */
export function Payments({ id, payments, deposit, owner, onChange }: { id: string; payments: Payment[]; deposit: number; owner: boolean; onChange: () => Promise<unknown> }) {
  const [f, setF] = useState<typeof EMPTY | null>(null);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState('');
  const run = async (what: string, body: unknown) => {
    setBusy(what); setErr(''); setWrong({}); setSure('');
    try { await api('POST', `/api/rentals/${id}/${what}`, body); await onChange(); return true; } catch (e: any) { const w = wrongFields(e); setWrong(w); if (!Object.keys(w).length) setErr(e.message); return false; } finally { setBusy(''); }
  };
  const save = async (e: Event) => {
    e.preventDefault();
    if (!f) return;
    const empty = { ...(!Number(f.amount) && { amount: 'An amount above zero.' }), ...(!f.on && { on: 'Pick a day.' }) } as Record<string, string>;
    if (Object.keys(empty).length) return setWrong(empty);
    if (await run('pay', { what: f.what, amount: Number(f.amount), on: f.on, by: f.by, ...(f.ref.trim() && { ref: f.ref }), ...(f.note.trim() && { note: f.note }) })) setF(null);
  };
  const text = (k: keyof typeof EMPTY) => ({ value: f![k], onValue: (v: string) => setF({ ...f!, [k]: v }), error: wrong[k] });
  const paid = payments.filter((p) => p.what === 'deposit').reduce((n, p) => n + p.amount, 0);
  if (!payments.length && !owner) return null;
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">Payments</h2>
      {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      <p class="eml-soft">{!payments.length ? 'Write down what was paid, with the transaction ID. Your tenants see the same list.' : deposit > 0 && (paid ? `${inr(paid)} of the ${inr(deposit)} deposit is on this list.` : `The ${inr(deposit)} deposit is not on this list yet.`)}</p>
      {payments.length > 0 && <Table acts caption="Payments" columns={['Payment', 'Amount', ...(owner ? [''] : [])]} rows={payments.map((p) => ({ key: p.id, cells: [
        <>{said(PAID_FOR, p.what)}, {day(p.on)}<span class="eml-hint">{said(PAID_BY, p.by)}{p.ref && `, ${p.ref}`}</span>{p.note && <span class="eml-hint">{p.note}</span>}</>, inr(p.amount),
        ...(owner ? [sure === p.id ? <Button size="sm" disabled={!!busy} onClick={() => void run('unpay', { id: p.id })}>Yes, delete it</Button> : <Button size="sm" disabled={!!busy} onClick={() => setSure(p.id)}>Delete<span class="eml-sr"> {inr(p.amount)}, {day(p.on)}</span></Button>] : [])] }))} />}
      {owner && !f && <div><Button size="sm" icon="plus" onClick={() => (setF(EMPTY), setWrong({}))}>Add a payment</Button></div>}
      {f && <form class="eml-stack" onSubmit={save} noValidate><div class="eml-form"><SelectField label="Paid for" options={PAID_FOR} {...text('what')} /><MoneyField label="Amount" {...text('amount')} /><TextField label="Paid on" type="date" {...text('on')} /><SelectField label="Paid by" options={PAID_BY} {...text('by')} />
        <TextField label="Transaction ID" note="Optional" hint="As on the receipt" autocomplete="off" {...text('ref')} /><TextField label="Note" note="Optional" hint="Who paid it, or with which app" autocomplete="off" {...text('note')} /></div>
        <div class="eml-row"><Button disabled={!!busy} onClick={() => setF(null)}>Cancel</Button><Button type="submit" busy={busy === 'pay'} disabled={!!busy}>Save the payment</Button></div></form>}</section>
  );
}

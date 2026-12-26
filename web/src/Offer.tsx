import { useState } from 'preact/hooks';
import type { Offer } from '../../worker/src/services/fees';
import { api } from './api';
import { Button, Checkbox, Dialog, MoneyField, TextField } from './ui';

const typed = (n: number | null) => (n == null ? '' : String(n));
const amount = (s: string) => (s === '' ? null : Number(s));

/** What a partner broker does and asks for, written down by an admin as the broker said it. */
export function OfferDialog({ person, onClose, onSaved }: { person: { id: string; name: string | null; email: string; offer: Offer }; onClose: () => void; onSaved: () => void }) {
  const o = person.offer;
  const [f, setF] = useState({ registers: o.registers, police: o.police, registration: typed(o.fees.registration), policeFee: typed(o.fees.police), both: typed(o.fees.both), charges: o.charges, includes: o.includes ?? '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const put = (k: keyof typeof f) => (v: any) => setF({ ...f, [k]: v });
  const save = async () => {
    if (!f.registers && !f.police) return setErr('Pick at least one service.');
    setBusy(true); setErr('');
    try {
      await api('PUT', `/api/admin/users/${person.id}/offer`, { registers: f.registers, police: f.police, fees: { registration: amount(f.registration), police: amount(f.policeFee), both: amount(f.both) }, charges: f.charges, includes: f.includes.trim() || null });
      onSaved();
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  return (
    <Dialog title={`Services and fees of ${person.name || person.email}`} onClose={onClose} actions={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} onClick={() => void save()}>Save</Button></>}>
      <p class="eml-soft">As they told you. Leave a fee empty if you do not know it. An agreement that is running keeps the fee its owner saw.</p>
      <Checkbox label="Registers agreements" checked={f.registers} onValue={put('registers')} />
      {f.registers && <MoneyField label="Fee for the registration" note="Optional" value={f.registration} onValue={put('registration')} />}
      <Checkbox label="Does the police verification" checked={f.police} onValue={put('police')} />
      {f.police && <MoneyField label="Fee for the police verification" note="Optional" value={f.policeFee} onValue={put('policeFee')} />}
      {f.registers && f.police && <MoneyField label="One fee for both" note="Optional" hint="When the same person does both." value={f.both} onValue={put('both')} />}
      {f.registers && <Checkbox label="Stamp duty and the state’s charges are in the fee" checked={f.charges} onValue={put('charges')} />}
      <TextField label="What else the fee includes" note="Optional" multiline maxLength={200} placeholder="A visit for the fingerprint of an owner in another city." value={f.includes} onValue={put('includes')} />
      {err && <p class="eml-error" role="alert">{err}</p>}
    </Dialog>
  );
}

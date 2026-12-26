// The parts of an agreement that come in rows: who else is on the owner's side, the witnesses.
import type { ComponentChildren } from 'preact';
import { AddressFields, GENDERS } from './Details';
import { Button, Checkbox, Choice, NumberField, TextField } from './ui';

type F = Record<string, any>;
interface Props { rows: F[]; onRows: (rows: F[]) => void; wrong: F }
/** One ruled block for each row, with its own fields and a way to take it off again. */
function Rows({ rows, onRows, max, one, add, blank, children }: { rows: F[]; onRows: (rows: F[]) => void; max: number; one: (row: F, i: number) => string; add: ComponentChildren; blank: F; children: (row: F, put: (part: F) => void, i: number) => ComponentChildren }) {
  return (
    <div class="eml-rows">{rows.map((row, i) => (
      <fieldset key={i}><legend>{one(row, i)}</legend>{children(row, (part) => onRows(rows.map((x, n) => (n === i ? { ...x, ...part } : x))), i)}
        <div><Button size="sm" icon="trash" onClick={() => onRows(rows.filter((_, n) => n !== i))}>Take it off<span class="eml-sr">: {one(row, i)}</span></Button></div></fieldset>))}
      {rows.length < max && <div><Button size="sm" icon="plus" onClick={() => onRows([...rows, blank])}>{add}</Button></div>}</div>
  );
}
const fieldsOf = (row: F, put: (part: F) => void, wrong: F, at: string) => (k: string) => ({ value: row[k] ?? '', onValue: (v: string) => put({ [k]: v }), error: wrong[`${at}.${k}`] });

/** Joint owners, and the person who signs for the owner. */
export const OwnersSide = ({ rows, onRows, wrong }: Props) => (
  <Rows rows={rows} onRows={onRows} max={4} one={(r, i) => r.name || (r.as === 'attorney' ? 'Who signs for you' : `Joint owner ${i + 1}`)} add={rows.length ? 'Add another person' : 'Add a joint owner, or who signs for you'} blank={{ as: 'owner', home: {} }}>{(row, put, i) => {
    const at = `side.${i}`, f = fieldsOf(row, put, wrong, at);
    return (
      <><Choice label="This person" options={[['owner', 'Owns the home with me'], ['attorney', 'Signs for me']]} value={row.as} onValue={(as) => put({ as })} />
        {row.as === 'attorney' && <TextField label="Power of attorney" hint="Its registration number, date and office" {...f('deed')} />}
        <div class="eml-form"><TextField label="Full name" autocomplete="off" {...f('name')} /><NumberField label="Age" maxLength={3} {...f('age')} /></div>
        <Choice label="Gender" options={GENDERS} value={row.gender ?? ''} onValue={(gender) => put({ gender })} />
        <div class="eml-form"><TextField label="Mobile number linked to Aadhaar" type="tel" inputMode="tel" autocomplete="off" placeholder="9800000000" {...f('phone')} />{!row.noPan && <TextField label="PAN" autocomplete="off" maxLength={10} placeholder="ABCDE1234F" {...f('pan')} />}</div>
        <Checkbox label="This person has no PAN" checked={!!row.noPan} onValue={(noPan) => put({ noPan })} />
        <AddressFields at={`${at}.home`} value={row.home ?? {}} wrong={wrong} onValue={(home) => put({ home })} /></>
    );
  }}</Rows>
);

export const Witnesses = ({ rows, onRows, wrong }: Props) => (
  <Rows rows={rows} onRows={onRows} max={2} one={(r, i) => r.name || `Witness ${i + 1}`} add={rows.length ? 'Add the second witness' : 'Add a witness'} blank={{ name: '', address: '' }}>{(row, put, i) => {
    const f = fieldsOf(row, put, wrong, `witnesses.${i}`);
    return <div class="eml-form"><TextField label="Full name" autocomplete="off" {...f('name')} /><TextField label="Address" autocomplete="off" {...f('address')} /></div>;
  }}</Rows>
);

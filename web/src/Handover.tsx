// How the home was handed over: a record of the first day and one of the last, written by both sides, with the photos of each
// (worker/src/services/exit.ts and proofs.ts). The last day stands beside the first, because that is the question then.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { plural } from '../../design/html';
import { Other, other, todayIn, verb } from './Leaving';
import { api, shrink } from './api';
import { Button, Facts, Icon, More, Notice, Table, TextField } from './ui';
import { day, dayAt } from './words';

type Kind = 'in' | 'out';
interface Meter { name: string; reading: string }
interface Facts3 { on: string; keys?: string; meters: Meter[] }
interface Rec extends Facts3 { notes: { owner?: string; tenant?: string }; before?: Facts3; mine: boolean; who: string | null; seen: string; agreedAt: string | null; agreedWho: string | null; waits: boolean }
export interface Proof { id: string; about: string; side: 'owner' | 'tenant'; who: string | null; type: string; at: string; mine: boolean; removed: string | null }
interface Props { r: any; busy: string; step: (step: string, body?: unknown, said?: string) => Promise<any>; reload: () => Promise<unknown> }

const DAY = { in: 'first', out: 'last' };
const MAX_PHOTOS = 12;

/** A button that takes files: photos made small first, and a PDF as it is. */
export function AddFiles({ id, about, label, pdf, disabled, onDone, onError }: { id: string; about: string; label: ComponentChildren; pdf?: boolean; disabled?: boolean; onDone: () => Promise<unknown>; onError: (m: string) => void }) {
  const [at, setAt] = useState('');
  const add = async (files: File[]) => {
    onError('');
    try {
      for (const [i, f] of files.entries()) {
        setAt(files.length > 1 ? `Adding ${i + 1} of ${files.length}` : 'Adding');
        const isPdf = pdf && f.type === 'application/pdf';
        const blob = isPdf ? f : await shrink(f).catch(() => { throw new Error(`We could not read ${f.name}. Use a JPEG, PNG or WebP photo${pdf ? ', or a PDF' : ''}.`); });
        if (blob.size > 2 * 1024 * 1024) throw new Error(`${f.name} is over 2 MB. Save a smaller copy and try again.`);
        await api('POST', `/api/rentals/${id}/proofs?about=${encodeURIComponent(about)}`, undefined, blob);
      }
    } catch (e: any) { onError(e.message); } finally { await onDone().catch(() => {}); setAt(''); }
  };
  const off = !!at || disabled;
  return (
    <label class={`eml-btn eml-btn-sm eml-file${off ? ' off' : ''}`}>{at ? <span role="status">{at}</span> : <><Icon name="plus" size={18} /><span>{label}</span></>}
      <input type="file" multiple={!pdf} accept={pdf ? 'image/*,application/pdf' : 'image/*'} disabled={off} onChange={(e) => { const el = e.currentTarget, files = [...(el.files ?? [])]; el.value = ''; if (files.length) void add(files); }} /></label>
  );
}

/** Everybody's photos of one day, with who added each. Whoever added one can take it out until both sides agree. */
function Photos({ r, kind, open, reload }: { r: any; kind: Kind; open: boolean; reload: () => Promise<unknown> }) {
  const [err, setErr] = useState('');
  const [sure, setSure] = useState('');
  const all: Proof[] = r.exit.proofs.filter((p: Proof) => p.about === kind), here = all.filter((p) => !p.removed), gone = all.length - here.length;
  const mine = here.filter((p) => p.mine).length;
  const remove = (p: Proof) => { setSure(''); setErr(''); void api('DELETE', `/api/rentals/${r.id}/proofs/${p.id}`).then(reload).catch((e) => setErr(e.message)); };
  if (!open && !all.length) return null;
  return (
    <div class="eml-stack tight">{err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      {here.length > 0 && <ul class="eml-shots small">{here.map((p, i) => { const alt = `Photo ${i + 1} of the ${DAY[kind]} day, by ${p.who ?? 'somebody'}`; return (
        <li class="eml-shot" key={p.id}><a class="eml-photo" href={`/api/rentals/${r.id}/proofs/${p.id}`} target="_blank" rel="noopener"><img src={`/api/rentals/${r.id}/proofs/${p.id}`} alt={alt} loading="lazy" /></a><span class="eml-hint">{p.who ?? 'Somebody'}, {dayAt(p.at)}</span>
          {open && p.mine && (sure === p.id ? <Button size="sm" onClick={() => remove(p)}>Yes, delete it</Button> : <Button size="sm" onClick={() => setSure(p.id)}>Delete<span class="eml-sr"> photo {i + 1}</span></Button>)}</li>); })}</ul>}
      {gone > 0 && <p class="eml-hint">{plural(gone, 'photo was', 'photos were')} taken out again by whoever added {gone === 1 ? 'it' : 'them'}.</p>}
      {open && <div class="eml-row wide"><AddFiles id={r.id} about={kind} label="Add photos" disabled={mine >= MAX_PHOTOS} onDone={reload} onError={setErr} /><span class="eml-hint">{mine} of {MAX_PHOTOS} from your side. Every room, every mark, and the meters.</span></div>}</div>
  );
}

const readings = (f?: Facts3 | null) => (f?.meters ?? []).map((m) => `${m.name} ${m.reading}`).join(', ');
/** Three narrow columns on a phone. */
const short = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Both days side by side. A meter or a line that only one of them has shows as an empty place in the other. */
function Compare({ first, last }: { first: Rec; last: Rec }) {
  const names = [...new Set([...first.meters, ...last.meters].map((m) => m.name))], of = (f: Rec, name: string) => f.meters.find((m) => m.name === name)?.reading ?? 'Not written down';
  return <Table caption="The first day and the last day" columns={['What', 'First day', 'Last day']} rows={[
    { key: 'on', cells: ['Day', short(first.on), short(last.on)] }, { key: 'keys', cells: ['Keys and cards', first.keys ?? 'Not written down', last.keys ?? 'Not written down'] },
    ...names.map((name) => ({ key: `m-${name}`, cells: [name, of(first, name), of(last, name)] })),
  ]} />;
}
const Notes = ({ r, rec }: { r: any; rec: Rec }) => <>{(['owner', 'tenant'] as const).map((side) => rec.notes[side] && <div key={side}><h3 class="eml-subheading">{side === 'owner' ? (r.part === 'owner' ? 'What you say' : 'What the owner says') : 'What the tenants say'}</h3><p class="eml-copy eml-words">{rec.notes[side]}</p></div>)}</>;

function RecordForm({ r, kind, rec, first, busy, step, onClose }: Omit<Props, 'reload'> & { kind: Kind; rec: Rec | null; first: Rec | null; onClose: () => void }) {
  const start: Facts3 = rec ?? { on: kind === 'in' ? r.exit.start : todayIn(), keys: kind === 'out' ? first?.keys : '', meters: first?.meters.map((m) => ({ name: m.name, reading: '' })) ?? [{ name: 'Electricity', reading: '' }, { name: 'Gas', reading: '' }] };
  const [f, setF] = useState({ on: start.on, keys: start.keys ?? '', note: rec?.notes[r.part as 'owner' | 'tenant'] ?? '', meters: start.meters });
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const meter = (i: number, to: Partial<Meter>) => setF({ ...f, meters: f.meters.map((m, n) => (n === i ? { ...m, ...to } : m)) });
  const save = async (e: Event) => {
    e.preventDefault();
    const bad = !f.on ? 'Pick a day.' : f.on > todayIn() ? 'This day is still to come.' : '';
    setWrong(bad ? { on: bad } : {});
    if (bad) return;
    const meters = f.meters.filter((m) => m.name.trim() && m.reading.trim());
    if (await step('handover', { kind, on: f.on, meters, keys: f.keys.trim(), note: f.note.trim(), seen: rec?.seen ?? null }, `Saved. ${Other(r)} ${verb(r, 'see')} it and ${verb(r, 'say')} yes, or ${verb(r, 'change')} it.`)) onClose();
  };
  return (
    <form class="eml-stack" onSubmit={save} noValidate>
      <div class="eml-form"><TextField label={kind === 'in' ? 'The home was handed over on' : 'The home was handed back on'} type="date" value={f.on} onValue={(on) => setF({ ...f, on })} error={wrong.on} /><TextField label="Keys and cards" note="Optional" hint="How many, and for what" maxLength={200} value={f.keys} onValue={(keys) => setF({ ...f, keys })} /></div>
      <fieldset class="eml-stack tight"><legend class="eml-subheading">Meter readings</legend>
        {f.meters.map((m, i) => <div class="eml-form pair" key={i}><TextField label="Meter" maxLength={40} value={m.name} onValue={(name) => meter(i, { name })} /><TextField label="Reading" maxLength={40} inputMode="decimal" autocomplete="off" value={m.reading} onValue={(reading) => meter(i, { reading })} /></div>)}
        {f.meters.length < 8 && <div><Button size="sm" icon="plus" onClick={() => setF({ ...f, meters: [...f.meters, { name: '', reading: '' }] })}>Another meter</Button></div>}</fieldset>
      <TextField label="How the home was, in your words" note="Optional" hint={`Room by room: what was broken, marked or missing. ${Other(r)} ${verb(r, 'write')} their own words.`} multiline maxLength={1500} value={f.note} onValue={(note) => setF({ ...f, note })} />
      <div class="eml-row"><Button disabled={!!busy} onClick={onClose}>Cancel</Button><Button type="submit" busy={busy === 'handover'}>Save the record</Button></div></form>
  );
}

/** One record: what it says, who stands behind it, and what this person can do with it. */
function Record({ r, kind, busy, step, reload }: Props & { kind: Kind }) {
  const x = r.exit, rec: Rec | null = x.handover[kind], first: Rec | null = kind === 'out' ? x.handover.in : null;
  const [edit, setEdit] = useState(false);
  const open = !x.ended && !rec?.agreedAt;
  if (edit && open) return <RecordForm r={r} kind={kind} rec={rec} first={first} busy={busy} step={step} onClose={() => setEdit(false)} />;
  const change = <Button size="sm" disabled={!!busy} onClick={() => setEdit(true)}>{rec ? (rec.mine ? 'Change it' : 'Change it or add my words') : 'Write it down'}</Button>;
  if (!rec) return <>{open && <div>{change}</div>}<Photos r={r} kind={kind} open={open} reload={reload} /></>;
  return (
    <>{rec.waits && <div class="eml-still"><div><h3 class="eml-subheading">{rec.who ?? Other(r)} wrote this down. Is it right?</h3><p>{rec.before ? `Before, it said: ${[day(rec.before.on), rec.before.keys, readings(rec.before)].filter(Boolean).join('; ')}. ` : ''}Your yes covers the photos too. After it nobody can change this record.</p></div>
        <div class="eml-row">{change}<Button variant="primary" busy={busy === 'handoverYes'} disabled={!!busy} onClick={() => void step('handoverYes', { kind, seen: rec.seen }, 'Both sides agree. The record stays as it is.')}>Yes, it is right</Button></div></div>}
      {first ? <Compare first={first} last={rec} /> : <Facts rows={[['Day', day(rec.on)], ['Keys and cards', rec.keys], ...rec.meters.map((m): [string, string] => [m.name, m.reading])]} />}
      <Notes r={r} rec={rec} />
      {!rec.waits && <p class="eml-soft">{rec.agreedAt ? `Both sides agree on this. ${rec.agreedWho ?? 'Somebody'} said yes on ${dayAt(rec.agreedAt)}.` : x.ended ? 'The other side never said yes to this record.' : `Waits for ${other(r)} to say yes.`}</p>}
      <Photos r={r} kind={kind} open={open} reload={reload} />
      {open && !rec.waits && <div>{change}</div>}</>
  );
}

const Items = ({ items }: { items: string[] }) => (items.length ? <More title={`What the agreement says is in the home, ${items.length}`}><ul class="eml-list">{items.map((i) => <li key={i}>{i}</li>)}</ul></More> : null);

/** While they live there: the record of the first day. Once somebody leaves: the last day, beside the first. */
export function Handover(p: Props) {
  const x = p.r.exit, leaving = x.leaving || !!x.ended, first: Rec | null = x.handover.in;
  if (!leaving) return (
    <section class="eml-stack tight"><h2 class="eml-heading">How the home was on the first day</h2>
      {!first && <p class="eml-soft">Write down the keys, the meters and what was marked or broken, and add photos. When somebody leaves, you compare the home with this, so nobody has to remember.</p>}
      <Record {...p} kind="in" /><Items items={x.items} /></section>
  );
  if (x.ended && !x.handover.out && !first && !x.proofs.length) return null;
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">Handing back the home</h2>
      {!x.handover.out && !x.ended && <p class="eml-soft">Walk through the home together on the last day. Write down the keys and the meters, and take photos of every room. Normal wear from living there is not damage.{!first && ' There is no record of the first day, so photos from then help.'}</p>}
      {(!x.ended || x.handover.out) && <Record {...p} kind="out" />}<Items items={x.items} />
      {(first || !x.ended) && <More title={first ? 'The record of the first day' : 'Add how it was on the first day'}><div class="eml-stack tight"><Record {...p} kind="in" /></div></More>}</section>
  );
}

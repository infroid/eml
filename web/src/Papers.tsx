import { useState } from 'preact/hooks';
import { api } from './api';
import { Button, Icon, Notice, Table } from './ui';
import { PAPERS } from './words';

export interface Paper { id: string; kind: string; name: string; bytes: number; mine: boolean }
const MAX_BYTES = 4 * 1024 * 1024;
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

function FileButton({ label, busy, disabled, onFile }: { label: string; busy: boolean; disabled: boolean; onFile: (f: File) => void }) {
  return (
    <label class={`eml-btn eml-btn-sm eml-file${disabled ? ' off' : ''}`}>{busy ? 'Adding' : <><Icon name="plus" size={18} /><span>Add PDF<span class="eml-sr">: {label}</span></span></>}
      <input type="file" accept="application/pdf,.pdf" disabled={disabled} onChange={(e) => { const el = e.currentTarget, f = el.files?.[0]; el.value = ''; if (f) onFile(f); }} /></label>
  );
}

/** The papers of one agreement: a row for each kind, with what is there and a way to add what is not. `only`: the one kind this person has to do with. */
export function Papers({ id, papers, mayAdd, owner, only, onChange }: { id: string; papers: Paper[]; mayAdd: boolean; owner?: boolean; only?: string; onChange: () => Promise<unknown> }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [sure, setSure] = useState('');
  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(what); setErr(''); setSure('');
    try { await fn(); await onChange(); } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  };
  const add = (kind: string) => (f: File) => {
    if (f.type && f.type !== 'application/pdf') return setErr(`${f.name} is not a PDF.`);
    if (f.size > MAX_BYTES) return setErr(`${f.name} is over 4 MB. Save a smaller copy and try again.`);
    void run(kind, () => api('POST', `/api/rentals/${id}/papers?${new URLSearchParams({ kind, name: f.name })}`, undefined, f));
  };
  const there = papers.map((p) => ({ key: p.id, cells: [
    <>{PAPERS.find(([k]) => k === p.kind)?.[1] ?? 'Paper'}<span class="eml-hint">{p.name}, {size(p.bytes)}</span></>,
    <div class="eml-row end"><Button size="sm" href={`/api/rentals/${id}/papers/${p.id}`} target="_blank">Open<span class="eml-sr"> {p.name}</span></Button>
      {mayAdd && (owner || p.mine) && (sure === p.id ? <Button size="sm" disabled={!!busy} onClick={() => void run(p.id, () => api('DELETE', `/api/rentals/${id}/papers/${p.id}`))}>Yes, delete it</Button> : <Button size="sm" disabled={!!busy} onClick={() => setSure(p.id)}>Delete</Button>)}</div>] }));
  const missing = mayAdd ? PAPERS.filter(([k]) => (!only || k === only) && (k === 'other' || !papers.some((p) => p.kind === k))).map(([k, label]) => ({ key: k, cells: [
    <span class="eml-soft">{label}</span>, <FileButton label={label} busy={busy === k} disabled={!!busy} onFile={add(k)} />] })) : [];
  return (
    <div class="eml-stack tight">{err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      {there.length + missing.length ? <Table acts caption="Papers" columns={['Paper', '']} rows={[...there, ...missing]} /> : <p class="eml-soft">No papers here yet.</p>}
      <p class="eml-hint">{mayAdd ? 'PDF files up to 4 MB. ' : ''}{only ? 'Once you are done, only the owner and the tenants can open it.' : mayAdd && !owner ? 'Once it is registered, only the owner and the tenants can open them.' : 'Encrypted. Only the owner and the tenants of this home can open them.'}</p></div>
  );
}

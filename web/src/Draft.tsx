import type { Costs as Sums, Draft as Words, SheetPart } from '../../worker/src/services/draft';
import { inr } from '../../design/html';
import { Button, Facts } from './ui';

/** What it costs to register, as far as it can be known before the state's form says so. `part`: a broker pays this out of their fee. */
export const Costs = ({ costs, part }: { costs: Sums; part?: boolean }) => (
  <div><Facts rows={[...costs.rows.map(([what, n]): [string, string] => [what, inr(n)]), ...(costs.rows.length > 1 ? [[part ? 'Together, in the fee' : 'Together', inr(costs.total)] as [string, string]] : [])]} />
    <p class="eml-hint eml-gap">Our estimate from the rules of December 2026. The state’s office has the last word.</p></div>
);

/** The draft as people read it, and the only part of the page that is printed. `final` is the copy that people sign on paper. */
export function Draft({ draft: d, final = false }: { draft: Words; final?: boolean }) {
  const paper = d.sign === 'paper';
  return (
    <section class="eml-draft"><div class="eml-head"><h2 class="eml-heading">{final ? 'The agreement to sign' : 'The draft'}</h2><Button icon="page" onClick={() => window.print()}>Print or save as PDF</Button></div>
      <article class="eml-paper" aria-label={final ? 'The agreement' : 'Draft of the agreement'}>
        {!final && <p class="mark">Draft. Not signed and not registered.</p>}
        <h3 class="eml-heading">{d.title}</h3>
        <p>Made at {d.place} between:</p>
        <div><b>{d.names.owner}</b> (the owner, called so also when there are several):<ol class="who">{d.owners.map((p) => <li key={p}>{p}</li>)}</ol></div>
        <div><b>{d.names.tenants}</b> (the tenants, called so also when there is only one):<ol class="who">{d.tenants.map((p) => <li key={p}>{p}</li>)}</ol></div>
        <p>{d.recital}</p>
        <ol class="clauses">{d.clauses.map((c, i) => <li key={i}><b>{c.title}.</b> {c.text}{c.list && <ul class="eml-items">{c.list.map((x, n) => <li key={n}>{x}</li>)}</ul>}</li>)}</ol>
        <h3 class="eml-subheading">Schedule: the premises</h3>
        <Facts rows={d.schedule} />
        {final && <><h3 class="eml-subheading">Signatures</h3><ul class="signs">{d.signers.map(([name, as], i) => <li key={i}><b>{name || 'Name and address'}</b><span>{as}</span><span>Signature and date</span></li>)}</ul></>}
        {!final && <p class="eml-hint">{paper ? 'Nobody signs here. Once everybody agreed, these words are printed on stamp paper and signed in front of two witnesses.' : 'Nobody signs here. Each person signs on the state’s own website with their Aadhaar, and the state prints the final text.'} We are not lawyers. Ask one if a clause matters a lot to you.</p>}
      </article></section>
  );
}

/** Where the draft says something else than the listing did. */
export const Differences = ({ rows }: { rows: [string, string, string][] }) => (
  <section class="eml-stack tight"><div><h2 class="eml-heading">Different from the listing</h2><p class="eml-soft">Check that this is what you agreed on. Nothing is wrong if it is.</p></div>
    <Facts rows={rows.map(([what, listing, draft]): [string, string] => [what, `${draft} here, ${listing} in the listing`])} /></section>
);

const SHEETS = {
  online: ['What to type into the state’s form', 'In the order the form asks. Type nothing of this anywhere else, and keep no copy when you are done.'],
  paper: ['Every detail in one place', 'For the stamp paper, the Sub-Registrar and the offices named above. Keep no copy when you are done.'],
  police: ['What the police ask for', 'Type nothing of this anywhere else, and keep no copy when you are done.'],
};
export const SheetRows = ({ parts }: { parts: SheetPart[] }) => <div class="eml-columns">{parts.map((p) => <section key={p.title}><h3 class="eml-subheading">{p.title}</h3><Facts rows={p.rows} /></section>)}</div>;
/** Every detail that one job needs: registering the agreement on the state's site or on paper, or telling the police. */
export const FilingSheet = ({ parts, use }: { parts: SheetPart[]; use: keyof typeof SHEETS }) => (
  <section class="eml-stack"><div><h2 class="eml-heading">{SHEETS[use][0]}</h2><p class="eml-soft">{SHEETS[use][1]}</p></div><SheetRows parts={parts} /></section>
);

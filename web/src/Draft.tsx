import type { Draft as Words, SheetPart } from '../../worker/src/services/draft';
import { inr } from '../../design/html';
import { Button, Facts } from './ui';

const print = <Button icon="page" onClick={() => window.print()}>Print or save as PDF</Button>;

/** What it costs to register, as far as it can be known before the state's form says so. */
export const Costs = ({ costs }: { costs: Words['costs'] }) => (
  <div><Facts rows={[['Stamp duty', inr(costs.stampDuty)], ['Registration', inr(costs.registration)], ['Handling on the state’s site', inr(costs.handling)], ['Together', inr(costs.total)]]} />
    <p class="eml-hint eml-gap">Our estimate from the rules of December 2026. The state’s form shows the final amount.</p></div>
);

/** The draft as people read it, and the only part of the page that is printed. */
export function Draft({ draft: d }: { draft: Words }) {
  return (
    <section class="eml-draft"><div class="eml-head"><h2 class="eml-heading">The draft</h2>{print}</div>
      <article class="eml-paper" aria-label="Draft of the agreement">
        <p class="mark">Draft. Not signed and not registered.</p>
        <h3 class="eml-heading">{d.title}</h3>
        <p>Made at {d.place} between:</p>
        <p><b>The Licensor</b> (the owner): {d.licensor}</p>
        <div><b>The Licensees</b> (the tenants, called so also when there is only one):<ol class="who">{d.licensees.map((p) => <li key={p}>{p}</li>)}</ol></div>
        <p>{d.recital}</p>
        <ol class="clauses">{d.clauses.map((c, i) => <li key={i}><b>{c.title}.</b> {c.text}{c.list && <ul class="eml-items">{c.list.map((x) => <li key={x}>{x}</li>)}</ul>}</li>)}</ol>
        <h3 class="eml-subheading">Schedule: the premises</h3>
        <Facts rows={d.schedule} />
        <p class="eml-hint">Nobody signs here. Each person signs on the state’s own website with their Aadhaar, and the state prints the final text. We are not lawyers. Ask one if a clause matters a lot to you.</p>
      </article></section>
  );
}

/** Every field in the order of the state's form, for whoever types it in there. */
export const FilingSheet = ({ parts }: { parts: SheetPart[] }) => (
  <section class="eml-stack"><div><h2 class="eml-heading">What to type into the state’s form</h2><p class="eml-soft">In the order the form asks. Type nothing of this anywhere else, and keep no copy when you are done.</p></div>
    <div class="eml-columns">{parts.map((p) => <section key={p.title}><h3 class="eml-subheading">{p.title}</h3><Facts rows={p.rows} /></section>)}</div></section>
);

// The record of money between an owner and the tenants of one home: the deposit first, then rent and anything else.
// Both sides write and both see every line. Nothing here is ever changed or deleted. What happens to a line:
//
//   open ──yes──► agreed ──strike──► asked ──strike──► struck      the writer cannot take back alone what both agreed on
//    │                                 └────keep────► agreed
//    └───no──► refused ──keep──► differ                            both sides are shown, and nobody judges
//
// From open, refused and differ the writer strikes a line out alone, with a reason. From refused and differ a yes still settles it.
import { type Actor, type Env, HttpError } from '../env';
import { Answer, Payment, type Terms } from '../schemas';
import { now, today, uuid } from '../util';
import { seal, unseal } from './seal';

export type Side = 'owner' | 'tenant';
type Say = Answer['say'];
export type LineState = 'open' | 'agreed' | 'asked' | 'refused' | 'differ' | 'struck';
const NEXT: Record<LineState, Record<'writer' | 'other', Partial<Record<Say, LineState>>>> = {
  open: { writer: { strike: 'struck' }, other: { yes: 'agreed', no: 'refused' } },
  agreed: { writer: { strike: 'asked' }, other: {} },
  asked: { writer: {}, other: { keep: 'agreed', strike: 'struck' } },
  refused: { writer: { keep: 'differ', strike: 'struck' }, other: { yes: 'agreed' } },
  differ: { writer: { strike: 'struck' }, other: { yes: 'agreed' } },
  struck: { writer: {}, other: {} },
};
/** SQL for "this line waits for the side `side`". The same rule as `waits` below. */
export const WAITS_FOR = (side: string) => `((state IN ('open','asked') AND side != ${side}) OR (state = 'refused' AND side = ${side}))`;
const waits = (l: Line, side: Side) => (l.side === side ? l.state === 'refused' : l.state === 'open' || l.state === 'asked');

/** When new lines may be written: from the moment the owner has chosen somebody, because a token is often paid that day. */
export const WRITES = ['chosen', 'reading', 'filing', 'registered'];
/** Lines for each side. The other side cannot use up yours. */
export const MAX_LINES = 200;
/** How a line moves the deposit. Rent and other payments are kept here, and are no part of it. */
const DEPOSIT: Record<Payment['what'], number> = { deposit: 1, rent: 0, other: 0 };

interface Mark { say: Say; to: LineState; side: Side; who: string | null; note: string | null; at: string }
export interface Line extends Payment { id: string; side: Side; state: LineState; who: string | null; at: string | null; marks: Mark[] }
/** A payment as it was kept inside the terms, before there was a record. */
export type OldPayment = Payment & { id: string };
interface Deal { id: string; listing_id: string }

const ofLine = (rental: string, id: string) => `money:${rental}:${id}`, ofMark = (line: string) => `money-mark:${line}`;
const conflict = () => new HttpError(409, 'conflict', 'This changed in the meantime. Here is how it stands now.');

/**
 * Every line of a deal, the oldest day first. `old` are payments from inside the terms: what is not in the record yet is
 * copied into it under its own id, as written by the owner, so it can only ever land once. The terms keep their copy.
 */
export async function readLines(env: Env, deal: { id: string; ownerId: string }, old: OldPayment[] = []): Promise<Line[]> {
  const read = async () => (await env.DB.batch([
    env.DB.prepare('SELECT m.id, m.side, m.state, m.sealed, m.added_at, u.name FROM money_lines m JOIN users u ON u.id = m.added_by WHERE m.rental_id = ? ORDER BY m.added_at, m.id').bind(deal.id),
    env.DB.prepare('SELECT k.line_id, k.say, k.side, k.note, k.at, u.name FROM money_marks k JOIN money_lines m ON m.id = k.line_id JOIN users u ON u.id = k.by_id WHERE m.rental_id = ? ORDER BY k.id').bind(deal.id),
  ])).map((r) => r.results as any[]);
  let [rows, marks] = await read();
  const missing = old.filter((p) => !rows.some((r) => r.id === p.id));
  if (missing.length) {
    await env.DB.batch(await Promise.all(missing.map(async ({ id, ...p }) =>
      env.DB.prepare("INSERT OR IGNORE INTO money_lines (id, rental_id, side, sealed, added_by) VALUES (?, ?, 'owner', ?, ?)").bind(id, deal.id, await seal(env, p, ofLine(deal.id, id)), deal.ownerId))));
    [rows, marks] = await read();
  }
  const lines = await Promise.all(rows.map(async (r): Promise<Line> => {
    let at: LineState = 'open';
    const said = marks.filter((k) => k.line_id === r.id).map(async (k): Promise<Mark> => {
      const to = (at = NEXT[at][k.side === r.side ? 'writer' : 'other'][k.say as Say] ?? at);
      return { say: k.say, to, side: k.side, who: k.name, at: k.at, note: k.note && (await unseal<string>(env, k.note, ofMark(r.id))) };
    });
    return { ...(await unseal<Payment>(env, r.sealed, ofLine(deal.id, r.id))), id: r.id, side: r.side, state: r.state, who: r.name, at: r.added_at, marks: await Promise.all(said) };
  }));
  return lines.sort((x, y) => x.on.localeCompare(y.on));
}

/** What the draft may say about the deposit: payments the owner stands behind, and none that is disputed. */
export const paidBefore = (lines: Line[]): NonNullable<Terms['depositPaid']> =>
  lines.filter((l) => l.what === 'deposit' && (l.state === 'agreed' || l.state === 'asked' || (l.state === 'open' && l.side === 'owner'))).map(({ amount, on, by, ref }) => ({ amount, on, by, ...(ref ? { ref } : {}) }));

/** The record as one side sees it: the same lines for both, and what this side can say to each. */
export function recordFor(side: Side, lines: Line[], about: { of: number | null; status: string }) {
  const sum = (list: Line[]) => list.reduce((n, l) => n + DEPOSIT[l.what] * l.amount, 0);
  const both = (l: Line) => l.state === 'agreed' || l.state === 'asked';
  return {
    of: about.of, mayAdd: WRITES.includes(about.status),
    agreed: sum(lines.filter(both)), claimed: sum(lines.filter((l) => !both(l) && l.state !== 'struck')),
    lines: lines.map((l) => ({ ...l, mine: l.side === side, waits: waits(l, side), can: Object.keys(NEXT[l.state][l.side === side ? 'writer' : 'other']) as Say[] })),
  };
}

const logged = (env: Env, a: Actor, action: string, deal: Deal, line: string, say?: Say) =>
  env.DB.prepare('INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?,?,?,?,?,? WHERE changes() > 0').bind(now(), a.id, a.via, action, deal.listing_id, JSON.stringify({ rental: deal.id, line, say }));

export async function addLine(env: Env, actor: Actor, deal: Deal, side: Side, body: unknown, lines: Line[]) {
  const p = Payment.safeParse(body);
  if (!p.success) throw new HttpError(400, 'invalid_input', 'Something is not filled in right', p.error.issues);
  if (p.data.on > today()) throw new HttpError(400, 'invalid_input', 'This day is still to come. Write a payment down once it is made.');
  const same = (a?: string, b?: string) => !a || !b || a.toLowerCase() === b.toLowerCase();
  const twin = lines.find((l) => l.state !== 'struck' && l.what === p.data.what && l.amount === p.data.amount && l.on === p.data.on && same(l.ref, p.data.ref));
  if (twin) throw new HttpError(409, 'already', twin.side === side ? 'This payment is on the list already. If there were two of them, give each its transaction ID.' : 'The other side wrote this payment down already. Say yes to their line instead.');
  if (lines.filter((l) => l.side === side).length >= MAX_LINES) throw new HttpError(429, 'quota', `Up to ${MAX_LINES} payments from each side`);
  const id = uuid();
  const [res] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO money_lines (id, rental_id, side, sealed, added_by, added_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM rentals WHERE id = ?2 AND status IN (${WRITES.map((s) => `'${s}'`).join()}))`)
      .bind(id, deal.id, side, await seal(env, p.data, ofLine(deal.id, id)), actor.id, now()),
    logged(env, actor, 'rental:pay', deal, id),
  ]);
  if (!res.meta.changes) throw conflict();
}

export async function answerLine(env: Env, actor: Actor, deal: Deal, side: Side, body: unknown, lines: Line[]) {
  const a = Answer.safeParse(body);
  if (!a.success) throw new HttpError(400, 'invalid_input', 'Something is not filled in right', a.error.issues);
  const { id, say, note } = a.data, line = lines.find((l) => l.id === id);
  if (!line) throw new HttpError(404, 'not_found', 'This payment is not on the list');
  const to = NEXT[line.state][line.side === side ? 'writer' : 'other'][say];
  if (!to) throw conflict();
  if (!note && (say === 'no' || (say === 'strike' && line.side === side))) throw new HttpError(400, 'invalid_input', 'Say why, so that the other side understands it');
  // From exactly the state that was read: of two answers at once, one wins and the other person sees how it stands now.
  const [res] = await env.DB.batch([
    env.DB.prepare('UPDATE money_lines SET state = ? WHERE id = ? AND rental_id = ? AND state = ?').bind(to, id, deal.id, line.state),
    env.DB.prepare('INSERT INTO money_marks (line_id, say, side, by_id, note, at) SELECT ?, ?, ?, ?, ?, ? WHERE changes() > 0').bind(id, say, side, actor.id, note ? await seal(env, note, ofMark(id)) : null, now()),
    logged(env, actor, 'rental:line', deal, id, say),
  ]);
  if (!res.meta.changes) throw conflict();
}

/** A tenant who agrees to a draft agrees to the payments that stand in it. */
export async function agreeToPaid(env: Env, actor: Actor, deal: Deal, lines: Line[]) {
  for (const l of lines.filter((x) => x.what === 'deposit' && x.state === 'open' && x.side === 'owner'))
    await answerLine(env, actor, deal, 'tenant', { id: l.id, say: 'yes' }, lines).catch((e) => { if (e?.status !== 409) throw e; }); // another tenant was faster
}

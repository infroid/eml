// How a stay ends, step by step. The days and sums are worked out in leave.ts, the money is written down in deposit.ts.
//
//   last day ──► home handed back ──► deposit settled ──► over
//   a notice,    the record `out`     deductions and      both sides say so, or one
//   and a yes    next to `in`         refunds, agreed     once nothing is left to agree on
//
// The owner and the tenants write in the same places and see the same, and one tenant speaks for all of them. A partner broker,
// an admin and an AI see none of it. Every step here goes through `move` in rentals.ts, so two people cannot both win.
import type { z } from 'zod';
import { type Actor, type Env, HttpError } from '../env';
import { Handover, LeaveFacts, Notice, NoticeAnswer, type Terms } from '../schemas';
import { now, today, uuid } from '../util';
import { type Line, type Side, heightOf } from './deposit';
import { type Parties, type Rules, accountOf, noticeMail, plusDays, refundOf, rulesOf, standing } from './leave';
import { seal, unseal } from './seal';

export type Kind = 'in' | 'out';
export const inTerms = (id: string) => `terms:${id}`;
const ofNotice = (id: string) => `notice:${id}`, ofHandover = (rental: string, kind: string) => `handover:${rental}:${kind}`;
const MAX_NOTICES = 20;
/** The owner's number stays with the tenants this long after the last day, when nobody says that it is over. */
export const CONTACT_DAYS = 90;

interface NoticeRow { id: string; side: Side; last_day: string; why: string | null; at: string; state: 'open' | 'yes' | 'no' | 'back'; answer_note: string | null; answered_at: string | null; who: string | null; answer_who: string | null }
type Facts = Pick<Handover, 'on' | 'keys' | 'meters'>;
/** `before`: what the other side had written, when the last save changed it. */
interface Written extends Facts { notes: Partial<Record<Side, string>>; before?: Facts }
interface HandoverRow { kind: Kind; sealed: string; side: Side; saved_at: string; agreed_at: string | null; who: string | null; agreed_who: string | null }
interface ProofRow { id: string; about: string; side: Side; type: string; added_by: string; created_at: string; removed_at: string | null; who: string | null }
type Agreed = Terms & { registration?: { number: string; on: string } };
interface Rental { id: string; listing_id: string; owner_done: string | null; tenants_done: string | null; ended_at: string | null }

/** Everything about the end of one stay, as the steps below and the screen need it. */
export interface Stay {
  r: Rental; side: Side; terms: Agreed; rules: Rules; byHand: boolean; lines: Line[]; joined: boolean;
  notices: NoticeRow[]; handovers: HandoverRow[]; proofs: ProofRow[]; last: ReturnType<typeof standing<NoticeRow>>;
}
/** `place`: the state of the home by its listing, for an agreement that does not say where the home is. */
export async function readStay(env: Env, c: { r: Rental; side: Side; terms: Agreed; lines: Line[]; joined: boolean; place?: string }): Promise<Stay> {
  const [notices, handovers, proofs] = (await env.DB.batch([
    env.DB.prepare('SELECT n.*, u.name AS who, a.name AS answer_who FROM notices n JOIN users u ON u.id = n.by_id LEFT JOIN users a ON a.id = n.answer_by WHERE n.rental_id = ? ORDER BY n.at, n.rowid').bind(c.r.id),
    env.DB.prepare('SELECT h.*, u.name AS who, a.name AS agreed_who FROM handovers h JOIN users u ON u.id = h.by_id LEFT JOIN users a ON a.id = h.agreed_by WHERE h.rental_id = ?').bind(c.r.id),
    env.DB.prepare('SELECT p.*, u.name AS who FROM proofs p JOIN users u ON u.id = p.added_by WHERE p.rental_id = ? ORDER BY p.created_at, p.rowid').bind(c.r.id),
  ])).map((x) => x.results as any[]);
  const rules = rulesOf(c.terms, c.terms.premises?.state ?? c.place);
  return { ...c, rules, byHand: !c.terms.premises, notices, handovers, proofs, last: standing(notices, rules.ends, today()) };
}

const written = (env: Env, rentalId: string, h: HandoverRow) => unseal<Written>(env, h.sealed, ofHandover(rentalId, h.kind));
const over = (s: Stay) => !!s.r.ended_at;
const doneBy = (s: Stay, side: Side) => (side === 'owner' ? s.r.owner_done : s.r.tenants_done);
/** The home is back, or the last day is here. Before that nobody can say that nothing is open. */
const mayClose = (s: Stay) => s.last.leaving && (s.last.day <= today() || s.handovers.some((h) => h.kind === 'out' && !!h.agreed_at));
/** One side ends it alone when there is nothing left that the other could say: both agreed to everything, or nobody else is here. */
const endsAlone = (s: Stay) => (s.side === 'owner' && !s.joined) || (s.handovers.some((h) => h.kind === 'out' && !!h.agreed_at) && accountOf(s.lines, s.terms.deposit).settled);

/** The end of the stay as one side sees it. Both read the same, and each knows what waits for them. */
export async function exitFor(env: Env, s: Stay, parties: Parties) {
  const { day, agreed, leaving, pending } = s.last, side = s.side, open = !over(s);
  const notices = await Promise.all(s.notices.map(async (n) => ({
    id: n.id, mine: n.side === side, side: n.side, who: n.who, lastDay: n.last_day, at: n.at, state: n.state, answerWho: n.answer_who, answeredAt: n.answered_at,
    why: n.why && (await unseal<string>(env, n.why, ofNotice(n.id))), answerNote: n.answer_note && (await unseal<string>(env, n.answer_note, ofNotice(n.id))),
  })));
  const handover = async (kind: Kind) => {
    const h = s.handovers.find((x) => x.kind === kind);
    return h ? { ...(await written(env, s.r.id, h)), side: h.side, mine: h.side === side, who: h.who, seen: h.saved_at, agreedAt: h.agreed_at, agreedWho: h.agreed_who, waits: open && !h.agreed_at && h.side !== side } : null;
  };
  const newest = notices.filter((n) => n.state !== 'back').at(-1), account = accountOf(s.lines, s.terms.deposit), out = await handover('out');
  return {
    start: s.terms.start!, rules: s.rules, byHand: s.byHand, items: s.terms.items ?? [], last: { day, agreed }, leaving, ended: s.r.ended_at, notices, pending: notices.find((n) => n.id === pending?.id) ?? null,
    /** For the person who gave it: the same as a letter, because an agreement asks for one in writing. */
    mail: open && newest?.mine ? noticeMail(side, newest, s.rules, s.terms, parties) : null,
    handover: { in: await handover('in'), out },
    proofs: s.proofs.map((p) => ({ id: p.id, about: p.about, side: p.side, who: p.who, type: p.type, at: p.created_at, mine: p.side === side, removed: p.removed_at })),
    refund: leaving ? refundOf(s.rules, out?.on ?? day, account.due, s.r.ended_at?.slice(0, 10) ?? today()) : null,
    done: { mine: !!doneBy(s, side), other: !!doneBy(s, side === 'owner' ? 'tenant' : 'owner') }, mayClose: open && mayClose(s) ? (endsAlone(s) ? 'alone' : 'both') : null,
  };
}

// ---------- the steps ----------
const conflict = (message = 'This changed in the meantime. Here is how it stands now.') => new HttpError(409, 'conflict', message);
const bad = (message: string, detail?: unknown) => new HttpError(400, 'invalid_input', message, detail);
function parsed<T>(schema: z.ZodType<T>, body: unknown): T {
  const ok = schema.safeParse(body);
  if (!ok.success) throw bad('Something is not filled in right', ok.error.issues);
  return ok.data;
}
/** What a step writes: columns of the rental itself, and statements that count only if that went through. */
type Writes = { set?: { owner_done?: string | null; tenants_done?: string | null; ended_at?: string; terms?: string }; also?: D1PreparedStatement[] };
type Step = (env: Env, actor: Actor, s: Stay, body: Record<string, any>) => Promise<Writes>;

/** Every step takes back what either side said about nothing being open, unless it is about exactly that. */
export const EXIT: Record<string, Step> = {
  /** Names a last day. The agreement decides what it is worth without a yes (leave.ts says what it asks for); we write down who said what. */
  async notice(env, actor, s, b) {
    const { lastDay, why } = parsed(Notice, { lastDay: b.lastDay, ...(b.why ? { why: b.why } : {}) });
    if ((b.seen ?? null) !== (s.last.pending?.id ?? null)) throw conflict('The other side named a last day in the meantime. Read it first.');
    if (lastDay < today()) throw bad('This day is over. Pick today or a later one, and write the real day down when the home is handed back.');
    if (lastDay > plusDays(s.rules.ends > today() ? s.rules.ends : today(), 366)) throw bad('This day is too far away');
    if (s.notices.length && lastDay === (s.last.pending ?? { last_day: s.last.day }).last_day) throw new HttpError(409, 'already', 'This is the last day already');
    if (s.notices.filter((n) => n.side === s.side).length >= MAX_NOTICES) throw new HttpError(429, 'quota', `Up to ${MAX_NOTICES} last days from each side`);
    const id = uuid();
    return { also: [env.DB.prepare('INSERT INTO notices (id, rental_id, side, by_id, last_day, why, at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0').bind(id, s.r.id, s.side, actor.id, lastDay, why ? await seal(env, why, ofNotice(id)) : null, now())] };
  },
  /** A no can still become a yes. A yes stays: from then on a new last day needs both again. */
  async noticeAnswer(env, actor, s, b) {
    const { id, say, note } = parsed(NoticeAnswer, { id: b.id, say: b.say, ...(b.note ? { note: b.note } : {}) }), n = s.last.pending;
    if (!n || n.id !== id || n.side === s.side || n.state === say) throw conflict();
    if (say === 'no' && !note) throw bad('Say why, so that the other side understands it');
    return { also: [env.DB.prepare('UPDATE notices SET state = ?, answer_by = ?, answer_note = ?, answered_at = ? WHERE id = ? AND changes() > 0').bind(say, actor.id, note ? await seal(env, note, ofNotice(id)) : null, now(), id)] };
  },
  async noticeBack(env, _actor, s, b) {
    const n = s.last.pending;
    if (!n || n.id !== b.id || n.side !== s.side) throw conflict();
    return { also: [env.DB.prepare("UPDATE notices SET state = 'back' WHERE id = ? AND changes() > 0").bind(n.id)] };
  },
  /** Either side writes the day, the keys and the meters, and only its own words about the condition. Every save asks the other side again. */
  async handover(env, actor, s, b) {
    const kind = kindOf(b.kind), old = s.handovers.find((h) => h.kind === kind);
    if (kind === 'out' && !s.last.leaving) throw new HttpError(409, 'not_now', 'Write down the last day first');
    if (old?.agreed_at) throw new HttpError(409, 'agreed', 'You both agreed to this record, so it stays as it is');
    if ((b.seen ?? null) !== (old?.saved_at ?? null)) throw conflict('The other side wrote something here in the meantime. Read it first, then add yours.');
    const { note, ...facts } = parsed(Handover, { on: b.on, meters: b.meters ?? [], ...(b.keys ? { keys: b.keys } : {}), ...(b.note ? { note: b.note } : {}) });
    if (facts.on > today()) throw bad('This day is still to come. Fill this in when you hand over the home.');
    const was = old ? await written(env, s.r.id, old) : null, plain = (f: Facts) => JSON.stringify([f.on, f.keys ?? '', f.meters]);
    const before = was && old!.side !== s.side ? (plain(was) === plain(facts) ? undefined : { on: was.on, keys: was.keys, meters: was.meters }) : was?.before;
    const next: Written = { ...facts, notes: { ...was?.notes, [s.side]: note }, ...(before ? { before } : {}) };
    return { also: [env.DB.prepare(
      `INSERT INTO handovers (rental_id, kind, sealed, side, by_id, saved_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE changes() > 0
       ON CONFLICT (rental_id, kind) DO UPDATE SET sealed = ?3, side = ?4, by_id = ?5, saved_at = ?6`,
    ).bind(s.r.id, kind, await seal(env, next, ofHandover(s.r.id, kind)), s.side, actor.id, now())] };
  },
  async handoverYes(env, actor, s, b) {
    const kind = kindOf(b.kind), h = s.handovers.find((x) => x.kind === kind);
    if (!h || h.agreed_at || h.side === s.side || h.saved_at !== b.seen) throw conflict();
    return { also: [env.DB.prepare('UPDATE handovers SET agreed_by = ?, agreed_at = ? WHERE rental_id = ? AND kind = ? AND changes() > 0').bind(actor.id, now(), s.r.id, kind)] };
  },
  /** For an agreement that was added by hand: the owner copies from the paper what it says about leaving. */
  async facts(env, _actor, s, b) {
    if (s.side !== 'owner') throw new HttpError(403, 'not_yours', 'The owner fills this in');
    if (!s.byHand) throw new HttpError(409, 'fixed', 'These are in the agreement already');
    const facts = parsed(LeaveFacts, { notice: b.notice, lockIn: b.lockIn, refundDays: b.refundDays });
    return { set: { terms: await seal(env, { ...s.terms, ...facts }, inTerms(s.r.id)) } };
  },
  /** "Nothing is open between us." It is over once both said so. `seen` is how far the record of payments had come for them. */
  async settle(env, _actor, s, b) {
    if (!mayClose(s)) throw new HttpError(409, 'not_now', 'This comes on the last day, or once you both agree how the home was handed back');
    if (b.seen !== heightOf(s.lines)) throw conflict('Something was added to the payments in the meantime. Look at it first.');
    const t = now(), other = doneBy(s, s.side === 'owner' ? 'tenant' : 'owner'), ends = !!other || endsAlone(s);
    const done = s.side === 'owner' ? { owner_done: t, tenants_done: s.r.tenants_done } : { tenants_done: t, owner_done: s.r.owner_done };
    // Whoever was asked to tell the police, and has not begun, has nobody left to tell them about.
    return { set: { ...done, ...(ends ? { ended_at: t } : {}) }, also: ends ? [env.DB.prepare("DELETE FROM police WHERE rental_id = ? AND state IN ('picked','open') AND changes() > 0").bind(s.r.id)] : [] };
  },
  async unsettle(_env, _actor, s) {
    return { set: s.side === 'owner' ? { owner_done: null, tenants_done: s.r.tenants_done } : { tenants_done: null, owner_done: s.r.owner_done } };
  },
};
function kindOf(kind: unknown): Kind {
  if (kind !== 'in' && kind !== 'out') throw bad('Say whether this is the first day or the last');
  return kind;
}

// ---------- for lists ----------
/** For the SELECT in `myRentals`, over `rentals r`: what the end of a stay looks like from the outside. */
export const EXIT_COLUMNS = `r.owner_done, r.tenants_done, r.ended_at, CASE WHEN r.status = 'registered' THEN r.terms END AS terms,
  (SELECT json_group_array(json_object('side', n.side, 'state', n.state, 'last_day', n.last_day)) FROM (SELECT * FROM notices WHERE rental_id = r.id ORDER BY at, rowid) n) AS notices,
  (SELECT json_group_array(json_object('side', h.side, 'kind', h.kind)) FROM handovers h WHERE h.rental_id = r.id AND h.agreed_at IS NULL) AS handovers`;
export type ExitTurn = 'notice' | 'handover' | 'settle' | null;
export interface ListRow extends Rental { terms: string | null; notices: string; handovers: string }
/** For two months after the last day we keep asking whether everything is settled. Then the list goes quiet. */
const ASK_DAYS = 60;

/** Where a registered agreement stands on its way out, and whether that waits for this side. */
export async function outlook(env: Env, r: ListRow, side: Side) {
  const terms = await unseal<Agreed>(env, r.terms!, inTerms(r.id)), on = today();
  const last = standing(JSON.parse(r.notices) as { side: Side; state: string; last_day: string }[], rulesOf(terms).ends, on);
  const waiting = (JSON.parse(r.handovers) as { side: Side; kind: Kind }[]).filter((h) => h.side !== side), mine = side === 'owner' ? r.owner_done : r.tenants_done, theirs = side === 'owner' ? r.tenants_done : r.owner_done;
  const turn: ExitTurn = r.ended_at ? null : last.pending?.state === 'open' && last.pending.side !== side ? 'notice' : waiting.length ? 'handover'
    : !mine && last.leaving && (!!theirs || (last.day < on && on <= plusDays(last.day, ASK_DAYS))) ? 'settle' : null;
  return { turn, handover: turn === 'handover' ? waiting[0].kind : null, leaving: last.leaving, last: last.day, agreed: last.agreed, ended: r.ended_at };
}

/** Does somebody live in this home by an agreement that runs, and if they are leaving, until when? Null when nobody does. */
export async function stayIn(env: Env, listingId: string): Promise<{ leaving: boolean; last: string } | null> {
  const { results } = await env.DB.prepare(`SELECT r.id, r.listing_id, ${EXIT_COLUMNS} FROM rentals r WHERE r.listing_id = ? AND r.status = 'registered' AND r.ended_at IS NULL`).bind(listingId).all<ListRow>();
  const stays = await Promise.all(results.map((r) => outlook(env, r, 'owner')));
  return stays.find((s) => !s.leaving) ?? stays.sort((a, b) => b.last.localeCompare(a.last))[0] ?? null;
}

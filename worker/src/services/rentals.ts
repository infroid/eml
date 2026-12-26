// A deal, from "I want this home" to the registered agreement:
//
//   open ──► sent ──► chosen ──► reading ──► filing ──► registered
//   tenant   owner     owner      tenants     partner or owner
//   asks     looks     writes     agree       files, adds the papers     then the police: services/police.ts
//                                                                        and the way out: services/exit.ts
//
// Any of them can end in `closed`. A registered agreement stays `registered` for good: `ended_at` says that the stay is over. Who may look is decided by partIn (permissions.ts), and every move below names the
// states it starts from, in the UPDATE itself, so two people acting at once cannot both win.
import SITE from '../../../site/site.config.json';
import { type Actor, type Env, HttpError } from '../env';
import { type Part, assertInPerson, partIn, serviceOf } from '../permissions';
import { type Details, Email, Registration, Terms, Visit, Wish } from '../schemas';
import { b64url, now, today, uuid } from '../util';
import { type About, type Line, type OldPayment, type Side, WAITS_FOR, WRITES, addLine, agreeToPaid, answerLine, paidBefore, readLines, recordFor } from './deposit';
import { openDetails, readDetails } from './details';
import { type Deal, type Draft, buildDraft, cautionsIn, costs, differencesFrom, filingSheet, filingSteps, gapsIn, gapsInTerms, problemsIn } from './draft';
import { parse, workingRow } from './edits';
import { CONTACT_DAYS, EXIT, EXIT_COLUMNS, type Stay, exitFor, inTerms, outlook, readStay } from './exit';
import { type Partner, feesOf } from './fees';
import { stateOfPin } from './law';
import { plusDays } from './leave';
import type { ListingRow } from './listings';
import { type Tick, copyPlan, editSteps, inPhase, listVersion, moveInFor, openSteps, ownStep, stepsOf, tickIfStands } from './move-in';
import { type PoliceRow, allowed, namePolice, openPolice, policeSheet, policeState, policeSteps, withBroker } from './police';
import { agreementsOn, seal, unseal } from './seal';
import { allPartners } from './users';

export type Status = 'open' | 'sent' | 'chosen' | 'reading' | 'filing' | 'registered' | 'closed';
export const MAX_TENANTS = 6;
/** Homes one person can ask for at a time. */
export const MAX_ASKS = 5;
/** A request that came to nothing stays readable this long, then services/papers.ts sweeps it away. */
export const closedBefore = () => new Date(Date.now() - 30 * 86_400_000).toISOString();

interface Row extends PoliceRow {
  id: string; listing_id: string; status: Status; visit_on: string | null; visit_slot: string | null; visit_ok: number | null;
  wish: string; terms: string | null; partner_id: string | null; frozen: string | null; note: string | null; move_in: string | null;
  created_at: string; updated_at: string; sent_at: string | null; registered_at: string | null; partner_name: string | null; partner_fee: number | null; partner_charges: number | null;
  police_name: string | null; police_fee: number | null; police_note: string | null;
  owner_done: string | null; tenants_done: string | null; ended_at: string | null;
}
interface Person { email: string; lead: number; state: 'invited' | 'joined'; agreed: string | null; note: string | null; user_id: string | null; name: string | null; sealed: string | null; police_ok: string | null }
/** The terms as stored, with what was written down when it was registered. `payments` were kept here before there was a record (services/deposit.ts). */
type Stored = Terms & { registration?: { number: string; on: string }; payments?: OldPayment[] };
/** What went to whoever files it: kept only while they do. The words are kept too, as everybody agreed to them, with PAN numbers hidden and in full. */
interface Frozen { deal: Deal; words: { hidden: Draft; full: Draft } }
interface Ctx { r: Row; home: ListingRow; owner: { id: string; name: string | null }; people: Person[]; part: Part; me?: Person }

/** While somebody who was added can say yes. */
const TO_ANSWER: Status[] = ['open', 'sent', 'chosen', 'registered'];
const gone = () => new HttpError(404, 'not_found', 'This request is not here, or it is not yours to see');
const invalid = (issues: unknown) => new HttpError(400, 'invalid_input', 'Something is not filled in right', issues);
const inFrozen = (id: string) => `frozen:${id}`;
export const aboutPaper = (id: string) => `paper:${id}`;

// ---------- reading ----------

/** Who tells the police, from `police v` and `users q`. */
const POLICE = "v.who_id AS police_id, v.state AS police_state, (q.role = 'broker' AND q.disabled = 0) AS police_able";
const brokersOf = (r: PoliceRow & { partner_id: string | null; status: string }) => ({ partnerId: r.partner_id, status: r.status, policeId: r.police_id, policeState: r.police_state });

/** The deal and the actor's part in it. Somebody without a part gets the same 404 as for a deal that does not exist. */
async function load(env: Env, actor: Actor, id: string): Promise<Ctx> {
  assertInPerson(actor);
  const r = await env.DB.prepare(
    `SELECT r.*, COALESCE(p.name, p.email) AS partner_name, ${POLICE}, v.fee AS police_fee, v.note AS police_note, COALESCE(q.name, q.email) AS police_name
     FROM rentals r LEFT JOIN users p ON p.id = r.partner_id LEFT JOIN police v ON v.rental_id = r.id LEFT JOIN users q ON q.id = v.who_id WHERE r.id = ?`,
  ).bind(id).first<Row>();
  if (!r) throw gone();
  const [home, people] = await env.DB.batch([
    env.DB.prepare('SELECT l.*, u.name AS owner_name FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.id = ?').bind(r.listing_id),
    env.DB.prepare('SELECT p.*, u.id AS user_id, u.name, d.sealed FROM rental_people p LEFT JOIN users u ON u.email = p.email LEFT JOIN details d ON d.user_id = u.id WHERE p.rental_id = ? ORDER BY p.lead DESC, p.created_at, p.email').bind(id),
  ]);
  const row = home.results[0] as ListingRow & { owner_name: string | null };
  const list = people.results as unknown as Person[];
  const me = list.find((p) => p.email === actor.email);
  const part = partIn(actor, { ownerId: row.owner_id, ...brokersOf(r) }, me);
  // Until a visit is asked for or the request is sent, an unfinished request is the tenant's own business.
  if (!part || (part === 'owner' && r.status === 'open' && !r.visit_on)) throw gone();
  return { r, home: workingRow(row), owner: { id: row.owner_id, name: row.owner_name }, people: list, part, me };
}

const termsOf = async (env: Env, r: Row): Promise<Stored> => (r.terms ? unseal<Stored>(env, r.terms, inTerms(r.id)) : {});
const detailsOf = (env: Env, p: Person): Promise<Details | null> => (p.sealed && p.user_id && p.state === 'joined' ? openDetails(env, p.user_id, p.sealed) : Promise.resolve(null));

/** The record of payments, with what older agreements kept inside their terms. */
const linesOf = (env: Env, c: Ctx, terms: Stored) =>
  readLines(env, { id: c.r.id, ownerId: c.owner.id }, terms.payments ?? terms.depositPaid?.map((p, i) => ({ id: `${c.r.id}:${i}`, what: 'deposit' as const, ...p })));

/** The deal as it stands now, from what each person typed about themselves and what the record says was paid. */
async function dealNow(env: Env, c: Ctx, terms: Stored, lines?: Line[]): Promise<Deal> {
  const { registration: _, payments: __, ...agreed } = terms;
  const [paid, owner, ...tenants] = await Promise.all([lines ?? linesOf(env, c, terms), readDetails(env, c.owner.id), ...c.people.map((p) => detailsOf(env, p))]);
  return { terms: { ...agreed, depositPaid: paidBefore(paid) }, owner: owner ?? {}, tenants: tenants.map((d) => d ?? {}) };
}
/** Changes with any word of the draft, also when we reword a clause, with any person in it, and with who registers it or tells the police and for how much. People agree to one version. */
async function versionOf(c: Ctx, deal: Deal): Promise<string> {
  const all = JSON.stringify([deal, complete(gapsOf(c, deal)) ? buildDraft(deal, false) : null, c.people.map((p) => p.email), c.r.partner_id, c.r.partner_fee, c.r.partner_charges, c.r.police_id ?? c.owner.id, c.r.police_fee]);
  return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(all))).slice(0, 22);
}
/** What keeps the draft from going to the tenants, by whose it is to fix. */
function gapsOf(c: Ctx, deal: Deal) {
  return {
    terms: gapsInTerms(deal.terms), problems: problemsIn(deal.terms),
    owner: gapsIn(deal.owner, 'owner'),
    tenants: c.people.flatMap((p, i) => (p.state !== 'joined' ? [p.name && p.lead ? p.name : p.email] : gapsIn(deal.tenants[i], 'tenant').length ? [deal.tenants[i].name ?? p.name ?? p.email] : [])),
  };
}
const complete = (g: ReturnType<typeof gapsOf>) => !g.terms.length && !g.problems.length && !g.owner.length && !g.tenants.length;

/** Where the draft and the listing do not say the same. Both sides see it: a wrong address or rent is easier to fix before it is registered. */
function differences(h: ListingRow, terms: Terms) {
  const d = parse(h.data), rental = d.rental ?? {};
  const maintenance = rental.maintenanceIncluded ? 'owner' : rental.maintenanceMonthly ? 'tenant' : null;
  return differencesFrom({ rent: h.rent, deposit: rental.securityDeposit, maintenance, building: h.society, address: d.location?.line, areaSqft: d.unit?.carpetAreaSqft, floor: d.unit?.floor, pincode: d.location?.pincode, pets: rental.petsAllowed }, terms);
}

const homeOf = (h: ListingRow) => ({ id: h.id, slug: h.slug, title: h.title, place: [h.society, h.locality, h.city].filter(Boolean).join(', '), live: h.status === 'published', reopens: ['paused', 'rented'].includes(h.status) && !!h.published_at, rent: h.rent, deposit: parse(h.data).rental?.securityDeposit ?? null, availableFrom: parse(h.data).rental?.availableFrom ?? null, months: parse(h.data).rental?.leaseTermMonths ?? null });

/** Every paper, and for the owner and the tenants also the ones that were taken out, with who did it and why. */
async function papersOf(env: Env, actor: Actor, r: Row, part: Part) {
  const { results } = await env.DB.prepare('SELECT p.*, u.name AS removed_name FROM papers p LEFT JOIN users u ON u.id = p.removed_by WHERE p.rental_id = ? ORDER BY p.created_at').bind(r.id).all<any>();
  return Promise.all(results.filter((p) => !p.removed_at || part !== 'partner').map(async (p) => ({
    id: p.id, kind: p.kind, name: p.name, bytes: p.bytes, at: p.created_at, mine: p.added_by === actor.id,
    removed: p.removed_at ? { at: p.removed_at, who: p.removed_name, why: await unseal<string>(env, p.why, aboutPaper(p.id)) } : null,
  })));
}

/** One deal, cut to what this person's part in it may see. */
export async function getRental(env: Env, actor: Actor, id: string) {
  const c = await load(env, actor, id);
  const { r, home, people, part, me } = c;
  const lead = people.find((p) => p.lead);
  const base = { id: r.id, status: r.status, part, home: homeOf(home), updatedAt: r.updated_at, note: r.note, ownerName: c.owner.name, leadName: lead?.name ?? null };
  if (part === 'invited') return base;

  const terms = await termsOf(env, r), service = serviceOf(actor, brokersOf(r));
  if (part === 'partner' && service === 'police') {
    await log(env, actor, 'rental:open_sheet', r);
    const { rent: _, deposit: __, ...where } = base.home;
    return { ...base, home: where, service, fee: r.police_fee, papers: (await papersOf(env, actor, r, part)).filter((p) => p.kind === 'police'), ...sheetForPolice(c, await dealNow(env, c, terms), terms) };
  }
  const papers = part === 'partner' || part === 'owner' || r.status === 'registered'
    ? await papersOf(env, actor, r, part)
    : [];
  const mayFile = r.status === 'filing' && (part === 'partner' || (part === 'owner' && !r.partner_id));
  const frozen = r.status === 'filing' && r.frozen ? await unseal<Frozen>(env, r.frozen, inFrozen(id)) : null;
  const lines = part === 'partner' ? [] : await linesOf(env, c, terms);
  const deal = frozen?.deal ?? (await dealNow(env, c, terms, lines));
  if (part === 'partner') {
    await log(env, actor, 'rental:open_sheet', r);
    const both = r.police_id === actor.id;
    return { ...base, service, both, fee: r.partner_fee, chargesIn: !!r.partner_charges, policeFee: both ? r.police_fee : undefined, papers, partnerName: r.partner_name, mayFile, draft: frozen!.words.full, sheet: filingSheet(deal, both), how: filingSteps(deal.terms, both) };
  }

  const drafting = ['chosen', 'reading', 'filing'].includes(r.status);
  const gaps = drafting ? gapsOf(c, deal) : null;
  const version = drafting ? await versionOf(c, deal) : null;
  const readable = r.status === 'filing' || (gaps && complete(gaps) && (r.status === 'reading' || part === 'owner'));
  if (mayFile) await log(env, actor, 'rental:open_sheet', r);
  const running = r.status !== 'closed' && r.status !== 'registered';
  const stay = r.status === 'registered' ? await stayOf(env, c, terms, lines) : null, last = stay?.last.leaving ? stay.last.day : undefined;
  const moveIn = stay && !r.ended_at ? await moveInOf(env, actor, c, deal, terms, last) : null;
  const inTouch = !r.ended_at && (!last || today() <= plusDays(last, CONTACT_DAYS)); // the owner's number is for the time of the stay
  const asked = r.status !== 'open'; // before that the owner knows who would like to visit, and no more
  return {
    ...base, papers, partnerName: r.partner_name, partnerId: part === 'owner' ? r.partner_id : undefined, fee: r.partner_fee, chargesIn: !!r.partner_charges, police: drafting || (stay && !r.ended_at) ? await policeOf(env, actor, c, deal, terms, papers) : null, mayFile, version,
    lead: !!me?.lead, wish: parse(r.wish) as Wish, visit: r.visit_on ? { on: r.visit_on, slot: r.visit_slot, ok: r.visit_ok == null ? null : !!r.visit_ok } : null,
    people: people.map((p, i) => {
      const d = deal.tenants[i] ?? {}, mine = p.email === actor.email;
      const known = { email: p.email, name: d.name ?? (p.state === 'joined' ? p.name : null), lead: !!p.lead, joined: p.state === 'joined', me: mine, agreed: !!version && p.agreed === version, wants: p.note };
      if (part === 'tenant') return { ...known, ready: mine ? !gapsIn(d, 'tenant').length : undefined };
      return { ...known, ...(running ? { phone: d.phone ?? null } : {}), ...(running && asked ? { ready: !gapsIn(d, 'tenant').length, age: d.age ?? null, work: d.work ?? null } : {}) };
    }),
    // The owner's number is theirs to give: by saying yes to a visit, or by choosing these tenants.
    ownerPhone: part === 'tenant' && inTouch && (r.visit_ok || drafting || r.status === 'registered') ? (deal.owner.phone ?? parse(home.private).contact?.phone ?? null) : null,
    terms: part === 'owner' && (drafting || r.status === 'registered') ? { ...terms, depositPaid: deal.terms.depositPaid } : null,
    lease: r.status === 'registered' ? { start: terms.start, months: terms.months, rent: terms.rent, yearlyRise: terms.yearlyRise ?? null, deposit: terms.deposit, registration: terms.registration ?? null } : null,
    // Tenants see the agreed amount once the draft is theirs to read.
    record: WRITES.includes(r.status) || lines.length ? recordFor(part, lines, { ...aroundMoney(r, stay), of: part === 'owner' || r.status !== 'chosen' ? (terms.deposit ?? null) : null }) : null,
    exit: stay ? await exitFor(env, stay, partiesOf(c, deal, terms)) : null, moveIn, gaps: part === 'owner' ? gaps : null, costs: part === 'owner' && drafting ? costs(terms) : null,
    differences: readable || (part === 'owner' && drafting) ? differences(home, deal.terms) : [], cautions: part === 'owner' && drafting ? cautionsIn(deal.terms) : [],
    draft: frozen ? (mayFile ? frozen.words.full : frozen.words.hidden) : readable ? buildDraft(deal, false) : null,
    sheet: mayFile ? filingSheet(deal, !withBroker(r, c.owner.id)) : null, how: mayFile ? filingSteps(deal.terms, !withBroker(r, c.owner.id)) : null,
  };
}

/** The end of the stay, for the owner and the tenants: every day, record and sum the steps in exit.ts work with. */
async function stayOf(env: Env, c: Ctx, terms?: Stored, lines?: Line[]): Promise<Stay> {
  const t = terms ?? (await termsOf(env, c.r)), side = c.part as Side;
  return readStay(env, { r: c.r, side, terms: t, lines: lines ?? (await linesOf(env, c, t)), joined: c.people.some((p) => p.state === 'joined'), place: placeOf(c.home).state });
}
const aroundMoney = (r: Row, stay: Stay | null): Omit<About, 'of'> => ({ status: r.status, leaving: !!stay?.last.leaving, ended: !!r.ended_at });
/** Who a notice is from and to. The owner's address is the one they gave for notices, never the one they sign in with. */
function partiesOf(c: Ctx, deal: Deal, terms: Stored) {
  const { flat, building } = { ...placeOf(c.home), ...terms.premises };
  const to = c.part === 'owner' ? c.people.map((p, i) => deal.tenants[i]?.email ?? p.email) : deal.owner.email ? [deal.owner.email] : [];
  return { flat, building, to, owner: deal.owner.name ?? c.owner.name ?? 'Owner', tenants: c.people.map((p, i) => deal.tenants[i]?.name ?? (p.state === 'joined' ? p.name : null) ?? p.email) };
}

const hasReport = (papers: { kind: string; removed: unknown }[]) => papers.some((p) => p.kind === 'police' && !p.removed);
/** For the person who tells the police. Somebody who was added later is on it once they have said yes too. */
function sheetForPolice(c: Ctx, deal: Deal, { registration, premises }: Stored) {
  const at = { ...placeOf(c.home), ...premises }, tenants = deal.tenants.filter((_, i) => allowed(c.people[i].police_ok, c.r.police_id));
  return { sheet: policeSheet({ ...deal, terms: { ...deal.terms, premises: at } }, tenants, registration), how: policeSteps(at.state, !withBroker(c.r, c.owner.id)) };
}
/** Who tells the police and how far that is, for the owner and the tenants. The owner gets the sheet when it is theirs to do. */
async function policeOf(env: Env, actor: Actor, c: Ctx, deal: Deal, terms: Stored, papers: { kind: string; removed: unknown }[]) {
  const { r, part, me } = c, broker = withBroker(r, c.owner.id), owner = part === 'owner';
  const state = policeState(r, c.owner.id, hasReport(papers));
  const base = { state, who: r.police_id, name: broker ? r.police_name : null, fee: r.police_fee, both: broker && r.police_id === r.partner_id };
  if (!owner) return { ...base, allowed: allowed(me?.police_ok, r.police_id) };
  const doing = !broker && state === 'open';
  if (doing) await log(env, actor, 'rental:open_sheet', r);
  return {
    ...base, note: state !== 'returned' ? null : r.police_state === 'returned' ? r.police_note : `${r.police_name} is not a partner any more.`,
    waiting: state === 'picked' ? c.people.flatMap((p, i) => (allowed(p.police_ok, r.police_id) ? [] : [deal.tenants[i]?.name ?? p.name ?? p.email])) : [],
    ...(doing ? sheetForPolice(c, deal, terms) : {}),
  };
}

/** The steps for moving in and out are between the owner and the tenants. A broker has no part in them, even one who still works on the papers. */
const movesIn = (part: Part) => part === 'owner' || part === 'tenant';
/** The steps after the registration, for the owner or a tenant, or those for moving out once there is a `last` day. The owner also gets all of them as typed, to change them. */
async function moveInOf(env: Env, actor: Actor, c: Ctx, deal: Deal, terms: Stored, last?: string) {
  const owner = c.part === 'owner', steps = await stepsOf(env, c.r);
  const ticks = steps.length ? (await env.DB.prepare('SELECT step_id, user_id, at FROM move_ticks WHERE rental_id = ?').bind(c.r.id).all<Tick>()).results : [];
  const movers = c.people.map((p, i) => ({ id: p.user_id, email: p.email, joined: p.state === 'joined', name: deal.tenants[i]?.name ?? (p.state === 'joined' ? p.name : null) ?? p.email }));
  const phase = last ? ('out' as const) : ('in' as const), facts = { terms, last, flat: parse(c.home.private).flatNumber, building: c.home.society, owner: deal.owner.name ?? c.owner.name, movers };
  return { phase, steps: moveInFor(inPhase(steps, phase), ticks, { id: actor.id, owner }, facts), ...(owner ? { typed: steps, revision: listVersion(c.r) } : {}) };
}

/** Every deal this person has a part in, with whose move it is. */
export async function myRentals(env: Env, actor: Actor) {
  assertInPerson(actor);
  if (!agreementsOn(env)) return { on: false, owns: false, results: [] };
  const { results } = await env.DB.prepare(
    `SELECT r.id, r.status, r.visit_on, r.visit_ok, r.partner_id, r.note, r.updated_at, r.registered_at, r.move_in, ${EXIT_COLUMNS}, l.id AS listing_id, l.title, l.slug, l.owner_id, me.state, me.lead, me.agreed, me.police_ok, ${POLICE},
       (SELECT COUNT(*) FROM money_lines m WHERE m.rental_id = r.id AND ${WAITS_FOR("CASE l.owner_id WHEN ?2 THEN 'owner' ELSE 'tenant' END")}) AS lines,
       EXISTS (SELECT 1 FROM papers x WHERE x.rental_id = r.id AND x.kind = 'police' AND x.removed_at IS NULL) AS report,
       (SELECT COUNT(*) FROM rental_people x WHERE x.rental_id = r.id) AS people, (SELECT COUNT(*) FROM rental_people x WHERE x.rental_id = r.id AND x.agreed IS NULL) AS unread, (SELECT COUNT(*) FROM rental_people x WHERE x.rental_id = r.id AND x.note IS NOT NULL) AS asks,
       (SELECT COALESCE(CASE x.state WHEN 'joined' THEN u.name END, x.email) FROM rental_people x LEFT JOIN users u ON u.email = x.email WHERE x.rental_id = r.id ORDER BY x.lead DESC, x.created_at LIMIT 1) AS first,
       (SELECT json_group_array(json_object('step_id', t.step_id, 'user_id', t.user_id)) FROM move_ticks t WHERE t.rental_id = r.id) AS ticks
     FROM rentals r JOIN listings l ON l.id = r.listing_id LEFT JOIN rental_people me ON me.rental_id = r.id AND me.email = ?1 LEFT JOIN police v ON v.rental_id = r.id LEFT JOIN users q ON q.id = v.who_id
     WHERE (me.email IS NOT NULL OR (l.owner_id = ?2 AND (r.status != 'open' OR r.visit_on IS NOT NULL)) OR (?3 = 'broker' AND ((r.partner_id = ?2 AND r.status = 'filing') OR (v.who_id = ?2 AND v.state = 'open' AND r.status = 'registered'))))
       AND (r.status != 'closed' OR r.updated_at > ?4 OR EXISTS (SELECT 1 FROM money_lines m WHERE m.rental_id = r.id))
     ORDER BY r.updated_at DESC LIMIT 100`,
  ).bind(actor.email, actor.id, actor.role, closedBefore()).all<any>();
  const owns = await env.DB.prepare("SELECT 1 AS x FROM listings WHERE owner_id = ? AND status != 'archived' LIMIT 1").bind(actor.id).first();
  return {
    on: true, owns: !!owns,
    results: await Promise.all(results.map(async (r) => {
      const part = partIn(actor, { ownerId: r.owner_id, ...brokersOf(r) }, r.state ? { state: r.state } : undefined)!;
      const stays = r.status === 'registered' && movesIn(part), exit = stays ? await outlook(env, r, part as Side) : null;
      const todo = stays && !r.ended_at ? openSteps(inPhase(await stepsOf(env, r), exit!.leaving ? 'out' : 'in'), JSON.parse(r.ticks), actor.id, part === 'owner') : 0;
      const police = r.status === 'registered' && !r.ended_at ? policeTurn(part, r) : null;
      const lines: number = movesIn(part) && !r.ended_at ? r.lines : 0;
      const move = !!exit?.turn || todo > 0 || !!police || (part === 'owner' ? r.status === 'sent' || r.status === 'chosen' || (r.status === 'open' && r.visit_ok == null) || (r.status === 'reading' && (!r.unread || r.asks > 0)) || (r.status === 'filing' && !r.partner_id)
        : part === 'partner' ? true : part === 'invited' ? TO_ANSWER.includes(r.status) : (r.status === 'open' && !!r.lead) || (r.status === 'reading' && !r.agreed));
      return { id: r.id, status: r.status as Status, part, turn: move, yourMove: move || lines > 0, todo, police, lines, exit, listingId: r.listing_id, title: r.title, first: r.first, people: r.people, visitOn: r.visit_on, visitOk: r.visit_ok == null ? null : !!r.visit_ok, updatedAt: r.updated_at };
    })),
  };
}

/** Is it this person's turn in telling the police? `do` it, `allow` somebody to have your details, or it was `returned`. */
function policeTurn(part: Part, r: PoliceRow & { owner_id: string; report: number; state: string | null; police_ok: string | null }) {
  const state = policeState(r, r.owner_id, !!r.report);
  if (part === 'partner' || (part === 'owner' && state === 'open' && !withBroker(r, r.owner_id))) return 'do';
  if (part === 'owner' && state === 'returned') return 'returned';
  return part === 'tenant' && (state === 'picked' || state === 'open') && !allowed(r.police_ok, r.police_id) ? 'allow' : null;
}

/** Partner brokers an owner can pick, with the services each one does and what they ask for them. */
export async function partners(env: Env, actor: Actor) {
  assertInPerson(actor);
  return allPartners(env);
}
/** The partner behind an id the owner picked for a service, or nobody: then the owner does it. */
function pick(all: Partner[], id: unknown, does: 'registers' | 'police'): Partner | null {
  if (!id) return null;
  const found = all.find((p) => p.id === String(id) && p[does]);
  if (!found) throw new HttpError(400, 'invalid_input', 'This partner is not available for that any more. Pick another one.');
  return found;
}

// ---------- writing ----------

/** Deals are written down in the same history as everything else, but the admin page does not show them (services/admin.ts). */
const log = (env: Env, a: Actor, action: string, r: { id: string; listing_id: string }) =>
  env.DB.prepare('INSERT INTO audit (at, actor_id, via, action, listing_id, detail) VALUES (?,?,?,?,?,?)').bind(now(), a.id, a.via, action, r.listing_id, JSON.stringify({ rental: r.id })).run();
const logIfChanged = (env: Env, a: Actor, action: string, r: { id: string; listing_id: string }) =>
  env.DB.prepare('INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?,?,?,?,?,? WHERE changes() > 0').bind(now(), a.id, a.via, action, r.listing_id, JSON.stringify({ rental: r.id }));
const conflict = () => new HttpError(409, 'conflict', 'This changed in the meantime. Here is how it stands now.');
const laterThan = (t: string) => (now() > t ? now() : new Date(Date.parse(t) + 1).toISOString());

type Set = Partial<Record<'status' | 'visit_on' | 'visit_slot' | 'visit_ok' | 'wish' | 'terms' | 'partner_id' | 'partner_fee' | 'partner_charges' | 'frozen' | 'note' | 'sent_at' | 'registered_at' | 'move_in' | 'owner_done' | 'tenants_done' | 'ended_at', string | number | null>>;
/** Moves the deal on from exactly the version that was read. What goes with it lands in the same batch, or not at all. */
async function move(env: Env, actor: Actor, r: Row, action: string, set: Set, also: D1PreparedStatement[] = []) {
  const t = laterThan(r.updated_at), keys = Object.keys(set) as (keyof Set)[];
  let res: D1Result[];
  try {
    res = await env.DB.batch([
      env.DB.prepare(`UPDATE rentals SET ${keys.map((k) => `${k} = ?, `).join('')}updated_at = ? WHERE id = ? AND status = ? AND updated_at = ?`).bind(...keys.map((k) => set[k] ?? null), t, r.id, r.status, r.updated_at),
      logIfChanged(env, actor, `rental:${action}`, r),
      ...also,
    ]);
  } catch (e) {
    if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'one_at_a_time', 'You are already moving ahead with somebody else for this home. Go back on that one first.');
    throw e;
  }
  if (!res[0].meta.changes) throw conflict();
}
/** For statements that follow the UPDATE in `move`: true once the deal is in the state it was moved to. */
const NOW_IN = (status: Status) => `EXISTS (SELECT 1 FROM rentals WHERE id = ?1 AND status = '${status}')`;
const readAgain = (env: Env, id: string) => env.DB.prepare('UPDATE rental_people SET agreed = NULL WHERE rental_id = ? AND changes() > 0').bind(id);
/** The same, and what they asked to change is answered by the new version. */
const askAgain = (env: Env, id: string) => env.DB.prepare('UPDATE rental_people SET agreed = NULL, note = NULL WHERE rental_id = ? AND changes() > 0').bind(id);

function need(c: Ctx, part: Part | Part[], states: Status[]) {
  if (![part].flat().includes(c.part)) throw new HttpError(403, 'not_yours', 'This step belongs to somebody else in the agreement');
  if (!states.includes(c.r.status)) throw conflict();
}
const needLead = (c: Ctx, states: Status[]) => {
  need(c, 'tenant', states);
  if (!c.me?.lead) throw new HttpError(403, 'not_yours', 'Only the person who asked for the home can do this');
};

/** Opens a request for a live home, or gives back the one this person already has there. */
export async function startRental(env: Env, actor: Actor, slugOrId: string) {
  assertInPerson(actor);
  if (!agreementsOn(env)) throw new HttpError(503, 'not_ready', 'Requests are not switched on yet. Please call the owner.');
  const home = await env.DB.prepare("SELECT id, owner_id, category FROM listings WHERE (slug = ?1 OR id = ?1) AND status = 'published'").bind(slugOrId).first<{ id: string; owner_id: string; category: string }>();
  if (!home || home.category !== 'residential') throw new HttpError(404, 'not_found', 'This home is not open for requests');
  if (home.owner_id === actor.id) throw new HttpError(409, 'own_home', 'This is your own home');
  const mine = `SELECT r.id FROM rentals r JOIN rental_people p ON p.rental_id = r.id WHERE r.listing_id = ?1 AND p.email = ?2 AND r.status NOT IN ('registered','closed')`;
  const found = await env.DB.prepare(mine).bind(home.id, actor.email).first<{ id: string }>();
  if (found) return { id: found.id };
  const id = uuid(), t = now();
  const [res] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO rentals (id, listing_id, status, created_at, updated_at) SELECT ?3, ?1, 'open', ?4, ?4
       WHERE NOT EXISTS (${mine}) AND (SELECT COUNT(*) FROM rentals r JOIN rental_people p ON p.rental_id = r.id WHERE p.email = ?2 AND p.lead = 1 AND r.status NOT IN ('registered','closed')) < ?5`,
    ).bind(home.id, actor.email, id, t, MAX_ASKS),
    env.DB.prepare("INSERT INTO rental_people (rental_id, email, lead, state, created_at) SELECT ?, ?, 1, 'joined', ? WHERE changes() > 0").bind(id, actor.email, t),
  ]);
  if (!res.meta.changes) {
    const other = await env.DB.prepare(mine).bind(home.id, actor.email).first<{ id: string }>();
    if (other) return { id: other.id };
    throw new HttpError(429, 'quota', `You can ask for ${MAX_ASKS} homes at a time. Withdraw one of the others first.`);
  }
  return { id };
}

/** An agreement that was made before, or somewhere else: the owner keeps its papers here, and its tenants open them once each has said that it is theirs. */
export async function addExisting(env: Env, actor: Actor, body: Record<string, any>) {
  assertInPerson(actor);
  const home = await env.DB.prepare("SELECT id FROM listings WHERE id = ? AND owner_id = ? AND status != 'archived'").bind(String(body.home ?? ''), actor.id).first<{ id: string }>();
  if (!home) throw new HttpError(404, 'not_found', 'Listing not found');
  const terms = Terms.pick({ start: true, months: true, rent: true, deposit: true }).required().safeParse({ start: body.start, months: body.months, rent: body.rent, deposit: body.deposit });
  if (!terms.success) throw invalid(terms.error.issues);
  const registration = body.registration ? Registration.safeParse(body.registration) : null;
  if (registration && !registration.success) throw invalid(registration.error.issues);
  const emails = Email.array().min(1).max(MAX_TENANTS).safeParse(body.emails);
  if (!emails.success) throw new HttpError(400, 'invalid_input', `Add the email address of each tenant, up to ${MAX_TENANTS}`, emails.error.issues);
  const people = [...new Set(emails.data)];
  if (people.includes(actor.email)) throw new HttpError(400, 'invalid_input', 'That is your own address. Add the tenants only.');
  const id = uuid(), t = now();
  // Tenants who live there already are not asked to move in. The owner can still add those steps by hand.
  const moveIn = await copyPlan(env, home.id, id, terms.data.start < today());
  await env.DB.batch([
    env.DB.prepare("INSERT INTO rentals (id, listing_id, status, terms, move_in, created_at, updated_at, registered_at) VALUES (?, ?, 'registered', ?, ?, ?, ?, ?)").bind(id, home.id, await seal(env, { ...terms.data, ...(registration ? { registration: registration.data } : {}) }, inTerms(id)), moveIn, t, t, t),
    logIfChanged(env, actor, 'rental:add_existing', { id, listing_id: home.id }),
    ...people.map((e) => env.DB.prepare("INSERT INTO rental_people (rental_id, email, state, created_at) VALUES (?, ?, 'invited', ?)").bind(id, e, t)),
  ]);
  return { id };
}

/** The home as its listing describes it, in the words of an agreement. */
function placeOf(h: ListingRow): NonNullable<Terms['premises']> {
  const d = parse(h.data), state = SITE.cities.find((x) => x.name.toLowerCase() === h.city?.toLowerCase())?.state ?? stateOfPin(d.location?.pincode);
  return Object.fromEntries(Object.entries({
    flat: parse(h.private).flatNumber, floor: d.unit?.floor, building: h.society, areaSqft: d.unit?.carpetAreaSqft ? Math.round(d.unit.carpetAreaSqft) : null, address: d.location?.line || [h.society, h.locality, h.city].filter(Boolean).join(', '), district: h.city, state, pincode: d.location?.pincode,
  }).filter(([, v]) => v !== undefined && v !== null && v !== ''));
}

/** What we know about the home already, and what the last agreement on it said: a first draft of the terms. */
async function startingTerms(env: Env, c: Ctx): Promise<Terms> {
  const d = parse(c.home.data), wish = parse(c.r.wish) as Wish, known = placeOf(c.home);
  const last = await env.DB.prepare("SELECT id, terms FROM rentals WHERE listing_id = ? AND id != ? AND terms IS NOT NULL ORDER BY updated_at DESC LIMIT 1").bind(c.home.id, c.r.id).first<{ id: string; terms: string }>();
  const old: Terms = last ? await unseal<Stored>(env, last.terms, inTerms(last.id)).catch(() => ({})) : {};
  const tenantsPay = d.rental?.maintenanceIncluded !== true && !!d.rental?.maintenanceMonthly;
  const draft = {
    months: 11, dueDay: 5, notice: 1, lockIn: 0, maintenanceBy: tenantsPay ? 'tenant' : 'owner', ...(tenantsPay ? { maintenance: d.rental.maintenanceMonthly } : {}), costsBy: 'both', depositBy: 'bank', refundDays: 7, repairLimit: 1000, lateInterest: 12, pets: d.rental?.petsAllowed ?? false, place: c.home.city ?? undefined, items: [...(d.unit?.furnishingItems ?? []), ...(d.amenities?.unit ?? [])],
    ...(d.rental?.leaseTermMonths ? { months: d.rental.leaseTermMonths } : {}), ...(d.rental?.lockInMonths != null ? { lockIn: d.rental.lockInMonths } : {}), ...(d.rental?.noticeMonths != null ? { notice: d.rental.noticeMonths } : {}),
    ...(d.rental?.annualEscalationPercent ? { renewalPercent: d.rental.annualEscalationPercent } : {}),
    ...Object.fromEntries((['dueDay', 'notice', 'lockIn', 'maintenanceBy', 'maintenance', 'costsBy', 'refundDays', 'repairLimit', 'lateInterest', 'pets', 'ownerAbroad', 'side', 'items', 'extra', 'yearlyRise', 'renewalPercent', 'place'] as const).filter((k) => old[k] !== undefined).map((k) => [k, old[k]])),
    premises: { ...known, ...old.premises },
    ...(c.home.rent ? { rent: c.home.rent } : {}), ...(d.rental?.securityDeposit != null ? { deposit: d.rental.securityDeposit } : {}),
    ...(wish.moveIn ? { start: wish.moveIn } : {}), ...(wish.months ? { months: wish.months } : {}), ...(wish.others?.length ? { others: wish.others } : {}),
  };
  const ok = Terms.safeParse(draft);
  if (ok.success) return ok.data;
  // Imported homes can hold longer words than an agreement takes: leave out what does not fit.
  const bad = new Set(ok.error.issues.map((i) => String(i.path[0])));
  return Terms.parse(Object.fromEntries(Object.entries(draft).filter(([k]) => !bad.has(k))));
}

/** The home is let: every other request for it is over, and it leaves the site if it was still on it. */
const letHome = (env: Env, actor: Actor, r: Row, t: string) => [
  env.DB.prepare(`UPDATE rentals SET status = 'closed', note = 'This home was let to somebody else.', terms = NULL, frozen = NULL, updated_at = ?2 WHERE listing_id = ?3 AND id != ?1 AND status IN ('open','sent') AND ${NOW_IN('registered')}`).bind(r.id, t, r.listing_id),
  env.DB.prepare(`UPDATE listings SET status = 'rented', updated_at = ?2 WHERE id = ?3 AND status IN ('published','paused') AND published_at IS NOT NULL AND ${NOW_IN('registered')}`).bind(r.id, t, r.listing_id),
  env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id) SELECT ?, ?, ?, 'availability:rented', ? WHERE changes() > 0").bind(t, actor.id, actor.via, r.listing_id),
];

/** A payment that comes into the draft, or leaves it, changes its words: then everybody reads it again. */
async function onRecord(env: Env, c: Ctx, change: (lines: Line[], about: About) => Promise<unknown>) {
  const terms = await termsOf(env, c.r), before = await linesOf(env, c, terms), stay = c.r.status === 'registered' ? await stayOf(env, c, terms, before) : null;
  await change(before, { ...aroundMoney(c.r, stay), of: terms.deposit ?? null });
  if (c.r.status !== 'reading') return;
  const words = (lines: Line[]) => JSON.stringify(paidBefore(lines));
  if (words(before) !== words(await linesOf(env, c, terms))) await env.DB.prepare('UPDATE rental_people SET agreed = NULL WHERE rental_id = ?').bind(c.r.id).run();
}
const text = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
type Body = Record<string, any>;
type Step = (env: Env, actor: Actor, c: Ctx, b: Body) => Promise<unknown>;

const steps: Record<string, Step> = {
  // ---- the tenants ----
  async visit(env, actor, c, b) {
    needLead(c, ['open']);
    const v = Visit.safeParse({ on: b.on, slot: b.slot });
    if (!v.success) throw invalid(v.error.issues);
    if (v.data.on < today()) throw new HttpError(400, 'invalid_input', 'Pick a day that is still to come');
    const d = await readDetails(env, actor.id);
    if (!d?.name || !d.phone) throw new HttpError(400, 'incomplete', 'Add your name and mobile number first, so the owner can reach you', { gaps: ['name', 'phone'] });
    await move(env, actor, c.r, 'visit', { visit_on: v.data.on, visit_slot: v.data.slot, visit_ok: null });
  },
  async send(env, actor, c, b) {
    needLead(c, ['open']);
    const w = Wish.required({ moveIn: true, months: true }).safeParse({ moveIn: b.moveIn, months: b.months, ...(b.note ? { note: b.note } : {}), ...(b.others?.length ? { others: b.others } : {}) });
    if (!w.success) throw invalid(w.error.issues);
    const gaps = gapsIn(await readDetails(env, actor.id), 'tenant');
    if (gaps.length) throw new HttpError(400, 'incomplete', 'Finish your own details first', { gaps });
    if (c.home.status !== 'published') throw new HttpError(409, 'not_open', 'This home is not open any more');
    await move(env, actor, c.r, 'send', { status: 'sent', wish: JSON.stringify(w.data), sent_at: now(), note: null });
  },
  async invite(env, actor, c, b) {
    if (c.part === 'owner') need(c, 'owner', ['registered']);
    else needLead(c, ['open', 'sent', 'chosen']);
    const email = Email.safeParse(b.email);
    if (!email.success) throw new HttpError(400, 'invalid_input', 'That does not look like an email address');
    if (email.data === actor.email) throw new HttpError(400, 'invalid_input', 'That is your own address');
    const owner = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(c.owner.id).first<{ email: string }>();
    if (email.data === owner?.email) throw new HttpError(400, 'invalid_input', 'That is the owner of this home');
    if (c.people.some((p) => p.email === email.data)) throw new HttpError(409, 'already', 'This person is on the list already');
    if (c.people.length >= MAX_TENANTS) throw new HttpError(429, 'quota', `An agreement here takes up to ${MAX_TENANTS} tenants`);
    // No hint whether the address has an account: the answer is the same either way, and a name shows only after that person accepts.
    await move(env, actor, c.r, 'invite', {}, [env.DB.prepare("INSERT INTO rental_people (rental_id, email, state, created_at) SELECT ?, ?, 'invited', ? WHERE changes() > 0").bind(c.r.id, email.data, now())]);
  },
  async remove(env, actor, c, b) {
    if (c.part === 'owner') need(c, 'owner', ['registered']);
    else needLead(c, ['open', 'sent', 'chosen']);
    const p = c.people.find((x) => x.email === String(b.email ?? '').toLowerCase());
    if (!p || p.lead) throw new HttpError(404, 'not_found', 'This person is not on the list');
    if (c.part === 'owner' && p.state === 'joined') throw new HttpError(409, 'joined', 'This person said yes, so the papers and payments stay open to them');
    if (c.part === 'owner' && c.people.length === 1) throw new HttpError(409, 'last', 'An agreement needs at least one tenant');
    await move(env, actor, c.r, 'remove', {}, [env.DB.prepare('DELETE FROM rental_people WHERE rental_id = ? AND email = ? AND lead = 0 AND changes() > 0').bind(c.r.id, p.email), openPolice(env, c.r.id)]);
  },
  async join(env, actor, c) {
    need(c, 'invited', TO_ANSWER);
    await move(env, actor, c.r, 'join', {}, [env.DB.prepare("UPDATE rental_people SET state = 'joined' WHERE rental_id = ? AND email = ? AND changes() > 0").bind(c.r.id, actor.email)]);
  },
  async leave(env, actor, c) {
    need(c, ['invited', 'tenant'], ['open', 'sent', 'chosen', 'reading', ...(c.part === 'invited' ? (['registered', 'closed'] as Status[]) : [])]);
    if (c.me?.lead) throw new HttpError(409, 'lead', 'You asked for this home, so withdraw the request instead');
    await move(env, actor, c.r, 'leave', c.r.status === 'reading' ? { status: 'chosen' } : {}, [env.DB.prepare('DELETE FROM rental_people WHERE rental_id = ? AND email = ? AND changes() > 0').bind(c.r.id, actor.email), readAgain(env, c.r.id), openPolice(env, c.r.id)]);
    return { left: true };
  },
  async withdraw(env, actor, c) {
    needLead(c, ['open', 'sent', 'chosen', 'reading']);
    await move(env, actor, c.r, 'withdraw', { status: 'closed', terms: null, frozen: null, note: 'The tenants withdrew their request.' });
  },
  async agree(env, actor, c, b) {
    need(c, 'tenant', ['reading']);
    const terms = await termsOf(env, c.r), lines = await linesOf(env, c, terms), version = await versionOf(c, await dealNow(env, c, terms, lines));
    if (b.version !== version) throw new HttpError(409, 'changed', 'The draft changed after you opened it. Read the new version first.');
    // Not through move(): two tenants may agree in the same second. The version they agreed to is checked again before filing.
    const [res] = await env.DB.batch([
      env.DB.prepare(`UPDATE rental_people SET agreed = ?3, note = NULL WHERE rental_id = ?1 AND email = ?2 AND ${NOW_IN('reading')}`).bind(c.r.id, actor.email, version),
      logIfChanged(env, actor, 'rental:agree', c.r),
    ]);
    if (!res.meta.changes) throw conflict();
    await agreeToPaid(env, actor, c.r, lines);
  },
  async ask(env, actor, c, b) {
    need(c, 'tenant', ['reading']);
    const note = text(b.note);
    if (!note) throw new HttpError(400, 'invalid_input', 'Say what should change');
    const [res] = await env.DB.batch([
      env.DB.prepare(`UPDATE rental_people SET note = ?3, agreed = NULL WHERE rental_id = ?1 AND email = ?2 AND ${NOW_IN('reading')}`).bind(c.r.id, actor.email, note),
      logIfChanged(env, actor, 'rental:ask', c.r),
    ]);
    if (!res.meta.changes) throw conflict();
  },

  // ---- the owner ----
  async answer(env, actor, c, b) {
    need(c, 'owner', ['open']);
    if (typeof b.ok !== 'boolean') throw new HttpError(400, 'invalid_input', 'Say yes or no');
    await move(env, actor, c.r, 'answer_visit', { visit_ok: b.ok ? 1 : 0 });
  },
  async choose(env, actor, c) {
    need(c, 'owner', ['sent']);
    await move(env, actor, c.r, 'choose', { status: 'chosen', terms: await seal(env, await startingTerms(env, c), inTerms(c.r.id)), note: null });
  },
  async unchoose(env, actor, c) {
    need(c, 'owner', ['chosen', 'reading']);
    await move(env, actor, c.r, 'unchoose', { status: 'sent', partner_id: null, partner_fee: null, partner_charges: null }, [readAgain(env, c.r.id), env.DB.prepare(`DELETE FROM police WHERE rental_id = ?1 AND ${NOW_IN('sent')}`).bind(c.r.id)]);
  },
  async decline(env, actor, c, b) {
    need(c, 'owner', ['open', 'sent']);
    await move(env, actor, c.r, 'decline', { status: 'closed', terms: null, frozen: null, note: text(b.note) || 'The owner went ahead with somebody else.' });
  },
  /** Every save replaces the terms, so the form sends all of them. */
  async terms(env, actor, c, b) {
    need(c, 'owner', ['chosen', 'reading']);
    const t = Terms.safeParse(b.terms);
    if (!t.success) throw invalid(t.error.issues);
    const all = await allPartners(env), partner = pick(all, b.partner, 'registers'), police = pick(all, b.police, 'police'), fees = feesOf(partner, police);
    const { depositPaid: _, ...terms } = t.data; // what was paid stands in the record
    await move(env, actor, c.r, 'terms', { terms: await seal(env, terms, inTerms(c.r.id)), partner_id: partner?.id ?? null, partner_fee: fees.registration, partner_charges: fees.charges ? 1 : 0 }, [namePolice(env, c.r.id, police?.id ?? c.owner.id, fees.police), askAgain(env, c.r.id)]);
  },
  async share(env, actor, c) {
    need(c, 'owner', ['chosen']);
    const gaps = gapsOf(c, await dealNow(env, c, await termsOf(env, c.r)));
    if (!complete(gaps)) throw new HttpError(400, 'incomplete', 'Something is still missing', { gaps });
    await move(env, actor, c.r, 'share', { status: 'reading', note: null }, [askAgain(env, c.r.id)]);
  },
  async file(env, actor, c) {
    need(c, 'owner', ['reading']);
    const deal = await dealNow(env, c, await termsOf(env, c.r)), version = await versionOf(c, deal);
    if (!complete(gapsOf(c, deal)) || c.people.some((p) => p.agreed !== version)) throw new HttpError(409, 'not_agreed', 'Not every tenant has agreed to this version yet');
    const all = await allPartners(env), there = (who: string | null, does: 'registers' | 'police') => all.some((p) => p.id === who && p[does]);
    if ((c.r.partner_id && !there(c.r.partner_id, 'registers')) || (withBroker(c.r, c.owner.id) && !there(c.r.police_id, 'police'))) throw new HttpError(409, 'no_partner', 'A partner you picked is not available any more. Change the terms and pick another one.');
    await move(env, actor, c.r, 'file', { status: 'filing', frozen: await seal(env, { deal, words: { hidden: buildDraft(deal, false), full: buildDraft(deal, true) } } satisfies Frozen, inFrozen(c.r.id)), note: null });
  },
  async takeback(env, actor, c) {
    need(c, 'owner', ['filing']);
    await move(env, actor, c.r, 'takeback', { status: 'chosen', frozen: null, note: null }, [readAgain(env, c.r.id)]);
  },

  // ---- both: the record of payments (services/deposit.ts) ----
  async pay(env, actor, c, b) {
    need(c, ['owner', 'tenant'], [...WRITES, 'closed'] as Status[]);
    await onRecord(env, c, (lines, about) => addLine(env, actor, c.r, c.part as Side, b, lines, about));
  },
  /** Yes, no, keep or strike, to one line. Also after a deal came to nothing, because a token may have been paid. */
  async line(env, actor, c, b) {
    need(c, ['owner', 'tenant'], [...WRITES, 'sent', 'closed'] as Status[]);
    await onRecord(env, c, (lines) => answerLine(env, actor, c.r, c.part as Side, b, lines));
  },

  // ---- moving in and out ----
  /** The owner's list for this agreement alone. Every save replaces it, and a step that stays keeps its ticks. */
  async movein(env, actor, c, b) {
    need(c, 'owner', ['registered']);
    if ((b.revision ?? null) !== listVersion(c.r)) throw new HttpError(409, 'conflict', 'These steps changed after you opened them, maybe in another tab. Press Cancel, look at the newer list, and change that one.');
    const { sealed, ids } = await editSteps(env, c.r, b.steps);
    await move(env, actor, c.r, 'move_in', { move_in: sealed }, [env.DB.prepare('DELETE FROM move_ticks WHERE rental_id = ? AND step_id NOT IN (SELECT value FROM json_each(?)) AND changes() > 0').bind(c.r.id, JSON.stringify(ids))]);
  },
  /** Not through move(): two people may tick in the same second. */
  async tick(env, actor, c, b) {
    need(c, ['owner', 'tenant'], ['registered']);
    const step = ownStep(await stepsOf(env, c.r), b.id, c.part === 'owner');
    const [wrote] = await env.DB.batch([tickIfStands(env, c.r, step.id, actor.id, c.part === 'owner'), logIfChanged(env, actor, 'rental:tick', c.r)]);
    // Nothing written: either it was ticked before, which is fine, or the list or the people changed meanwhile.
    if (!wrote.meta.changes && !(await env.DB.prepare('SELECT 1 AS x FROM move_ticks WHERE rental_id = ? AND step_id = ? AND user_id = ?').bind(c.r.id, step.id, actor.id).first())) throw conflict();
  },
  /** Each person takes back only their own tick. */
  async untick(env, actor, c, b) {
    need(c, ['owner', 'tenant'], ['registered']);
    const step = ownStep(await stepsOf(env, c.r), b.id, c.part === 'owner');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM move_ticks WHERE rental_id = ? AND step_id = ? AND user_id = ?').bind(c.r.id, step.id, actor.id),
      logIfChanged(env, actor, 'rental:untick', c.r),
    ]);
  },

  // ---- whoever files it ----
  async return(env, actor, c, b) {
    need(c, 'partner', ['filing']);
    const note = text(b.note);
    if (!note) throw new HttpError(400, 'invalid_input', 'Say what needs fixing');
    await move(env, actor, c.r, 'return', { status: 'chosen', frozen: null, note }, [readAgain(env, c.r.id)]);
    return { left: true };
  },
  async done(env, actor, c, b) {
    need(c, c.r.partner_id ? 'partner' : 'owner', ['filing']);
    const reg = Registration.safeParse({ number: b.number, on: b.on });
    if (!reg.success) throw new HttpError(400, 'invalid_input', 'Add the registration number and the date', reg.error.issues);
    const paper = await env.DB.prepare("SELECT 1 AS x FROM papers WHERE rental_id = ? AND kind = 'agreement'").bind(c.r.id).first();
    if (!paper) throw new HttpError(400, 'incomplete', 'Add the registered agreement as a PDF first');
    const terms: Stored = { ...(await termsOf(env, c.r)), registration: reg.data };
    const t = now();
    await move(env, actor, c.r, 'done', { status: 'registered', terms: await seal(env, terms, inTerms(c.r.id)), move_in: await copyPlan(env, c.r.listing_id, c.r.id), frozen: null, note: null, registered_at: t }, [
      ...letHome(env, actor, c.r, t),
      // The version everybody agreed to names who tells the police, so that person can start now.
      env.DB.prepare('UPDATE rental_people SET police_ok = (SELECT who_id FROM police WHERE rental_id = ?1) WHERE rental_id = ?1 AND EXISTS (SELECT 1 FROM rentals WHERE id = ?1 AND registered_at = ?2)').bind(c.r.id, t),
      openPolice(env, c.r.id),
    ]);
    return c.part === 'partner' && c.r.police_id !== actor.id ? { left: true } : undefined;
  },

  // ---- telling the police, once it is registered ----
  /** The owner names who does it, or takes it back by naming somebody else. Tenants who never said yes to that person are asked first. */
  async police(env, actor, c, b) {
    need(c, 'owner', ['registered']);
    const police = pick(await allPartners(env), b.who, 'police'), who = police?.id ?? c.owner.id;
    if (who === c.r.police_id && ['picked', 'open'].includes(c.r.police_state!)) return;
    // One price for both services was agreed with this broker before: the police are in it.
    const paid = !!police && police.id === c.r.partner_id && police.fees.both != null && police.fees.both === c.r.partner_fee;
    await move(env, actor, c.r, 'police', {}, [namePolice(env, c.r.id, who, paid ? 0 : feesOf(null, police).police), openPolice(env, c.r.id)]);
  },
  /** A tenant lets the person who was named have their details. */
  async allow(env, actor, c, b) {
    need(c, 'tenant', ['registered']);
    if (!c.r.police_id || b.who !== c.r.police_id) throw conflict();
    const gaps = gapsIn(await readDetails(env, actor.id), 'tenant');
    if (gaps.length) throw new HttpError(400, 'incomplete', 'Finish your own details first', { gaps });
    // Not through move(): two tenants may say yes in the same second.
    const [res] = await env.DB.batch([
      env.DB.prepare("UPDATE rental_people SET police_ok = CASE WHEN instr(COALESCE(police_ok, ''), ?3) THEN police_ok ELSE TRIM(COALESCE(police_ok, '') || ' ' || ?3) END WHERE rental_id = ?1 AND email = ?2 AND EXISTS (SELECT 1 FROM police WHERE rental_id = ?1 AND who_id = ?3 AND state IN ('picked','open'))").bind(c.r.id, actor.email, c.r.police_id),
      logIfChanged(env, actor, 'rental:allow', c.r),
      openPolice(env, c.r.id),
    ]);
    if (!res.meta.changes) throw conflict();
  },
  async policeReturn(env, actor, c, b) {
    need(c, 'partner', ['registered']);
    const note = text(b.note);
    if (!note) throw new HttpError(400, 'invalid_input', 'Say what is wrong');
    await endPolice(env, actor, c.r, 'returned', note);
    return { left: true };
  },
  async policeDone(env, actor, c) {
    need(c, 'partner', ['registered']);
    if (!hasReport(await papersOf(env, actor, c.r, c.part))) throw new HttpError(400, 'incomplete', 'Add what the police gave you as a PDF first');
    await endPolice(env, actor, c.r, 'done', null);
    return { left: true };
  },
};

// ---- the way out (services/exit.ts) ----
for (const [name, plan] of Object.entries(EXIT)) steps[name] = async (env, actor, c, b) => {
  need(c, ['owner', 'tenant'], ['registered']);
  const { set, also } = await plan(env, actor, await stayOf(env, c), b);
  await move(env, actor, c.r, name, { owner_done: null, tenants_done: null, ...set }, also);
};

/** The broker's part in telling the police is over. */
const endPolice = (env: Env, actor: Actor, r: Row, state: 'returned' | 'done', note: string | null) =>
  move(env, actor, r, state === 'done' ? 'police_done' : 'police_return', {}, [env.DB.prepare("UPDATE police SET state = ?, note = ?, updated_at = ? WHERE rental_id = ? AND who_id = ? AND state = 'open' AND changes() > 0").bind(state, note, now(), r.id, actor.id)]);

/** One step of a deal. Returns how the deal looks to this person afterwards, or that it is no longer theirs to see. */
export async function act(env: Env, actor: Actor, id: string, step: string, body: Body) {
  if (!Object.hasOwn(steps, step)) throw new HttpError(404, 'not_found', 'There is no such step');
  const c = await load(env, actor, id);
  // Somebody who never answered can still say yes, to read it, or no. Everything else stays as it was on the day it ended.
  if (c.r.ended_at && step !== 'join' && step !== 'leave') throw new HttpError(409, 'ended', 'This stay is over, so nothing in it changes any more');
  return (await steps[step](env, actor, c, body)) ?? getRental(env, actor, id);
}

/** For services/papers.ts: the deal, and whether this person may add or open its papers. */
export async function paperRights(env: Env, actor: Actor, id: string) {
  const c = await load(env, actor, id), { status } = c.r;
  const files = (status === 'filing' || status === 'registered') && (c.part === 'partner' || c.part === 'owner');
  // Whoever only tells the police has the report, and no other paper.
  return { rental: c.r, part: c.part, mayAdd: files, mayOpen: files || (status === 'registered' && c.part === 'tenant'), only: c.part === 'partner' && status === 'registered' ? ('police' as const) : null };
}

/** For services/proofs.ts: the owner and the tenants of a registered agreement, and what a photo or a bill can belong to. */
export async function stayRights(env: Env, actor: Actor, id: string) {
  const c = await load(env, actor, id);
  if (!movesIn(c.part) || c.r.status !== 'registered') throw gone();
  const s = await stayOf(env, c);
  return { rental: c.r, side: s.side, leaving: s.last.leaving, lines: s.lines.map((l) => l.id) };
}

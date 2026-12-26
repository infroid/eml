// Telling people by email and on WhatsApp that it is their turn. Nobody but the app itself starts a message, and only from
// what somebody just did (tellDeal, tellOwner, tellAdmins); the texts are in message-texts.ts.
//
// Each way is off until its secrets are set (docs/messages.md). While a way is off, nothing is sent, kept or queued for it, so
// switching it on never sends anything old. A message that fails is counted and not tried again: the app shows whose turn it is anyway.
import { waitUntil } from 'cloudflare:workers';
import SITE from '../../../site/site.config.json';
import { type Actor, type Env, HttpError } from '../env';
import { assertHumanAdmin, assertInPerson } from '../permissions';
import { b64url, esc, now } from '../util';
import { WAITS_FOR } from './deposit';
import { readDetails } from './details';
import { EXIT_COLUMNS, type ListRow, outlook } from './exit';
import { type Kind, TEMPLATE_LANGUAGE, TEXTS, templateName } from './message-texts';
import { type Tick, inPhase, openSteps, stepsOf } from './move-in';
import { POLICE, type PoliceRow, allowed, policeState } from './police';
import { agreementsOn } from './seal';

type Way = 'email' | 'whatsapp';
const FROM = `${SITE.name} <updates@easymylease.in>`;
const WHATSAPP_API = 'https://graph.facebook.com/v26.0';
/** Resend sends 100 a day free. The same number on WhatsApp costs about ₹14 a day at most (docs/messages.md). */
const DAILY_LIMIT = 100;
/** In a day: to somebody with an account, to an address that somebody else typed, and to all such addresses one person typed. */
const PER_PERSON = 20, PER_STRANGER = 3, STRANGERS_PER_SENDER = 10;
const KEEP_DAYS = 90;

export const waysOn = (env: Env): Record<Way, boolean> => ({ email: (env.RESEND_KEY?.length ?? 0) > 10, whatsapp: (env.WHATSAPP_TOKEN?.length ?? 0) > 10 && (env.WHATSAPP_NUMBER_ID?.length ?? 0) > 5 });
const limitOf = (env: Env, way: Way) => {
  const n = Number.parseInt((way === 'email' ? env.EMAIL_DAILY_LIMIT : env.WHATSAPP_DAILY_LIMIT) ?? '', 10);
  return Number.isNaN(n) ? DAILY_LIMIT : n;
};
const today = () => now().slice(0, 10);

/** Runs after the answer has gone out, so nobody waits for a message and no step fails because of one. Does nothing while both ways are off. */
export function later(env: Env, work: () => Promise<unknown>) {
  const on = waysOn(env);
  if (on.email || on.whatsapp) waitUntil(work().catch((e) => console.error('messages', (e as Error).message)));
}

// ---------- sending one ----------

/** Somebody to tell. Without an id the address was typed by somebody else, and nobody has signed in with it yet. */
interface Person { id: string | null; email: string; email_off: number | null; whatsapp_since: string | null }
/** `about` is what happened: the same person is told about it once. `page` is where the link leads, inside the app. `by`: who did it. */
interface Message { kind: Kind; about: string; home?: string; page: string; by?: string }

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 120);
const hash = async (s: string) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).slice(0, 22);

async function post(url: string, token: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  await res.body?.cancel(); // their answer can repeat the address, so only its number is kept
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

function sendEmail(env: Env, to: Person, m: Message, key: string) {
  const { subject, line } = TEXTS[m.kind];
  const words = line.replace('{home}', () => m.home ?? 'a home'), link = `${env.BASE_URL}/app/${m.page}`;
  const why = to.id ? `To stop these emails: ${env.BASE_URL}/app/#/messages` : 'Sign in with Google at this address. If this is not for you, ignore this email.';
  return post('https://api.resend.com/emails', env.RESEND_KEY!, {
    from: FROM, to: [to.email], reply_to: SITE.contactEmail, subject,
    text: `${words}\n\n${link}\n\n${why}`,
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:24px;font:17px/1.5 'Segoe UI',system-ui,sans-serif;color:#06303a"><p style="margin:0 0 24px">${esc(words)}</p><p style="margin:0 0 32px"><a href="${esc(link)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0d4a57;color:#ffffff;text-decoration:none">Open ${SITE.name}</a></p><p style="margin:0;font-size:14px;color:#3f6670">${esc(why)}</p></body></html>`,
  }, { 'Idempotency-Key': key });
}

const sendWhatsApp = (env: Env, phone: string, m: Message) =>
  post(`${WHATSAPP_API}/${env.WHATSAPP_NUMBER_ID}/messages`, env.WHATSAPP_TOKEN!, {
    messaging_product: 'whatsapp', to: `91${phone}`, type: 'template',
    template: {
      name: templateName(m.kind), language: { code: TEMPLATE_LANGUAGE },
      ...(TEXTS[m.kind].line.includes('{home}') ? { components: [{ type: 'body', parameters: [{ type: 'text', text: m.home ?? 'a home' }] }] } : {}),
    },
  });

/** Writes the message down first, in one statement with the limits, so two requests at once can neither send it twice nor pass a limit. */
async function deliver(env: Env, way: Way, to: Person, m: Message, send: (key: string) => Promise<void>) {
  const who = await hash(to.email), key = `${way}:${m.kind}:${m.about}:${who}`;
  const sentToday = 'SELECT COUNT(*) FROM messages WHERE day = ?2 AND way = ?3';
  const claimed = await env.DB.prepare(
    `INSERT INTO messages (key, day, way, who, typed_by) SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (${sentToday}) < ?6 AND (${sentToday} AND who = ?4) < ?7 AND (?5 IS NULL OR (${sentToday} AND typed_by = ?5) < ${STRANGERS_PER_SENDER}) ON CONFLICT DO NOTHING`,
  ).bind(key, today(), way, who, to.id ? null : (m.by ?? null), limitOf(env, way), to.id ? PER_PERSON : PER_STRANGER).run();
  if (!claimed.meta.changes) return;
  const failed = await send(key).then(() => null, (e: Error) => (/^HTTP \d+$/.test(e.message) ? e.message : e.name));
  await env.DB.prepare('UPDATE messages SET state = ?2, error = ?3 WHERE key = ?1').bind(key, failed ? 'failed' : 'sent', failed).run();
}

async function tell(env: Env, to: Person, m: Message) {
  const on = waysOn(env);
  const phone = on.whatsapp && to.id && to.whatsapp_since ? await phoneOf(env, to.id) : null;
  await Promise.all([
    on.email && !to.email_off && deliver(env, 'email', to, m, (key) => sendEmail(env, to, m, key)),
    phone && deliver(env, 'whatsapp', to, m, () => sendWhatsApp(env, phone, m)),
  ]);
}
/** The number in the person's own details. We keep no second copy, so deleting the details also ends the WhatsApp messages. */
const phoneOf = async (env: Env, userId: string) => (agreementsOn(env) ? ((await readDetails(env, userId))?.phone ?? null) : null);

// ---------- who hears about what ----------

const PERSON = 'u.id, u.email, u.email_off, u.whatsapp_since';

interface Deal {
  status: string; asked: boolean; owner: Person[]; partner: Person[]; tenants: Person[]; lead: Person[]; invited: Person[]; allAgreed: boolean; toDo: Person[];
  /** Who tells the police, once it is theirs to do. */ police: Person[]; /** Tenants who are asked whether that person may have their details. */ asks: Person[]; /** The side that did not take the step. */ others: Person[];
}
type Telling = [Kind, Person[]][];
/** After each step of a deal (services/rentals.ts), seen as it stands afterwards. A step that is not here tells nobody. */
const AFTER: Record<string, (d: Deal) => Telling> = {
  visit: (d) => [['visit_asked', d.owner]],
  answer: (d) => [['visit_answered', d.lead]],
  invite: (d) => [['invited', d.invited]],
  existing: (d) => [['invited', d.invited]],
  send: (d) => [['request_sent', d.owner]],
  choose: (d) => [['chosen', d.tenants]],
  unchoose: (d) => [['stepped_back', d.tenants]],
  share: (d) => [['draft_ready', d.tenants]],
  terms: (d) => (d.status === 'reading' ? [['draft_ready', d.tenants]] : []),
  ask: (d) => [['change_asked', d.owner]],
  agree: (d) => (d.status === 'reading' && d.allAgreed ? [['all_agreed', d.owner]] : []),
  leave: (d) => (d.status === 'chosen' ? [['tenant_left', d.owner]] : []),
  file: (d) => [['to_register', d.partner]],
  return: (d) => [['sent_back', d.owner]],
  done: (d) => [['registered', [...d.owner, ...d.tenants]], ['police_to_do', d.police.filter((p) => !d.owner.includes(p))]], // one message is enough for the owner
  police: (d) => [['police_allow', d.asks], ['police_to_do', d.police]],
  allow: (d) => [['police_to_do', d.police]], // open after the last yes
  policeReturn: (d) => [['police_back', d.owner]],
  policeDone: (d) => [['police_done', [...d.owner, ...d.tenants]]],
  movein: (d) => [['steps_waiting', d.toDo]], // the list that comes with `done` needs no message of its own
  pay: (d) => [['payment_waits', d.toDo]],
  line: (d) => [['payment_waits', d.toDo]], // not after a yes, unless something else there waits
  notice: (d) => [['last_day', d.others]],
  noticeAnswer: (d) => [['last_day_answered', d.others]],
  handover: (d) => [['handover_waits', d.toDo]],
  settle: (d) => [['closing', d.toDo]],
  decline: (d) => [['over', d.tenants]],
  withdraw: (d) => [['over', d.asked ? [...d.owner, ...d.tenants] : d.tenants]], // the owner never saw a request that was not sent
  let: (d) => [['over', d.tenants]], // the home went to somebody else
};

/** Tells whoever comes next in a deal that `step` just happened. Never the person who took it. */
export async function tellDeal(env: Env, actor: Actor, id: string, step: string): Promise<void> {
  if (!Object.hasOwn(AFTER, step)) return;
  const r = await env.DB.prepare(
    `SELECT r.id, r.move_in, r.listing_id, r.status, r.visit_on, r.sent_at, r.partner_id, r.registered_at, r.updated_at, l.owner_id, l.title, l.published_at, ${POLICE} FROM rentals r JOIN listings l ON l.id = r.listing_id LEFT JOIN police v ON v.rental_id = r.id LEFT JOIN users q ON q.id = v.who_id WHERE r.id = ?`,
  ).bind(id).first<Record<'id' | 'listing_id' | 'status' | 'updated_at' | 'owner_id' | 'title', string> & Record<'visit_on' | 'sent_at' | 'partner_id' | 'registered_at' | 'published_at' | 'move_in', string | null> & PoliceRow>();
  if (!r) return;
  const [members, tenants] = await env.DB.batch([
    env.DB.prepare(`SELECT ${PERSON} FROM users u WHERE u.id IN (?, ?, ?) AND u.disabled = 0`).bind(r.owner_id, r.partner_id, r.police_id),
    env.DB.prepare(`SELECT ${PERSON.replace('u.email,', 'p.email,')}, p.lead, p.state, p.agreed, p.police_ok, u.disabled FROM rental_people p LEFT JOIN users u ON u.email = p.email WHERE p.rental_id = ?`).bind(id),
  ]);
  const known = members.results as unknown as Person[], everybody = tenants.results as unknown as (Person & { lead: number; state: string; agreed: string | null; police_ok: string | null; disabled: number | null })[];
  const people = everybody.filter((p) => !p.disabled), joined = people.filter((p) => p.state === 'joined');
  const owner = known.filter((p) => p.id === r.owner_id), inList = await waitsInList(env, step, r, actor.id === r.owner_id ? 'tenant' : 'owner', owner, joined);
  const police = policeState(r, r.owner_id, false);
  const deal: Deal = {
    status: r.status, asked: !!(r.visit_on || r.sent_at), owner, partner: known.filter((p) => p.id === r.partner_id),
    tenants: joined, lead: joined.filter((p) => p.lead), invited: people.filter((p) => p.state === 'invited'), allAgreed: everybody.every((p) => p.agreed), toDo: inList?.who ?? [],
    police: police === 'open' ? known.filter((p) => p.id === r.police_id) : [], asks: police === 'picked' ? joined.filter((p) => !allowed(p.police_ok, r.police_id)) : [], others: actor.id === r.owner_id ? joined : owner,
  };
  // Its title was read by an admin before anybody else sees it. The title of a home that never went live could say anything.
  const home = r.published_at ? oneLine(r.title) : undefined;
  await Promise.all(AFTER[step](deal).flatMap(([kind, to]) => to.filter((p) => p.email !== actor.email).map((p) =>
    tell(env, p, { kind, home, by: actor.id, page: `#/rental/${id}`, about: kind === 'invited' ? id : `${id}:${inList ? `${inList.what}:${today()}` : r.updated_at}` })))); // added, taken off and added again: one message
  if (step !== 'done') return;
  const { results } = await env.DB.prepare("SELECT id FROM rentals WHERE listing_id = ? AND id != ? AND status = 'closed' AND updated_at >= ?").bind(r.listing_id, id, r.registered_at).all<{ id: string }>();
  await Promise.all(results.map((x) => tellDeal(env, actor, x.id, 'let')));
}

/** For a step that changed a list inside a deal: who has something to do there now, and what it is. They hear about the same thing
 * once a day, however often the list changes. `side` is the side that did not take the step. */
async function waitsInList(env: Env, step: string, r: { id: string; move_in: string | null }, side: 'owner' | 'tenant', owner: Person[], tenants: Person[]): Promise<{ who: Person[]; what: string } | null> {
  if (step === 'movein') {
    const row = await env.DB.prepare(`SELECT r.id, r.listing_id, ${EXIT_COLUMNS} FROM rentals r WHERE r.id = ?`).bind(r.id).first<ListRow>();
    const steps = inPhase(await stepsOf(env, r), (await outlook(env, row!, 'tenant')).leaving ? 'out' : 'in'), { results } = await env.DB.prepare('SELECT step_id, user_id, at FROM move_ticks WHERE rental_id = ?').bind(r.id).all<any>();
    return { who: tenants.filter((p) => p.id && openSteps(steps, results as Tick[], p.id, false) > 0), what: 'steps' };
  }
  if (step === 'handover' || step === 'settle') return { who: side === 'owner' ? owner : tenants, what: step };
  if (step !== 'pay' && step !== 'line') return null;
  const first = await env.DB.prepare(`SELECT id, state FROM money_lines WHERE rental_id = ? AND ${WAITS_FOR(`'${side}'`)} ORDER BY rowid LIMIT 1`).bind(r.id).first<{ id: string; state: string }>();
  return { who: !first ? [] : side === 'owner' ? owner : tenants, what: `${first?.id}:${first?.state}` };
}

/** Tells the owner of a home what became of it, unless they did it themselves. */
export async function tellOwner(env: Env, actor: Actor | null, listingId: string, kind: 'home_approved' | 'home_sent_back' | 'still_free') {
  const h = await env.DB.prepare(`SELECT ${PERSON}, l.title, l.updated_at, COALESCE(l.last_confirmed_at, l.published_at) AS since FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.id = ? AND u.disabled = 0`)
    .bind(listingId).first<Person & { title: string; updated_at: string; since: string | null }>();
  if (h && h.id !== actor?.id) await tell(env, h, { kind, home: oneLine(h.title), page: '', about: `${listingId}:${kind === 'still_free' ? h.since : h.updated_at}` });
}

/** Tells every admin that a home waits. */
export async function tellAdmins(env: Env, actor: Actor, listingId: string) {
  const { results } = await env.DB.prepare(`SELECT ${PERSON}, l.submitted_at FROM users u JOIN listings l ON l.id = ? WHERE u.role = 'admin' AND u.disabled = 0`).bind(listingId).all<Person & { submitted_at: string }>();
  await Promise.all(results.filter((p) => p.id !== actor.id).map((p) => tell(env, p, { kind: 'home_waiting', page: '#/admin', about: `${listingId}:${p.submitted_at}` })));
}

/** Daily, from services/tick.ts. */
export const forgetOld = (env: Env) => env.DB.prepare('DELETE FROM messages WHERE day < ?').bind(new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10)).run();

// ---------- what a person chose, and what an admin sees ----------

export async function myChoices(env: Env, actor: Actor) {
  assertInPerson(actor);
  const u = await env.DB.prepare('SELECT email_off, whatsapp_since FROM users WHERE id = ?').bind(actor.id).first<{ email_off: number; whatsapp_since: string | null }>();
  return { on: waysOn(env), email: !u?.email_off, whatsapp: !!u?.whatsapp_since, hasNumber: !!(await phoneOf(env, actor.id)) };
}

export async function saveChoices(env: Env, actor: Actor, body: Record<string, unknown>) {
  assertInPerson(actor);
  const { email, whatsapp } = body;
  if (typeof email !== 'boolean' && typeof whatsapp !== 'boolean') throw new HttpError(400, 'invalid_input', 'Say yes or no');
  if (whatsapp === true && !waysOn(env).whatsapp) throw new HttpError(409, 'way_off', 'We do not write on WhatsApp yet');
  if (whatsapp === true && !(await phoneOf(env, actor.id))) throw new HttpError(400, 'incomplete', 'Add your mobile number under My details first');
  await env.DB.batch([
    ...(typeof email === 'boolean' ? [env.DB.prepare('UPDATE users SET email_off = ? WHERE id = ?').bind(email ? 0 : 1, actor.id)] : []),
    ...(typeof whatsapp === 'boolean' ? [env.DB.prepare('UPDATE users SET whatsapp_since = CASE WHEN ?1 THEN COALESCE(whatsapp_since, ?2) END WHERE id = ?3').bind(whatsapp ? 1 : 0, now(), actor.id)] : []),
  ]);
  return myChoices(env, actor);
}

/** Both ways as they are today, and every text, also as Meta wants it. */
export async function messageStatus(env: Env, actor: Actor) {
  assertHumanAdmin(actor);
  const { results } = await env.DB.prepare("SELECT way, COUNT(*) AS n, SUM(state = 'failed') AS failed FROM messages WHERE day = ? GROUP BY way").bind(today()).all<{ way: Way; n: number; failed: number }>();
  const on = waysOn(env);
  const of = (way: Way) => {
    const r = results.find((x) => x.way === way);
    return { on: on[way], today: r?.n ?? 0, failed: r?.failed ?? 0, limit: limitOf(env, way) };
  };
  return { email: of('email'), whatsapp: of('whatsapp'), texts: Object.entries(TEXTS).map(([kind, t]) => ({ ...t, template: templateName(kind as Kind) })) };
}

// The way out, from the first word about a last day to the end: both sides write, both read the same, and nobody else sees any of it.
import { describe, expect, it } from 'vitest';
import { loadActor } from '../src/services/users';
import { plusDays } from '../src/services/leave';
import { getRental } from '../src/services/rentals';
import { today } from '../src/util';
import { E, JPEG, api, approve, completeListing, user } from './helpers';

type Who = { cookie: string; actor: { id: string; email: string } };
const post = (who: Who, path: string, body: unknown = {}) => api(who.cookie, 'POST', path, body);
const step = (who: Who, id: string, name: string, body: unknown = {}) => post(who, `/api/rentals/${id}/${name}`, body);
const see = async (who: Who, id: string) => (await api(who.cookie, 'GET', `/api/rentals/${id}`)).json;
const row = async (who: Who, id: string) => (await api(who.cookie, 'GET', '/api/rentals')).json.results.find((r: any) => r.id === id);
const day = (n: number) => plusDays(today(), n);
const PDF = new TextEncoder().encode(`%PDF-1.4\n${'made up '.repeat(20)}`);

const FACTS = { notice: 1, lockIn: 0, refundDays: 7 };
const HOME = { on: day(0), keys: 'Two for the door, one for the letter box', meters: [{ name: 'Electricity', reading: '4521' }] };
/** A stay that began 100 days ago, with two tenants who said yes, a third who did not, and a deposit both agree on. */
async function living(rent = {}) {
  const p = { owner: await user('owner@example.com', 'Asha Rao'), lead: await user('meera@example.com', 'Meera Kale'), co: await user('ravi@example.com', 'Ravi Kale'), late: await user('late@example.com', 'Late'), other: await user('other@example.com', 'Other'), admin: await user('admin@example.com', 'Admin') };
  const home = await completeListing(p.owner.cookie);
  const { id } = (await post(p.owner, '/api/rentals/existing', { home, start: day(-100), months: 11, rent: 35000, deposit: 70000, emails: ['meera@example.com', 'ravi@example.com', 'late@example.com'], ...rent })).json;
  for (const who of [p.lead, p.co]) await step(who, id, 'join');
  const { record } = (await step(p.lead, id, 'pay', { what: 'deposit', amount: 70000, on: day(-100), by: 'upi', ref: 'UPI 1' })).json;
  await step(p.owner, id, 'line', { id: record.lines[0].id, say: 'yes' });
  return { ...p, home, id: id as string };
}
type Cast = Awaited<ReturnType<typeof living>>;
/** Both agree that the tenants leave on `last`. */
async function leaving(p: Cast, last = day(0)) {
  const { exit } = (await step(p.lead, p.id, 'notice', { lastDay: last })).json;
  expect((await step(p.owner, p.id, 'noticeAnswer', { id: exit.pending.id, say: 'yes' })).status).toBe(200);
}
async function handedBack(p: Cast) {
  const { exit } = (await step(p.lead, p.id, 'handover', { kind: 'out', ...HOME, note: 'Clean, and every lamp works' })).json;
  expect((await step(p.owner, p.id, 'handoverYes', { kind: 'out', seen: exit.handover.out.seen })).status).toBe(200);
}
const settle = async (who: Who, id: string) => step(who, id, 'settle', { seen: (await see(who, id)).record.height });
const pay = async (who: Who, id: string, body: object) => (await step(who, id, 'pay', { on: today(), ...body })).json.record.lines.at(-1);

describe('the last day', () => {
  it('is named by one side and answered by the other, and nothing of it goes away', async () => {
    const p = await living();
    expect((await see(p.lead, p.id)).exit).toMatchObject({ leaving: false, last: { agreed: true }, notices: [], pending: null, mail: null, mayClose: null });
    expect((await step(p.lead, p.id, 'notice', { lastDay: day(-1) })).status).toBe(400);
    expect((await step(p.lead, p.id, 'notice', { lastDay: day(900) })).status).toBe(400);
    const mine = (await step(p.lead, p.id, 'notice', { lastDay: day(20), why: 'We move to Nashik' })).json.exit;
    expect(mine).toMatchObject({ leaving: true, last: { day: day(20), agreed: false }, pending: { mine: true, state: 'open', who: 'Meera Kale', why: 'We move to Nashik' } });
    expect(mine.mail).toMatchObject({ to: '', subject: expect.stringContaining('Notice for flat B-502') }); // the owner gave no address for notices, so none is shown
    expect([await row(p.owner, p.id), await row(p.co, p.id)]).toMatchObject([{ yourMove: true, exit: { turn: 'notice', last: day(20), agreed: false } }, { yourMove: false, exit: { turn: null } }]);

    const { id } = mine.pending;
    expect((await step(p.co, p.id, 'noticeAnswer', { id, say: 'yes' })).status).toBe(409); // not the tenants' to answer
    expect((await step(p.owner, p.id, 'noticeAnswer', { id, say: 'no' })).status).toBe(400); // no reason
    const no = (await step(p.owner, p.id, 'noticeAnswer', { id, say: 'no', note: 'The agreement asks for a month' })).json.exit;
    expect(no).toMatchObject({ last: { day: day(20), agreed: false }, pending: { state: 'no', answerWho: 'Asha Rao', answerNote: 'The agreement asks for a month' } });
    // The owner names another day. Whoever has not read it cannot answer past it.
    expect((await step(p.owner, p.id, 'notice', { lastDay: day(30) })).status).toBe(409);
    const next = (await step(p.owner, p.id, 'notice', { lastDay: day(30), seen: id })).json.exit;
    expect((await step(p.co, p.id, 'noticeAnswer', { id, say: 'yes' })).status).toBe(409);
    expect((await step(p.co, p.id, 'noticeAnswer', { id: next.pending.id, say: 'yes' })).json.exit).toMatchObject({ last: { day: day(30), agreed: true }, pending: null, notices: [{ state: 'no' }, { state: 'yes', answerWho: 'Ravi Kale' }] });
    // What both agreed on stays until a newer day gets a yes too.
    const later = (await step(p.lead, p.id, 'notice', { lastDay: day(40) })).json.exit;
    expect(later).toMatchObject({ last: { day: day(30), agreed: true }, pending: { lastDay: day(40) } });
    expect((await step(p.owner, p.id, 'noticeBack', { id: later.pending.id })).status).toBe(409);
    expect((await step(p.co, p.id, 'noticeBack', { id: later.pending.id })).json.exit).toMatchObject({ last: { day: day(30), agreed: true }, pending: null, notices: [{}, {}, { state: 'back' }] });
  });

  it('comes from the agreement, or from what the owner copies out of it', async () => {
    const p = await living();
    expect((await see(p.lead, p.id)).exit).toMatchObject({ byHand: true, rules: { state: 'Maharashtra' } });
    expect((await see(p.lead, p.id)).exit.rules.notice).toBeUndefined();
    expect((await step(p.lead, p.id, 'facts', FACTS)).status).toBe(403);
    expect((await step(p.owner, p.id, 'facts', { notice: 1 })).status).toBe(400);
    expect((await step(p.owner, p.id, 'facts', FACTS)).json.exit.rules).toMatchObject({ notice: 1, lockInEnds: null, refundDays: 7 });
    expect((await see(p.owner, p.id)).lease).toMatchObject({ rent: 35000, deposit: 70000 }); // nothing else in it moved
  });

  it('puts the home back on the site from the day after, and not while somebody stays', async () => {
    const p = await living();
    await post(p.owner, `/api/listings/${p.home}/submit`);
    await approve(p.admin.cookie, p.home);
    const open = (to: string) => post(p.owner, `/api/listings/${p.home}/availability`, { to });
    expect((await open('rented')).status).toBe(200);
    expect((await open('available')).json).toMatchObject({ error: 'lived_in' });
    await leaving(p, day(45));
    const back = await open('available');
    expect(back.json).toMatchObject({ status: 'published', rental: { availableFrom: day(46) } });
  });
});

describe('handing over the home', () => {
  it('is one record from both sides, and stays as it is once both agree', async () => {
    const p = await living();
    expect((await step(p.lead, p.id, 'handover', { kind: 'out', ...HOME })).status).toBe(409); // nobody is leaving
    const first = (await step(p.lead, p.id, 'handover', { kind: 'in', ...HOME, on: day(-100), note: 'A scratch on the kitchen door' })).json.exit.handover.in;
    expect(first).toMatchObject({ mine: true, who: 'Meera Kale', notes: { tenant: 'A scratch on the kitchen door' }, waits: false });
    expect((await step(p.lead, p.id, 'handover', { kind: 'in', ...HOME, on: day(1), seen: first.seen })).status).toBe(400);
    expect((await step(p.co, p.id, 'handoverYes', { kind: 'in', seen: first.seen })).status).toBe(409); // the other side says yes, not a co-tenant
    expect(await row(p.owner, p.id)).toMatchObject({ yourMove: true, exit: { turn: 'handover', handover: 'in' } });

    // The owner corrects the meter: now the tenants are asked, and they see what it said before. Their own words stay theirs.
    expect((await step(p.owner, p.id, 'handover', { kind: 'in', ...HOME, on: day(-100) })).status).toBe(409); // has not read it
    const changed = { kind: 'in', on: day(-100), keys: HOME.keys, meters: [{ name: 'Electricity', reading: '4512' }], note: 'The door was fine' };
    const second = (await step(p.owner, p.id, 'handover', { ...changed, seen: first.seen })).json.exit.handover.in;
    expect(second).toMatchObject({ meters: [{ reading: '4512' }], before: { meters: [{ reading: '4521' }] }, notes: { tenant: 'A scratch on the kitchen door', owner: 'The door was fine' } });
    expect((await step(p.lead, p.id, 'handoverYes', { kind: 'in', seen: first.seen })).status).toBe(409);
    expect((await step(p.lead, p.id, 'handoverYes', { kind: 'in', seen: second.seen })).json.exit.handover.in).toMatchObject({ agreedWho: 'Meera Kale', waits: false });
    expect((await step(p.owner, p.id, 'handover', { ...changed, seen: second.seen })).status).toBe(409);
    expect((await E.DB.prepare('SELECT sealed FROM handovers').first<{ sealed: string }>())!.sealed).not.toContain('scratch');
  });

  it('keeps photos that only the owner and the tenants can open', async () => {
    const p = await living();
    const add = (who: Who, about: string, bytes = JPEG) => api(who.cookie, 'POST', `/api/rentals/${p.id}/proofs?about=${about}`, bytes);
    const open = async (who: Who | null, proof: string) => (await api(who?.cookie ?? null, 'GET', `/api/rentals/${p.id}/proofs/${proof}`)).status;
    expect((await add(p.lead, 'out')).status).toBe(400); // not before somebody leaves
    expect((await add(p.lead, 'in', PDF)).status).toBe(400);
    expect((await add(p.lead, 'elsewhere')).status).toBe(400);
    const { seen } = (await step(p.lead, p.id, 'handover', { kind: 'in', ...HOME })).json.exit.handover.in;
    const { id } = (await add(p.owner, 'in')).json;
    expect((await see(p.lead, p.id)).exit).toMatchObject({ proofs: [{ id, about: 'in', who: 'Asha Rao', mine: false }], handover: { in: { waits: true } } }); // a new photo asks again
    expect((await step(p.owner, p.id, 'handoverYes', { kind: 'in', seen })).status).toBe(409);
    expect([await open(p.owner, id), await open(p.co, id), await open(p.late, id), await open(p.other, id), await open(p.admin, id), await open(null, id)]).toEqual([200, 200, 404, 404, 404, 401]);
    const kept = await E.MEDIA.get(`proofs/${p.id}/${id}`, 'arrayBuffer');
    expect(new Uint8Array(kept!).slice(0, 3)).not.toEqual(JPEG.slice(0, 3)); // encrypted
    // Whoever added it takes it out. The line stays, the picture does not.
    const drop = (who: Who, proof = id) => api(who.cookie, 'DELETE', `/api/rentals/${p.id}/proofs/${proof}`);
    expect((await drop(p.lead)).status).toBe(404);
    expect((await drop(p.owner)).status).toBe(200);
    expect(await open(p.owner, id)).toBe(404);
    expect((await see(p.lead, p.id)).exit.proofs).toMatchObject([{ id, removed: expect.any(String) }]);
    // Agreed means agreed, with its photos.
    const last = (await add(p.owner, 'in')).json.id, now = (await see(p.lead, p.id)).exit.handover.in.seen;
    expect((await step(p.lead, p.id, 'handoverYes', { kind: 'in', seen: now })).status).toBe(200);
    expect([(await drop(p.owner, last)).status, (await add(p.lead, 'in')).status]).toEqual([409, 409]);
    expect((await E.MEDIA.list({ prefix: `proofs/${p.id}/` })).keys).toHaveLength(1);
  });

  it('gives each side its own room for photos', async () => {
    const p = await living(), add = (who: Who) => api(who.cookie, 'POST', `/api/rentals/${p.id}/proofs?about=in`, JPEG);
    for (let i = 0; i < 12; i++) expect((await add(p.lead)).status).toBe(201);
    expect([(await add(p.co)).status, (await add(p.owner)).status]).toEqual([409, 201]);
  });
});

describe('the deposit back', () => {
  it('is what was paid, less what both agree the owner keeps', async () => {
    const p = await living();
    await step(p.owner, p.id, 'facts', FACTS);
    const keep = { what: 'deduction', why: 'damage', amount: 3000, on: today(), note: 'The kitchen door' };
    expect((await step(p.owner, p.id, 'pay', keep)).json.error).toBe('not_now'); // nobody is leaving
    await leaving(p);
    expect((await step(p.lead, p.id, 'pay', keep)).json.error).toBe('not_now'); // not theirs to write
    expect((await step(p.owner, p.id, 'pay', { ...keep, note: undefined })).status).toBe(400); // always with a reason
    const door = await pay(p.owner, p.id, keep);
    expect(await see(p.lead, p.id)).toMatchObject({ record: { kinds: ['deposit', 'rent', 'refund', 'other'], account: { held: 70000, kept: 0, open: { kept: 3000 }, due: 67000 } }, exit: { refund: { by: day(7), late: 0 } } });
    // A bill belongs to the line. The tenants say no, and 67,000 goes back all the same.
    expect((await api(p.owner.cookie, 'POST', `/api/rentals/${p.id}/proofs?about=${door.id}`, PDF)).status).toBe(201);
    const bill = (await see(p.lead, p.id)).exit.proofs[0];
    expect((await api(p.lead.cookie, 'GET', `/api/rentals/${p.id}/proofs/${bill.id}`)).headers.get('content-type')).toBe('application/pdf');
    await step(p.lead, p.id, 'line', { id: door.id, say: 'no', note: 'It was scratched before' });
    const back = await pay(p.owner, p.id, { what: 'refund', amount: 67000, by: 'bank', ref: 'N1' });
    expect((await step(p.co, p.id, 'line', { id: back.id, say: 'yes' })).json.record.account).toMatchObject({ back: 67000, left: 3000, due: 0, settled: false });
    await step(p.owner, p.id, 'line', { id: door.id, say: 'strike', note: 'You are right' });
    const rest = await pay(p.owner, p.id, { what: 'refund', amount: 3000, by: 'bank', ref: 'N2' });
    expect((await step(p.lead, p.id, 'line', { id: rest.id, say: 'yes' })).json.record.account).toMatchObject({ left: 0, settled: true });
  });
});

describe('the end', () => {
  it('comes when one side closes a stay in which everything is agreed', async () => {
    const p = await living();
    expect((await settle(p.lead, p.id)).status).toBe(409); // still living there
    await leaving(p);
    await handedBack(p);
    const back = await pay(p.owner, p.id, { what: 'refund', amount: 70000, by: 'upi', ref: 'R1' });
    expect((await see(p.owner, p.id)).exit.mayClose).toBe('both'); // the refund is not confirmed yet
    await step(p.lead, p.id, 'line', { id: back.id, say: 'yes' });
    expect((await see(p.owner, p.id)).exit.mayClose).toBe('alone');
    const done = (await settle(p.owner, p.id)).json;
    expect(done).toMatchObject({ status: 'registered', police: null, moveIn: null, exit: { ended: expect.any(String), mayClose: null }, record: { kinds: [], lines: [{ can: [], waits: false }, { can: [], waits: false }] } });
    // It is over for everybody: readable, and nothing in it moves.
    for (const [name, body] of [['notice', { lastDay: day(3) }], ['pay', { what: 'other', amount: 5, on: today(), by: 'upi' }], ['handover', { kind: 'in', ...HOME }], ['unsettle', {}], ['invite', { email: 'new@example.com' }]] as const) expect((await step(p.owner, p.id, name, body)).json.error, name).toBe('ended');
    expect((await api(p.lead.cookie, 'POST', `/api/rentals/${p.id}/proofs?about=in`, JPEG)).status).toBe(409);
    expect(await row(p.lead, p.id)).toMatchObject({ yourMove: false, exit: { ended: expect.any(String) } });
    expect((await step(p.late, p.id, 'join')).status).toBe(200); // who never answered can still read it
  });

  it('comes with a word from both when something was never agreed on, and a new line asks again', async () => {
    const p = await living();
    await leaving(p);
    const keep = await pay(p.owner, p.id, { what: 'deduction', why: 'bills', amount: 900, note: 'Electricity for the last days' });
    expect((await step(p.owner, p.id, 'settle', { seen: 1 })).status).toBe(409); // has not seen all of it
    expect((await settle(p.owner, p.id)).json.exit).toMatchObject({ ended: null, done: { mine: true, other: false } });
    expect(await row(p.co, p.id)).toMatchObject({ yourMove: true });
    // The tenants say no to the line: the owner's word was about a record without it.
    await step(p.lead, p.id, 'line', { id: keep.id, say: 'no', note: 'We paid that' });
    expect((await see(p.owner, p.id)).exit.done).toEqual({ mine: false, other: false });
    await settle(p.owner, p.id);
    expect((await step(p.owner, p.id, 'unsettle')).json.exit.done.mine).toBe(false);
    await settle(p.owner, p.id);
    expect((await settle(p.co, p.id)).json.exit).toMatchObject({ ended: expect.any(String), done: { mine: true, other: true } });
    expect((await see(p.co, p.id)).record.lines).toMatchObject([{ state: 'agreed' }, { state: 'refused' }]); // kept as it was: not agreed
  });

  it('is the owner’s alone when no tenant ever answered', async () => {
    const owner = await user('owner@example.com', 'Asha Rao'), home = await completeListing(owner.cookie);
    const { id } = (await post(owner, '/api/rentals/existing', { home, start: day(-400), months: 11, rent: 35000, deposit: 70000, emails: ['gone@example.com'] })).json;
    expect(await row(owner, id)).toMatchObject({ yourMove: false, exit: { leaving: true, turn: null } }); // over for months: nobody is asked every day
    expect((await settle(owner, id)).json.exit.ended).toEqual(expect.any(String));
  });

  it('takes the owner’s number back from the tenants', async () => {
    const p = await living();
    await api(p.owner.cookie, 'PATCH', `/api/listings/${p.home}`, { contact: { phone: '+919800000001' } });
    expect((await see(p.lead, p.id)).ownerPhone).toBeTruthy();
    await leaving(p);
    expect((await see(p.lead, p.id)).ownerPhone).toBeTruthy();
    await settle(p.owner, p.id);
    await settle(p.lead, p.id);
    expect((await see(p.lead, p.id)).ownerPhone).toBeNull();
  });

  it('is nobody else’s business: not an admin’s, not an assistant’s, not of somebody who never said yes', async () => {
    const p = await living();
    await leaving(p, day(10));
    for (const who of [p.other, p.admin]) for (const name of ['notice', 'handover', 'settle', 'facts']) expect((await step(who, p.id, name, {})).status, name).toBe(404);
    expect((await step(p.late, p.id, 'notice', { lastDay: day(9) })).status).toBe(403);
    expect(await see(p.late, p.id)).not.toHaveProperty('exit');
    expect((await row(p.late, p.id)).exit).toBeNull();
    await expect(getRental(E, (await loadActor(E, p.owner.actor.id, 'mcp'))!, p.id)).rejects.toMatchObject({ status: 403 });
    expect((await api(p.admin.cookie, 'GET', '/api/admin/history')).text).not.toMatch(/notice|handover/);
    expect((await E.DB.prepare('SELECT COUNT(*) AS n FROM notices WHERE why IS NOT NULL').first<{ n: number }>())!.n).toBe(0);
  });

  it('is only for one of two people who press at once', async () => {
    const p = await living();
    await leaving(p);
    const seen = (await see(p.owner, p.id)).record.height;
    const [a, b] = await Promise.all([step(p.owner, p.id, 'settle', { seen }), step(p.lead, p.id, 'pay', { what: 'other', amount: 100, on: today(), by: 'upi' })]);
    const after = await see(p.owner, p.id);
    // Either the owner's word came first and the new line took it back, or the line was there first and the owner is asked to look.
    expect(b.status === 200 || a.status === 200).toBe(true);
    if (b.status === 200) expect(after.exit.done.mine).toBe(false);
  });
});

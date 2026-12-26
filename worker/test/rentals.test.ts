import { describe, expect, it } from 'vitest';
import { loadActor } from '../src/services/users';
import { getRental, myRentals, startRental } from '../src/services/rentals';
import { myDetails } from '../src/services/details';
import { sweepClosed } from '../src/services/papers';
import { E, api, approve, completeListing, user } from './helpers';
import { OWNER, TENANT, TERMS } from './people';

type Who = { cookie: string; actor: { id: string; email: string } };
const PDF = new TextEncoder().encode(`%PDF-1.4\n${'made up for a test '.repeat(20)}`);
const post = (who: Who | null, path: string, body: unknown = {}) => api(who?.cookie ?? null, 'POST', path, body);
const step = (who: Who, id: string, name: string, body: unknown = {}) => post(who, `/api/rentals/${id}/${name}`, body);
const see = async (who: Who, id: string) => (await api(who.cookie, 'GET', `/api/rentals/${id}`)).json;
const status = async (who: Who | null, id: string) => (await api(who?.cookie ?? null, 'GET', `/api/rentals/${id}`)).status;
const list = async (who: Who) => (await api(who.cookie, 'GET', '/api/rentals')).json.results as any[];
const tell = (who: Who, details: unknown) => api(who.cookie, 'PUT', '/api/me/details', { ...(details as object), consent: true });
const WISH = { moveIn: '2027-02-01', months: 11, note: 'Two of us, both working.' };

/** An owner with a live home, two tenants, a partner broker, an admin and somebody who has nothing to do with it. */
async function people() {
  const p = { owner: await user('owner@example.com', 'Asha Rao'), lead: await user('meera@example.com', 'Meera Kale'), co: await user('ravi@example.com', 'Ravi Kale'), partner: await user('partner@example.com', 'Nikhil Papers'), admin: await user('admin@example.com', 'Admin'), other: await user('other@example.com', 'Other') };
  const home = await completeListing(p.owner.cookie);
  await post(p.owner, `/api/listings/${home}/submit`);
  const slug = (await approve(p.admin.cookie, home)).json.slug as string;
  await post(p.admin, `/api/admin/users/${p.partner.actor.id}/role`, { role: 'broker' });
  return { ...p, home, slug };
}
type P = Awaited<ReturnType<typeof people>>;
const CO = { ...TENANT, name: 'Ravi Kale', phone: '9800000003', pan: 'KLMPR9876Z', gender: 'male' };
async function sent(p: P) {
  await tell(p.owner, OWNER); await tell(p.lead, TENANT); await tell(p.co, CO);
  const { id } = (await post(p.lead, '/api/rentals', { home: p.slug })).json;
  await step(p.lead, id, 'invite', { email: 'Ravi@Example.com ' });
  await step(p.co, id, 'join');
  expect((await step(p.lead, id, 'send', WISH)).json.status).toBe('sent');
  return id as string;
}
async function reading(p: P, partner = true) {
  const id = await sent(p);
  await step(p.owner, id, 'choose');
  await step(p.owner, id, 'terms', { terms: TERMS, partner: partner ? p.partner.actor.id : null });
  expect((await step(p.owner, id, 'share')).json.status).toBe('reading');
  return id;
}
async function filing(p: P, partner = true) {
  const id = await reading(p, partner);
  for (const who of [p.lead, p.co]) expect((await step(who, id, 'agree', { version: (await see(who, id)).version })).status).toBe(200);
  expect((await step(p.owner, id, 'file')).json.status).toBe('filing');
  return id;
}
const paper = (who: Who, id: string, kind = 'agreement', name = 'deed.pdf', bytes = PDF) => api(who.cookie, 'POST', `/api/rentals/${id}/papers?kind=${kind}&name=${encodeURIComponent(name)}`, bytes);

describe('from a request to a registered agreement', () => {
  it('goes the whole way, and each person sees only their part', async () => {
    const p = await people();
    const id = await filing(p);

    // The partner has it now, with every number in full.
    expect(await list(p.partner)).toMatchObject([{ id, part: 'partner', yourMove: true }]);
    const filer = await see(p.partner, id);
    expect(JSON.stringify(filer.sheet)).toContain('KLMPR9876Z');
    expect(JSON.stringify(filer.draft)).toContain(TENANT.pan);
    // The owner and the tenants do not see each other's PAN.
    for (const who of [p.owner, p.lead, p.co]) {
      const v = await see(who, id);
      expect(v.sheet).toBeNull();
      expect(JSON.stringify(v)).not.toMatch(/ABCPR1234F|FGHPK5678Q|KLMPR9876Z/);
    }

    // It cannot be finished without the paper itself.
    expect((await step(p.partner, id, 'done', { number: 'TST-1-2027', on: '2027-01-20' })).status).toBe(400);
    expect((await paper(p.partner, id)).status).toBe(201);
    expect((await paper(p.partner, id, 'police', 'police / report?.pdf')).status).toBe(201);
    expect((await see(p.lead, id)).papers).toEqual([]); // not before it is registered
    expect((await step(p.partner, id, 'done', { number: 'TST-1-2027', on: '2027-01-20' })).json).toEqual({ left: true });

    // The partner's access ends there. The owner and both tenants open the papers.
    expect(await status(p.partner, id)).toBe(404);
    expect(await list(p.partner)).toEqual([]);
    for (const who of [p.owner, p.lead, p.co]) {
      const v = await see(who, id);
      expect(v).toMatchObject({ status: 'registered', lease: { start: '2027-02-01', rent: 30000, registration: { number: 'TST-1-2027' } } });
      expect(v.papers.map((x: any) => [x.kind, x.name])).toEqual([['agreement', 'deed.pdf'], ['police', 'police report.pdf']]);
      const file = await api(who.cookie, 'GET', `/api/rentals/${id}/papers/${v.papers[0].id}`);
      expect([file.status, file.text, file.headers.get('content-type'), file.headers.get('cache-control')]).toEqual([200, new TextDecoder().decode(PDF), 'application/pdf', 'private, no-store']);
    }
    // The home left the site, and what was sent to the partner is wiped.
    expect((await api(null, 'GET', `/l/${p.slug}`)).status).toBe(404);
    expect((await api(p.owner.cookie, 'GET', `/api/listings/${p.home}`)).json.status).toBe('rented');
    expect(await E.DB.prepare('SELECT frozen FROM rentals WHERE id = ?').bind(id).first()).toEqual({ frozen: null });
  });

  it('works without a partner: the owner files it and sees the full numbers', async () => {
    const p = await people();
    const id = await filing(p, false);
    const v = await see(p.owner, id);
    expect(v.mayFile).toBe(true);
    expect(JSON.stringify(v.sheet)).toContain('KLMPR9876Z');
    expect((await see(p.lead, id)).sheet).toBeNull();
    await paper(p.owner, id);
    expect((await step(p.owner, id, 'done', { number: 'TST-2-2027', on: '2027-01-20' })).json).toMatchObject({ status: 'registered' });
  });
});

describe('who may look', () => {
  it('is nobody but the people in it, admins included', async () => {
    const p = await people();
    const id = await filing(p);
    await paper(p.partner, id);
    const file = (await see(p.owner, id)).papers[0].id;
    for (const who of [p.other, p.admin]) {
      expect(await status(who, id)).toBe(404);
      expect((await api(who.cookie, 'GET', `/api/rentals/${id}/papers/${file}`)).status).toBe(404);
      expect((await paper(who, id)).status).toBe(404);
      expect(await list(who)).toEqual([]);
      for (const s of ['agree', 'file', 'done', 'takeback', 'join', 'leave']) expect((await step(who, id, s)).status, s).toBe(404);
    }
    expect(await status(null, id)).toBe(401);
    expect((await api(null, 'GET', `/api/rentals/${id}/papers/${file}`)).status).toBe(401);
    expect((await api(p.lead.cookie, 'GET', `/api/rentals/${id}/papers/${file}`)).status).toBe(404); // a tenant, but not registered yet
    // The photo route cannot reach a paper either, and the admin history does not mention agreements.
    expect((await api(p.owner.cookie, 'GET', `/media/${id}/${file}`)).status).toBe(404);
    expect(JSON.stringify((await api(p.admin.cookie, 'GET', '/api/admin/history')).json)).not.toContain('rental:');
  });

  it('is never an AI assistant', async () => {
    const p = await people();
    const id = await sent(p);
    const ai = (await loadActor(E, p.lead.actor.id, 'mcp'))!;
    for (const go of [() => getRental(E, ai, id), () => myRentals(E, ai), () => startRental(E, ai, p.slug), () => myDetails(E, ai)]) await expect(go()).rejects.toMatchObject({ code: 'web_only' });
  });

  it('is not an invited person before they accept, nor the owner before something is sent', async () => {
    const p = await people();
    await tell(p.lead, TENANT);
    const { id } = (await post(p.lead, '/api/rentals', { home: p.slug })).json;
    await step(p.lead, id, 'invite', { email: 'ravi@example.com' });
    expect(await status(p.owner, id)).toBe(404);
    expect(await list(p.owner)).toEqual([]);
    const v = await see(p.co, id);
    expect(v).toMatchObject({ part: 'invited', leadName: 'Meera Kale', status: 'open' });
    expect(v.people).toBeUndefined();
    expect((await step(p.co, id, 'send', WISH)).status).toBe(403);
    expect((await step(p.co, id, 'leave')).json).toEqual({ left: true });
    expect(await status(p.co, id)).toBe(404);
  });

  it('shows the owner no PAN, address or family of the people who ask', async () => {
    const p = await people();
    const id = await sent(p);
    const v = await see(p.owner, id);
    expect(v.people).toMatchObject([{ name: 'Meera Kale', age: 27, work: TENANT.work, phone: '9800000002', ready: true, lead: true }, { name: 'Ravi Kale', ready: true }]);
    expect(JSON.stringify(v)).not.toMatch(/FGHPK5678Q|Hill View|Leela|Shivajinagar/);
    expect(v.draft).toBeNull();
    expect(v.wish).toEqual(WISH);
  });

  it('a partner sees nothing before it is handed over, and nothing once they are no partner', async () => {
    const p = await people();
    const id = await reading(p);
    expect(await status(p.partner, id)).toBe(404);
    for (const who of [p.lead, p.co]) await step(who, id, 'agree', { version: (await see(who, id)).version });
    await step(p.owner, id, 'file');
    expect(await status(p.partner, id)).toBe(200);
    await post(p.admin, `/api/admin/users/${p.partner.actor.id}/role`, { role: 'member' });
    expect(await status(p.partner, id)).toBe(404);
    expect((await step(p.owner, id, 'takeback')).json).toMatchObject({ status: 'chosen' });
  });
});

describe('what is stored', () => {
  it('is locked: neither the database nor the storage shows a name, a number or a word of a paper', async () => {
    const p = await people();
    const id = await filing(p);
    await paper(p.partner, id);
    const rows = JSON.stringify([(await E.DB.prepare('SELECT * FROM details').all()).results, (await E.DB.prepare('SELECT terms, frozen FROM rentals').all()).results, (await E.DB.prepare('SELECT detail FROM audit').all()).results]);
    for (const secret of ['ABCPR1234F', 'KLMPR9876Z', 'Hill View', '9800000002', 'B-502', 'Leela']) expect(rows, secret).not.toContain(secret);
    const keys = (await E.MEDIA.list({ prefix: `papers/${id}/` })).keys;
    expect(keys).toHaveLength(1);
    expect(await E.MEDIA.get(keys[0].name)).not.toContain('made up');
    // A sealed value moved to somebody else's row does not open there.
    await E.DB.prepare('UPDATE details SET sealed = (SELECT sealed FROM details WHERE user_id = ?) WHERE user_id = ?').bind(p.lead.actor.id, p.co.actor.id).run();
    expect((await api(p.co.cookie, 'GET', '/api/me/details')).status).toBe(500);
  });

  it('needs a yes, refuses Aadhaar numbers, and goes when the person says so', async () => {
    const p = await people();
    expect((await api(p.lead.cookie, 'PUT', '/api/me/details', TENANT)).json.error).toBe('consent');
    expect((await tell(p.lead, { ...TENANT, work: 'Id 2345 6789 0124' })).status).toBe(400);
    expect((await tell(p.lead, { ...TENANT, aadhaar: '234567890124' })).status).toBe(400);
    expect((await E.DB.prepare('SELECT COUNT(*) AS n FROM details').first<any>()).n).toBe(0);
    expect((await tell(p.lead, TENANT)).json).toMatchObject({ details: { name: 'Meera Kale' }, gaps: { tenant: [] } });
    expect((await api(p.lead.cookie, 'DELETE', '/api/me/details')).status).toBe(200);
    expect((await api(p.lead.cookie, 'GET', '/api/me/details')).json.details).toBeNull();
  });
});

describe('asking for a home', () => {
  it('only for a live home that is not your own, once for each home', async () => {
    const p = await people();
    expect((await post(null, '/api/rentals', { home: p.slug })).status).toBe(401);
    expect((await post(p.owner, '/api/rentals', { home: p.slug })).json.error).toBe('own_home');
    expect((await post(p.lead, '/api/rentals', { home: 'nothing-here' })).status).toBe(404);
    const ids = (await Promise.all([1, 2, 3].map(() => post(p.lead, '/api/rentals', { home: p.slug })))).map((r) => r.json.id);
    expect(new Set(ids).size).toBe(1);
    await post(p.owner, `/api/listings/${p.home}/availability`, { to: 'paused' });
    expect((await post(p.other, '/api/rentals', { home: p.slug })).status).toBe(404);
  });

  it('a visit first: the owner sees who and when, and gives their number by saying yes', async () => {
    const p = await people();
    const { id } = (await post(p.lead, '/api/rentals', { home: p.slug })).json;
    const visit = { on: '2099-01-02', slot: 'evening' };
    expect((await step(p.lead, id, 'visit', visit)).json.error).toBe('incomplete');
    await tell(p.lead, { name: 'Meera Kale', phone: '9800000002' });
    expect((await step(p.lead, id, 'visit', { ...visit, on: '2020-01-01' })).status).toBe(400);
    expect((await step(p.lead, id, 'visit', visit)).json).toMatchObject({ visit: { ...visit, ok: null }, ownerPhone: null });
    const v = await see(p.owner, id);
    expect(v.people).toEqual([{ email: 'meera@example.com', name: 'Meera Kale', lead: true, joined: true, me: false, agreed: false, wants: null, phone: '9800000002' }]);
    expect((await list(p.owner))[0].yourMove).toBe(true);
    expect((await step(p.owner, id, 'answer', { ok: true })).json.visit.ok).toBe(true);
    expect((await see(p.lead, id)).ownerPhone).toBe('+919800000001');
    // Another day asks again.
    expect((await step(p.lead, id, 'visit', { ...visit, slot: 'morning' })).json.visit.ok).toBeNull();
  });

  it('needs complete details, and says nothing about whether an address has an account', async () => {
    const p = await people();
    const { id } = (await post(p.lead, '/api/rentals', { home: p.slug })).json;
    expect((await step(p.lead, id, 'send', WISH)).json).toMatchObject({ error: 'incomplete', detail: { gaps: expect.arrayContaining(['pan', 'home.line']) } });
    const known = (await step(p.lead, id, 'invite', { email: 'ravi@example.com' })).json.people[1];
    const unknown = (await step(p.lead, id, 'invite', { email: 'nobody@example.com' })).json.people[2];
    expect({ ...known, email: '' }).toEqual({ ...unknown, email: '' });
    for (const email of ['nope', 'meera@example.com', 'owner@example.com', 'RAVI@example.com']) expect((await step(p.lead, id, 'invite', { email })).status, email).toBeGreaterThanOrEqual(400);
    for (const n of [1, 2, 3]) expect((await step(p.lead, id, 'invite', { email: `t${n}@example.com` })).status).toBe(200);
    expect((await step(p.lead, id, 'invite', { email: 't4@example.com' })).status).toBe(429);
    expect((await step(p.lead, id, 'remove', { email: 't1@example.com' })).json.people).toHaveLength(5);
    expect((await step(p.lead, id, 'remove', { email: 'meera@example.com' })).status).toBe(404);
  });
});

describe('choosing and agreeing', () => {
  it('one group at a time for a home, and the others are told when it is let', async () => {
    const p = await people();
    const id = await sent(p);
    await tell(p.other, { ...TENANT, name: 'Third Person' });
    const second = (await post(p.other, '/api/rentals', { home: p.slug })).json.id;
    await step(p.other, second, 'send', WISH);
    expect((await step(p.owner, id, 'choose')).json.status).toBe('chosen');
    expect((await step(p.owner, second, 'choose')).json.error).toBe('one_at_a_time');
    expect((await step(p.owner, id, 'unchoose')).json.status).toBe('sent');
    expect((await step(p.owner, second, 'choose')).json.status).toBe('chosen');
    await step(p.owner, second, 'unchoose');
    await step(p.owner, id, 'choose');
    await step(p.owner, id, 'terms', { terms: TERMS, partner: null });
    await step(p.owner, id, 'share');
    for (const who of [p.lead, p.co]) await step(who, id, 'agree', { version: (await see(who, id)).version });
    await step(p.owner, id, 'file');
    await paper(p.owner, id);
    await step(p.owner, id, 'done', { number: 'TST-3', on: '2027-01-20' });
    expect(await see(p.other, second)).toMatchObject({ status: 'closed', note: 'This home was let to somebody else.' });
  });

  it('starts from what the listing and the tenants said', async () => {
    const p = await people();
    const id = await sent(p);
    const v = (await step(p.owner, id, 'choose')).json;
    expect(v.terms).toMatchObject({ rent: 30000, deposit: 90000, start: '2027-02-01', months: 11, premises: { flat: 'B-502', building: 'Test Society', areaSqft: 800, district: 'Pune', state: 'Maharashtra' } });
    expect(v.gaps.terms).toEqual(expect.arrayContaining(['premises.surveyNumber', 'premises.village']));
    expect((await step(p.owner, id, 'share')).json).toMatchObject({ error: 'incomplete', detail: { gaps: { owner: [], tenants: [] } } });
    expect((await see(p.lead, id)).terms).toBeNull(); // still the owner's notes
    expect((await see(p.lead, id)).draft).toBeNull();
  });

  it('an agreement is to one version: any change to it, or to a person in it, asks everybody again', async () => {
    const p = await people();
    const id = await reading(p);
    const v1 = (await see(p.lead, id)).version;
    expect((await step(p.lead, id, 'agree', { version: v1 })).json.people[0].agreed).toBe(true);
    expect((await step(p.owner, id, 'file')).json.error).toBe('not_agreed');
    await step(p.co, id, 'agree', { version: v1 });
    await step(p.owner, id, 'terms', { terms: { ...TERMS, rent: 31000 }, partner: p.partner.actor.id });
    expect((await step(p.owner, id, 'file')).json.error).toBe('not_agreed');
    expect((await step(p.lead, id, 'agree', { version: v1 })).json.error).toBe('changed');
    for (const who of [p.lead, p.co]) await step(who, id, 'agree', { version: (await see(who, id)).version });
    await tell(p.co, { ...CO, pan: 'ZZZPR9876Z' });
    expect((await see(p.owner, id)).people.map((x: any) => x.agreed)).toEqual([false, false]);
    expect((await step(p.owner, id, 'file')).status).toBe(409);
  });

  it('a tenant can ask for a change, and the owner sees it', async () => {
    const p = await people();
    const id = await reading(p);
    expect((await step(p.co, id, 'ask', { note: ' ' })).status).toBe(400);
    await step(p.co, id, 'ask', { note: 'Rent by day 7, please' });
    expect((await see(p.owner, id)).people[1].wants).toBe('Rent by day 7, please');
    expect((await list(p.owner))[0].yourMove).toBe(true);
    await step(p.owner, id, 'terms', { terms: { ...TERMS, dueDay: 7 }, partner: null });
    expect((await see(p.owner, id)).people[1].wants).toBeNull(); // answered by the new version
    expect((await list(p.owner))[0].yourMove).toBe(false);
    expect((await step(p.co, id, 'agree', { version: (await see(p.co, id)).version })).json.people[1]).toMatchObject({ agreed: true, wants: null });
  });

  it('what the partner has does not change under them, and they can hand it back', async () => {
    const p = await people();
    const id = await filing(p);
    await api(p.co.cookie, 'DELETE', '/api/me/details');
    expect(JSON.stringify((await see(p.partner, id)).sheet)).toContain('KLMPR9876Z');
    expect((await step(p.owner, id, 'terms', { terms: TERMS })).status).toBe(409);
    expect((await step(p.partner, id, 'return', { note: 'The survey number is wrong' })).json).toEqual({ left: true });
    expect(await see(p.owner, id)).toMatchObject({ status: 'chosen', note: 'The survey number is wrong', gaps: { tenants: ['Ravi Kale'] } });
  });

  it('steps out of turn change nothing', async () => {
    const p = await people();
    const id = await sent(p);
    const tries: [Who, string][] = [[p.owner, 'share'], [p.owner, 'file'], [p.owner, 'done'], [p.owner, 'takeback'], [p.owner, 'send'], [p.owner, 'agree'], [p.lead, 'choose'], [p.lead, 'agree'], [p.lead, 'decline'], [p.co, 'withdraw'], [p.lead, 'terms'], [p.lead, 'toString'], [p.lead, 'nothing']];
    for (const [who, s] of tries) expect((await step(who, id, s, { version: 'x' })).status, s).toBeGreaterThanOrEqual(400);
    expect((await see(p.owner, id)).status).toBe('sent');
    expect((await step(p.co, id, 'leave')).json).toEqual({ left: true });
    expect((await step(p.owner, id, 'decline', { note: 'We chose a family' })).json).toMatchObject({ status: 'closed', note: 'We chose a family' });
    expect((await see(p.lead, id)).note).toBe('We chose a family');
  });
});

describe('the terms from start to end', () => {
  it('carries who lives there, the deposit as it was paid and the listing’s own terms through to the finished agreement', async () => {
    const p = await people();
    await api(p.owner.cookie, 'PATCH', `/api/listings/${p.home}`, { rental: { expectedRent: 30000, securityDeposit: 90000, maintenanceIncluded: false, maintenanceMonthly: 2500, petsAllowed: true } });
    await approve(p.admin.cookie, p.home);
    await tell(p.owner, OWNER); await tell(p.lead, { ...TENANT, email: 'Meera@Example.com' });
    const { id } = (await post(p.lead, '/api/rentals', { home: p.slug })).json;
    expect((await step(p.lead, id, 'send', { ...WISH, others: ['Id 2345 6789 0124'] })).status).toBe(400);
    await step(p.lead, id, 'send', { ...WISH, others: ['Anaya, daughter'] });
    const v = (await step(p.owner, id, 'choose')).json;
    expect(v.terms).toMatchObject({ others: ['Anaya, daughter'], maintenanceBy: 'tenant', maintenance: 2500, pets: true, place: 'Pune', refundDays: 7 });
    expect(v.differences).toEqual([]);

    const paid = [{ amount: 20000, on: '2026-12-20', by: 'upi', ref: 'UPI 77' }, { amount: 70000, on: '2026-12-24', by: 'bank' }];
    const terms = { ...v.terms, ...TERMS, rent: 31000, depositPaid: paid };
    // More paid than the deposit: said plainly, and the draft does not go out.
    await step(p.owner, id, 'terms', { terms: { ...terms, deposit: 80000 } });
    expect((await step(p.owner, id, 'share')).json).toMatchObject({ error: 'incomplete', detail: { gaps: { terms: [], problems: [expect.stringContaining('₹90,000')] } } });
    await step(p.owner, id, 'terms', { terms });
    expect((await step(p.owner, id, 'share')).json.status).toBe('reading');
    const read = await see(p.lead, id);
    expect(read.differences).toEqual(expect.arrayContaining([['Rent', '₹30,000', '₹31,000'], ['Maintenance is paid by', 'The tenants', 'The owner']]));
    expect(JSON.stringify(read.draft)).toMatch(/All of it is paid.*UPI 77.*Anaya, daughter/);
    expect(JSON.stringify(read.draft)).toContain('email meera@example.com');
    expect(read.cautions).toEqual([]); // the owner's own notes
    await step(p.lead, id, 'agree', { version: read.version });
    expect((await step(p.owner, id, 'file')).json).toMatchObject({ status: 'filing', how: { number: 'Registration number' } });
    await paper(p.owner, id);
    const { lease } = (await step(p.owner, id, 'done', { number: 'TST-4', on: '2026-12-26' })).json;
    expect(lease.payments).toMatchObject(paid.map((x) => ({ what: 'deposit', ...x })));
  });

  it('works in Goa, on stamp paper, and the words that were agreed to stay as they were', async () => {
    const p = await people();
    const id = await sent(p);
    await step(p.owner, id, 'choose');
    const { surveyNumber: _, village: __, taluka: ___, policeStation: ____, municipal: _____, ...premises } = TERMS.premises!;
    await step(p.owner, id, 'terms', { terms: { ...TERMS, premises: { ...premises, state: 'Goa' } }, partner: p.partner.actor.id });
    expect((await step(p.owner, id, 'share')).json.status).toBe('reading');
    const agreed = await see(p.lead, id);
    expect(agreed.draft).toMatchObject({ sign: 'paper', title: 'Leave and licence agreement' });
    for (const who of [p.lead, p.co]) await step(who, id, 'agree', { version: agreed.version });
    await step(p.owner, id, 'file');
    await tell(p.lead, { ...TENANT, phone: '9800000099' }); // later changes stay out of what was agreed
    expect((await see(p.co, id)).draft).toEqual(agreed.draft);
    const filer = await see(p.partner, id);
    expect(filer.how.steps.join(' ')).toContain('₹500');
    expect(JSON.stringify(filer.draft)).toContain('KLMPR9876Z');
    expect(filer.draft.signers.map(([n]: string[]) => n)).toEqual(['Asha Rao', 'Meera Kale', 'Ravi Kale', '', '']);
  });
});

describe('an agreement that exists already', () => {
  const lease = { start: '2026-12-01', months: 11, rent: 35000, deposit: 70000 };
  it('is added by the owner, and the tenants open it once each has said that it is theirs', async () => {
    const p = await people();
    const body = { home: p.home, ...lease, registration: { number: 'TST-9-2026', on: '2026-11-28' }, emails: ['Ravi@example.com', 'new.person@example.com'] };
    expect((await post(p.other, '/api/rentals/existing', body)).status).toBe(404);
    expect((await post(p.owner, '/api/rentals/existing', { ...body, emails: [] })).status).toBe(400);
    expect((await post(p.owner, '/api/rentals/existing', { ...body, emails: ['owner@example.com'] })).status).toBe(400);
    const { id } = (await post(p.owner, '/api/rentals/existing', body)).json;
    await paper(p.owner, id, 'agreement', 'Agreement 2026.pdf');
    const later = await user('new.person@example.com', 'New Person');
    // Until then the owner learns nothing about an address, not even whether it has an account, and the tenants see no paper.
    expect((await see(p.owner, id)).people).toMatchObject([{ email: 'new.person@example.com', name: null, joined: false }, { email: 'ravi@example.com', name: null, joined: false }]);
    expect((await list(p.owner))[0].first).toBe('new.person@example.com');
    expect(await list(p.co)).toMatchObject([{ id, part: 'invited', yourMove: true }]);
    const before = await see(p.co, id);
    expect(before).toMatchObject({ part: 'invited', ownerName: 'Asha Rao' });
    expect(before).not.toHaveProperty('papers');
    expect((await api(p.co.cookie, 'GET', `/api/rentals/${id}/papers/${(await see(p.owner, id)).papers[0].id}`)).status).toBe(404);
    for (const who of [p.co, later]) {
      const v = (await step(who, id, 'join')).json;
      expect(v).toMatchObject({ part: 'tenant', status: 'registered', lease: { rent: 35000, registration: { number: 'TST-9-2026' } } });
      expect((await api(who.cookie, 'GET', `/api/rentals/${id}/papers/${v.papers[0].id}`)).status).toBe(200);
      expect((await paper(who, id)).status).toBe(403); // reading only
    }
    expect((await step(p.owner, id, 'invite', { email: 'other@example.com' })).json.people).toHaveLength(3);
    expect((await step(p.other, id, 'leave')).json).toEqual({ left: true }); // "No, not me"
    expect((await see(p.owner, id)).people).toHaveLength(2);
    await step(p.owner, id, 'remove', { email: 'ravi@example.com' });
    expect(await status(p.co, id)).toBe(404);
    const paperId = (await see(p.owner, id)).papers[0].id;
    expect((await api(p.owner.cookie, 'DELETE', `/api/rentals/${id}/papers/${paperId}`)).status).toBe(200);
    expect((await E.MEDIA.list({ prefix: `papers/${id}` })).keys).toEqual([]);
  });

  it('keeps a list of payments that the owner writes and the tenants read', async () => {
    const p = await people();
    const { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, ...lease, emails: ['ravi@example.com'] })).json;
    await step(p.co, id, 'join');
    const upi = { what: 'deposit', amount: 55000, on: '2026-11-28', by: 'upi', ref: '234567890124', note: 'Paid by Ravi' }; // a reference that would pass for an Aadhaar number
    expect((await step(p.owner, id, 'pay', upi)).status).toBe(200);
    const { json } = await step(p.owner, id, 'pay', { what: 'deposit', amount: 15000, on: '2026-11-20', by: 'upi', ref: 'UPI 1, app T2' });
    expect(json.lease.payments).toMatchObject([{ amount: 15000 }, upi]);
    expect((await see(p.co, id)).lease.payments).toEqual(json.lease.payments);
    for (const bad of [{ amount: 0 }, { on: '2126-01-01' }, { on: '2026-02-30' }, { by: 'gold' }, { what: 'gift' }, { note: 'Aadhaar 2345 6789 0124' }, { extra: 1 }]) expect((await step(p.owner, id, 'pay', { ...upi, ...bad })).status, JSON.stringify(bad)).toBe(400);
    expect((await step(p.co, id, 'pay', upi)).status).toBe(403);
    expect((await step(p.co, id, 'unpay', { id: json.lease.payments[0].id })).status).toBe(403);
    expect((await step(p.owner, id, 'unpay', { id: 'nothing' })).status).toBe(404);
    expect((await step(p.owner, id, 'unpay', { id: json.lease.payments[0].id })).json.lease).toMatchObject({ rent: 35000, payments: [upi] });
    const row = (await E.DB.prepare('SELECT terms FROM rentals WHERE id = ?').bind(id).first()) as any;
    expect(row.terms).not.toContain('234567890124');
  });

  it('takes PDF files only, of a sensible size and number', async () => {
    const p = await people();
    const { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, ...lease, emails: ['ravi@example.com'] })).json;
    expect((await paper(p.owner, id, 'agreement', 'x.pdf', new TextEncoder().encode('<html>'.repeat(40)))).status).toBe(400);
    expect((await paper(p.owner, id, 'selfie')).status).toBe(400);
    const big = new Uint8Array(4 * 1024 * 1024 + 1); big.set(PDF);
    expect((await paper(p.owner, id, 'other', 'big.pdf', big)).status).toBe(413);
    for (let i = 0; i < 10; i++) expect((await paper(p.owner, id, 'other')).status).toBe(201);
    expect((await paper(p.owner, id, 'other')).status).toBe(429);
    expect((await E.MEDIA.list({ prefix: `papers/${id}` })).keys).toHaveLength(10);
  });
});

describe('a request that came to nothing', () => {
  it('is deleted 30 days after it ended, with its papers, and nothing else is', async () => {
    const p = await people();
    const id = await filing(p);
    await paper(p.owner, id);
    await step(p.owner, id, 'takeback');
    await step(p.lead, id, 'withdraw');
    const other = (await post(p.other, '/api/rentals', { home: p.slug })).json.id;
    const rows = async () => (await E.DB.prepare('SELECT (SELECT COUNT(*) FROM rentals) AS r, (SELECT COUNT(*) FROM rental_people) AS p, (SELECT COUNT(*) FROM papers) AS f').first()) as any;
    const keys = async () => (await E.MEDIA.list({ prefix: `papers/${id}` })).keys.length;
    await sweepClosed(E);
    expect([await rows(), await keys()]).toEqual([{ r: 2, p: 3, f: 1 }, 1]);
    const long = new Date(Date.now() - 31 * 86_400_000).toISOString();
    await E.DB.prepare('UPDATE rentals SET updated_at = ?').bind(long).run();
    await sweepClosed(E);
    expect([await rows(), await keys()]).toEqual([{ r: 1, p: 1, f: 0 }, 0]);
    expect((await see(p.other, other)).status).toBe('open');
  });
});

describe('switched off', () => {
  it('without DATA_KEY nothing is asked for, stored or offered', async () => {
    const p = await people();
    const key = E.DATA_KEY;
    expect((await api(null, 'GET', `/l/${p.slug}?a`)).text).toContain(`/app/#/rent/${p.slug}`);
    try {
      E.DATA_KEY = '';
      expect(await myRentals(E, p.lead.actor as any)).toEqual({ on: false, owns: false, results: [] });
      await expect(startRental(E, p.lead.actor as any, p.slug)).rejects.toMatchObject({ code: 'not_ready' });
    } finally { E.DATA_KEY = key; }
  });
});

describe('partners', () => {
  it('are named by an admin, and an admin is not turned into one by accident', async () => {
    const p = await people();
    expect((await api(p.owner.cookie, 'GET', '/api/partners')).json).toMatchObject([{ id: p.partner.actor.id, name: 'Nikhil Papers', registers: true, police: true }]);
    expect((await post(p.owner, `/api/admin/users/${p.other.actor.id}/role`, { role: 'broker' })).status).toBe(403);
    expect((await post(p.admin, `/api/admin/users/${p.partner.actor.id}/role`, { role: 'admin' })).json.error).toBe('has_role');
    const h = (await api(p.admin.cookie, 'GET', '/api/admin/history')).json.results;
    expect(h.find((l: any) => l.action === 'make_partner')).toMatchObject({ person: 'partner@example.com' });
    const id = await sent(p);
    await step(p.owner, id, 'choose');
    expect((await step(p.owner, id, 'terms', { terms: TERMS, partner: p.other.actor.id })).status).toBe(400);
  });
});

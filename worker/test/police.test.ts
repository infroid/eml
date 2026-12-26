import { beforeEach, describe, expect, it } from 'vitest';
import { feesOf, type Partner } from '../src/services/fees';
import { getRental } from '../src/services/rentals';
import { loadActor } from '../src/services/users';
import { E, api, approve, completeListing, user } from './helpers';
import { OWNER, TENANT, TERMS } from './people';

type Who = Awaited<ReturnType<typeof user>>;
const PDF = new TextEncoder().encode(`%PDF-1.4\n${'made up for a test '.repeat(20)}`);
const CO = { ...TENANT, name: 'Ravi Kale', phone: '9800000003', pan: 'KLMPR9876Z', gender: 'male', kin: { name: 'Mohan Kale', age: 61, relation: 'Father' } };
const post = (who: Who, path: string, body: unknown = {}) => api(who.cookie, 'POST', path, body);
const step = (who: Who, id: string, name: string, body: unknown = {}) => post(who, `/api/rentals/${id}/${name}`, body);
const get = (who: Who, id: string) => api(who.cookie, 'GET', `/api/rentals/${id}`);
const see = async (who: Who, id: string) => (await get(who, id)).json;
const line = async (who: Who, id: string) => (await api(who.cookie, 'GET', '/api/rentals')).json.results.find((r: any) => r.id === id);
const tell = (who: Who, details: object) => api(who.cookie, 'PUT', '/api/me/details', { ...details, consent: true });
const paper = (who: Who, id: string, kind: string) => api(who.cookie, 'POST', `/api/rentals/${id}/papers?kind=${kind}&name=${kind}.pdf`, PDF);
const offer = (o: object = {}) => ({ registers: true, police: true, fees: { registration: 4000, police: 1500, both: null }, includes: null, ...o });
const DONE = { number: 'TST-1-2027', on: '2027-01-20' };
const PANS = /ABCPR1234F|FGHPK5678Q|KLMPR9876Z/;

let owner: Who, lead: Who, co: Who, clerk: Who, runner: Who, admin: Who, home: string, slug: string;
/** An owner with a live home, two tenants, one partner who registers and one who goes to the police. */
beforeEach(async () => {
  [owner, lead, co, clerk, runner, admin] = await Promise.all([user('owner@example.com', 'Asha Rao'), user('meera@example.com', 'Meera Kale'), user('ravi@example.com', 'Ravi Kale'), user('clerk@example.com', 'Nikhil Papers'), user('runner@example.com', 'Rupa Station'), user('admin@example.com', 'Admin')]);
  home = await completeListing(owner.cookie);
  await post(owner, `/api/listings/${home}/submit`);
  slug = (await approve(admin.cookie, home)).json.slug;
  for (const p of [clerk, runner]) await post(admin, `/api/admin/users/${p.actor.id}/role`, { role: 'broker' });
  await tell(owner, OWNER); await tell(lead, TENANT); await tell(co, CO);
});
async function reading(partner: Who | null, police: Who | null) {
  const { id } = (await post(lead, '/api/rentals', { home: slug })).json;
  await step(lead, id, 'invite', { email: 'ravi@example.com' });
  await step(co, id, 'join');
  await step(lead, id, 'send', { moveIn: '2027-02-01', months: 11 });
  await step(owner, id, 'choose');
  expect((await step(owner, id, 'terms', { terms: TERMS, partner: partner?.actor.id ?? null, police: police?.actor.id ?? null })).status).toBe(200);
  expect((await step(owner, id, 'share')).json.status).toBe('reading');
  return id as string;
}
async function filing(partner: Who | null, police: Who | null) {
  const id = await reading(partner, police);
  for (const who of [lead, co]) await step(who, id, 'agree', { version: (await see(who, id)).version });
  expect((await step(owner, id, 'file')).json.status).toBe('filing');
  return id;
}
async function registered(partner: Who | null, police: Who | null) {
  const id = await filing(partner, police);
  await paper(partner ?? owner, id, 'agreement');
  expect((await step(partner ?? owner, id, 'done', DONE)).status).toBe(200);
  return id;
}

describe('two brokers, one for each service', () => {
  it('see one after the other, and each only what their service needs', async () => {
    const id = await filing(clerk, runner);
    expect((await get(runner, id)).status).toBe(404); // not their turn
    expect(await line(runner, id)).toBeUndefined();
    const clerks = await see(clerk, id);
    expect(clerks).toMatchObject({ service: 'registration', both: false, mayFile: true });
    expect(JSON.stringify(clerks.sheet)).toContain(TENANT.pan);

    await paper(clerk, id, 'agreement');
    expect((await step(clerk, id, 'done', DONE)).json).toEqual({ left: true });
    expect((await get(clerk, id)).status).toBe(404);

    // Now the police: who lives there and where, and nothing about money, tax numbers or the agreement itself.
    expect(await line(runner, id)).toMatchObject({ part: 'partner', yourMove: true, police: 'do' });
    const runners = await see(runner, id);
    expect(runners).toMatchObject({ service: 'police', status: 'registered', papers: [] });
    const all = JSON.stringify(runners);
    for (const word of ['Meera Kale', 'Ravi Kale', 'Leela Kale', '9800000002', 'Shivajinagar', 'B-502', 'TST-1-2027']) expect(all).toContain(word);
    expect(all).not.toMatch(PANS);
    expect(all).not.toMatch(/30,?000|90,?000/);
    for (const key of ['draft', 'terms', 'lease', 'moveIn', 'people', 'record', 'ownerPhone']) expect(runners[key]).toBeUndefined();
  });

  it('the one for the police adds that report and touches no other paper', async () => {
    const id = await registered(clerk, runner);
    const deed = (await see(owner, id)).papers[0];
    expect((await api(runner.cookie, 'GET', `/api/rentals/${id}/papers/${deed.id}`)).status).toBe(404);
    expect((await api(runner.cookie, 'DELETE', `/api/rentals/${id}/papers/${deed.id}`, { why: 'Not mine' })).status).toBe(404);
    expect((await paper(runner, id, 'agreement')).status).toBe(403);
    expect((await step(runner, id, 'policeDone')).status).toBe(400); // the report is missing
    expect((await paper(runner, id, 'police')).status).toBe(201);
    expect((await see(owner, id)).police.state).toBe('open'); // they have not said that it is done

    // A report that was taken out again does not count, and its line is for the owner and the tenants.
    const wrong = (await see(runner, id)).papers[0].id;
    expect((await api(runner.cookie, 'DELETE', `/api/rentals/${id}/papers/${wrong}`, { why: 'The wrong file' })).status).toBe(200);
    expect((await see(runner, id)).papers).toEqual([]);
    expect((await step(runner, id, 'policeDone')).status).toBe(400);
    expect((await paper(runner, id, 'police')).status).toBe(201);
    expect((await step(runner, id, 'policeDone')).json).toEqual({ left: true });

    expect((await get(runner, id)).status).toBe(404);
    expect((await paper(runner, id, 'police')).status).toBe(404);
    for (const who of [owner, lead, co]) {
      const v = await see(who, id);
      expect(v.police).toMatchObject({ state: 'done', name: 'Rupa Station' });
      expect(v.papers.filter((p: any) => !p.removed).map((p: any) => p.kind)).toEqual(['agreement', 'police']);
    }
  });

  it('can be given back with a reason, and then the owner decides again', async () => {
    const id = await registered(clerk, runner);
    expect((await step(runner, id, 'policeReturn')).status).toBe(400);
    expect((await step(runner, id, 'policeReturn', { note: 'The station wants the owner to come.' })).json).toEqual({ left: true });
    expect((await get(runner, id)).status).toBe(404);
    expect(await line(owner, id)).toMatchObject({ yourMove: true, police: 'returned' });
    expect((await see(owner, id)).police).toMatchObject({ state: 'returned', note: 'The station wants the owner to come.' });
    expect((await see(lead, id)).police.note).toBeUndefined();
    // The tenants said yes to this broker before, so the same one can go on at once.
    expect((await step(owner, id, 'police', { who: runner.actor.id })).json.police.state).toBe('open');
  });
});

describe('one broker for both', () => {
  it('goes from the one to the other, and loses the PAN numbers and the money on the way', async () => {
    const id = await filing(clerk, clerk);
    expect(await see(clerk, id)).toMatchObject({ service: 'registration', both: true });
    await paper(clerk, id, 'agreement');
    const next = (await step(clerk, id, 'done', DONE)).json;
    expect(next).toMatchObject({ service: 'police', papers: [] });
    expect(JSON.stringify(next)).not.toMatch(PANS);
    await paper(clerk, id, 'police');
    expect((await step(clerk, id, 'policeDone')).json).toEqual({ left: true });
    expect((await get(clerk, id)).status).toBe(404);
  });
});

describe('the tenants', () => {
  it('agree to who gets their details: another broker or another fee is another version', async () => {
    const id = await reading(clerk, runner), first = (await see(lead, id)).version;
    expect((await see(lead, id)).police).toMatchObject({ state: 'picked', name: 'Rupa Station' });
    const next = async (police: Who | null) => (await step(owner, id, 'terms', { terms: TERMS, partner: clerk.actor.id, police: police?.actor.id ?? null })).json.version;
    expect(await next(clerk)).not.toBe(first);
    expect(await next(null)).not.toBe(first);
    expect(await next(runner)).toBe(first);
    await api(admin.cookie, 'PUT', `/api/admin/users/${runner.actor.id}/offer`, offer());
    expect(await next(runner)).not.toBe(first);
  });

  it('are asked again when somebody else gets it after the registration, and each of them has to say yes', async () => {
    const id = await registered(clerk, null);
    expect((await see(owner, id)).police).toMatchObject({ state: 'open', name: null });
    expect((await step(owner, id, 'police', { who: runner.actor.id })).json.police).toMatchObject({ state: 'picked', waiting: ['Meera Kale', 'Ravi Kale'] });
    expect((await see(owner, id)).police.sheet).toBeUndefined();
    expect((await get(runner, id)).status).toBe(404);
    expect(await line(lead, id)).toMatchObject({ yourMove: true, police: 'allow' });

    expect((await step(lead, id, 'allow', { who: clerk.actor.id })).status).toBe(409); // a yes is to the person on the page
    expect((await step(lead, id, 'allow', { who: runner.actor.id })).json.police).toMatchObject({ state: 'picked', allowed: true });
    expect((await get(runner, id)).status).toBe(404);
    expect((await step(co, id, 'allow', { who: runner.actor.id })).json.police.state).toBe('open');
    expect((await get(runner, id)).status).toBe(200);
    expect((await step(owner, id, 'allow', { who: runner.actor.id })).status).toBe(403);

    // Taking it back ends it at once.
    expect((await step(owner, id, 'police', { who: null })).json.police).toMatchObject({ state: 'open', name: null });
    expect((await get(runner, id)).status).toBe(404);
  });

  it('who are added later are on the sheet only after their own yes', async () => {
    const id = await registered(clerk, runner), late = await user('late@example.com', 'Late Comer');
    await tell(late, { ...CO, name: 'Late Comer', pan: 'QRSPT1111K' });
    await step(owner, id, 'invite', { email: 'late@example.com' });
    await step(late, id, 'join');
    expect(JSON.stringify((await see(runner, id)).sheet)).not.toContain('Late Comer');
    expect(await line(late, id)).toMatchObject({ police: 'allow' });
    await step(late, id, 'allow', { who: runner.actor.id });
    expect(JSON.stringify((await see(runner, id)).sheet)).toContain('Late Comer');
  });
});

describe('the owner', () => {
  it('does it alone: gets the sheet without PAN numbers, and the report ends it', async () => {
    const id = await registered(null, null);
    const v = await see(owner, id);
    expect(v.police).toMatchObject({ state: 'open', name: null });
    expect(JSON.stringify(v.police.sheet)).toContain('Leela Kale');
    expect(JSON.stringify(v)).not.toMatch(PANS);
    expect((await see(lead, id)).police.sheet).toBeUndefined();
    expect(await line(owner, id)).toMatchObject({ police: 'do' });
    await paper(owner, id, 'police');
    expect((await see(owner, id)).police.state).toBe('done');
    expect((await line(owner, id)).police).toBeNull();
  });

  it('can name a broker for an agreement that was made elsewhere, once its tenants say yes', async () => {
    const { id } = (await post(owner, '/api/rentals/existing', { home, start: '2026-12-25', months: 11, rent: 30000, deposit: 90000, emails: ['meera@example.com'] })).json;
    expect((await see(owner, id)).police.state).toBe('none');
    expect((await line(owner, id)).police).toBeNull(); // nothing is asked of anybody
    await step(owner, id, 'police', { who: runner.actor.id });
    expect((await step(lead, id, 'allow', { who: runner.actor.id })).status).toBe(403); // has not said that it is their home
    await step(lead, id, 'join');
    await step(lead, id, 'allow', { who: runner.actor.id });
    const sheet = JSON.stringify((await see(runner, id)).sheet);
    for (const word of ['B-502', 'Test Society', 'Maharashtra', 'Meera Kale']) expect(sheet).toContain(word);
  });

  it('gets it back when the broker is no partner any more', async () => {
    const id = await registered(clerk, runner);
    await post(admin, `/api/admin/users/${runner.actor.id}/role`, { role: 'member' });
    expect((await get(runner, id)).status).toBe(404);
    expect((await see(owner, id)).police).toMatchObject({ state: 'returned', note: 'Rupa Station is not a partner any more.' });
  });

  it('choosing somebody else forgets both brokers', async () => {
    const id = await reading(clerk, runner);
    await step(owner, id, 'unchoose');
    expect(await E.DB.prepare('SELECT r.partner_id, r.partner_fee, v.who_id FROM rentals r LEFT JOIN police v ON v.rental_id = r.id WHERE r.id = ?').bind(id).first()).toEqual({ partner_id: null, partner_fee: null, who_id: null });
  });
});

describe('nobody else', () => {
  it('not an admin, not another partner, not an AI assistant', async () => {
    const id = await registered(clerk, runner);
    for (const who of [admin, clerk]) {
      expect((await get(who, id)).status).toBe(404);
      for (const s of ['police', 'allow', 'policeDone', 'policeReturn']) expect((await step(who, id, s, { who: who.actor.id, note: 'x' })).status).toBe(404);
    }
    await expect(getRental(E, (await loadActor(E, runner.actor.id, 'mcp'))!, id)).rejects.toMatchObject({ status: 403 });
    for (const [who, s] of [[lead, 'police'], [lead, 'policeDone'], [runner, 'police'], [runner, 'pay'], [runner, 'done'], [owner, 'policeDone']] as const) expect((await step(who, id, s, { note: 'x', ...DONE })).status).toBeGreaterThanOrEqual(400);
  });
});

describe('what partners do and ask for', () => {
  const save = (who: Who, partner: Who, o: object) => api(who.cookie, 'PUT', `/api/admin/users/${partner.actor.id}/offer`, o);
  it('is written down by an admin, and an owner can only pick somebody for what they do', async () => {
    expect((await api(owner.cookie, 'GET', '/api/partners')).json.map((p: any) => [p.name, p.registers, p.police, p.fees.both])).toEqual([['Nikhil Papers', true, true, null], ['Rupa Station', true, true, null]]);
    expect((await save(owner, clerk, offer())).status).toBe(403);
    expect((await save(admin, owner, offer())).status).toBe(409);
    expect((await save(admin, clerk, offer({ registers: false, police: false }))).status).toBe(400);
    expect((await save(admin, runner, offer({ registers: false, includes: 'The visit to the station' }))).status).toBe(200);
    expect((await api(owner.cookie, 'GET', '/api/partners')).json[1]).toEqual({ id: runner.actor.id, name: 'Rupa Station', registers: false, police: true, fees: { registration: null, police: 1500, both: null }, charges: false, includes: 'The visit to the station' });
    const id = await reading(clerk, runner);
    expect((await step(owner, id, 'terms', { terms: TERMS, partner: runner.actor.id })).status).toBe(400);
  });

  it('one price for both stays one price, and a running agreement keeps the fee it was shown with', async () => {
    await save(admin, clerk, offer({ fees: { registration: null, police: null, both: 5000 } }));
    const id = await reading(clerk, clerk);
    expect(await see(lead, id)).toMatchObject({ fee: 5000, police: { fee: 0 } });
    await save(admin, clerk, offer({ fees: { registration: null, police: null, both: 9000 } }));
    expect(await see(owner, id)).toMatchObject({ fee: 5000, police: { fee: 0 } });
    for (const who of [lead, co]) expect((await step(who, id, 'agree', { version: (await see(who, id)).version })).status).toBe(200);
  });

  it('a fee can hold the stamp duty and the state’s charges, and everybody in the agreement reads that', async () => {
    await save(admin, clerk, offer({ fees: { registration: null, police: null, both: 5000 }, charges: true }));
    const id = await reading(clerk, clerk);
    for (const who of [owner, lead]) expect(await see(who, id)).toMatchObject({ fee: 5000, chargesIn: true });
    // Taken out of the fee later: this agreement keeps what was shown.
    await save(admin, clerk, offer({ fees: { registration: null, police: null, both: 5000 } }));
    for (const who of [lead, co]) expect((await step(who, id, 'agree', { version: (await see(who, id)).version })).status).toBe(200);
    expect((await step(owner, id, 'file')).status).toBe(200);
    expect(await see(clerk, id)).toMatchObject({ fee: 5000, chargesIn: true, both: true });
    // Somebody who only does the police pays nothing to the state.
    await save(admin, runner, offer({ registers: false, charges: true }));
    expect((await api(owner.cookie, 'GET', '/api/partners')).json[1].charges).toBe(false);
  });

  it('adds up', () => {
    const p = (id: string, registration: number | null, police: number | null, both: number | null, charges = false): Partner => ({ id, name: id, registers: true, police: true, charges, includes: null, fees: { registration, police, both } });
    expect(feesOf(null, null)).toEqual({ registration: null, police: null, charges: false });
    expect(feesOf(p('a', 4000, 1500, null), p('b', 3000, 1000, 3500, true))).toEqual({ registration: 4000, police: 1000, charges: false });
    expect(feesOf(p('a', 4000, 1500, 5000), p('a', 4000, 1500, 5000))).toEqual({ registration: 5000, police: 0, charges: false });
    expect(feesOf(p('a', 4000, 1500, null, true), p('a', 4000, 1500, null, true))).toEqual({ registration: 4000, police: 1500, charges: true });
    // No fee is named, so nobody can say what is in it.
    expect(feesOf(p('a', null, null, 5000, true), null)).toEqual({ registration: null, police: null, charges: false });
  });
});

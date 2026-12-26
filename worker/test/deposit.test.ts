// The record of payments: both sides write, both see everything, and nothing in it can go away unseen.
import { describe, expect, it } from 'vitest';
import { lineOf as sentence } from '../../web/src/words';
import { sweepClosed } from '../src/services/papers';
import { seal } from '../src/services/seal';
import { E, api, approve, completeListing, user } from './helpers';
import { OWNER, TENANT, TERMS } from './people';

type Who = { cookie: string; actor: { id: string; email: string } };
const post = (who: Who, path: string, body: unknown = {}) => api(who.cookie, 'POST', path, body);
const step = (who: Who, id: string, name: string, body: unknown = {}) => post(who, `/api/rentals/${id}/${name}`, body);
const see = async (who: Who, id: string) => (await api(who.cookie, 'GET', `/api/rentals/${id}`)).json;
const row = async (who: Who, id: string) => (await api(who.cookie, 'GET', '/api/rentals')).json.results.find((r: any) => r.id === id);
const count = async (table: string) => (await E.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;
const lineOf = async (who: Who, id: string, amount: number) => (await see(who, id)).record.lines.find((l: any) => l.amount === amount);

const TOKEN = { what: 'deposit', amount: 15000, on: '2026-11-20', by: 'upi', ref: 'UPI 1, app T2' };
const REST = { what: 'deposit', amount: 55000, on: '2026-11-28', by: 'upi', ref: '234567890124', note: 'Paid by Ravi' }; // a reference that would pass for an Aadhaar number

async function cast() {
  return { owner: await user('owner@example.com', 'Asha Rao'), lead: await user('meera@example.com', 'Meera Kale'), co: await user('ravi@example.com', 'Ravi Kale'), other: await user('other@example.com', 'Other') };
}
/** A registered agreement with two tenants who said yes, and a third person who did not. */
async function living() {
  const p = await cast(), home = await completeListing(p.owner.cookie);
  const { id } = (await post(p.owner, '/api/rentals/existing', { home, start: '2026-12-01', months: 11, rent: 35000, deposit: 70000, emails: ['meera@example.com', 'ravi@example.com', 'late@example.com'] })).json;
  for (const who of [p.lead, p.co]) await step(who, id, 'join');
  return { ...p, home, id: id as string };
}
/** A group the owner has just chosen, with the terms saved. */
async function chosen() {
  const p = await cast(), admin = await user('admin@example.com', 'Admin'), home = await completeListing(p.owner.cookie);
  await post(p.owner, `/api/listings/${home}/submit`);
  const slug = (await approve(admin.cookie, home)).json.slug;
  for (const [who, details] of [[p.owner, OWNER], [p.lead, TENANT]] as const) await api(who.cookie, 'PUT', '/api/me/details', { ...details, consent: true });
  const id = (await post(p.lead, '/api/rentals', { home: slug })).json.id as string;
  await step(p.lead, id, 'send', { moveIn: '2027-02-01', months: 11 });
  await step(p.owner, id, 'choose');
  expect((await step(p.owner, id, 'terms', { terms: TERMS })).status).toBe(200);
  return { ...p, admin, slug, id };
}

describe('the record of payments', () => {
  it('is written by both sides, and each line waits for the other side', async () => {
    const p = await living();
    expect((await see(p.owner, p.id)).record).toEqual({ of: 70000, kinds: ['deposit', 'rent', 'other'], height: 0, agreed: 0, claimed: 0, account: null, lines: [] });
    expect((await step(p.owner, p.id, 'pay', REST)).status).toBe(200);
    const mine = (await step(p.lead, p.id, 'pay', TOKEN)).json.record;
    expect(mine).toMatchObject({ agreed: 0, claimed: 70000, lines: [{ ...TOKEN, side: 'tenant', who: 'Meera Kale', state: 'open', mine: true, waits: false, can: ['strike'] }, { ...REST, side: 'owner', who: 'Asha Rao', mine: false, waits: true, can: ['yes', 'no'] }] });
    // Everybody reads the same lines, the co-tenant too, and is told what waits for them.
    expect((await see(p.co, p.id)).record).toEqual((await see(p.lead, p.id)).record);
    expect([await row(p.owner, p.id), await row(p.co, p.id)]).toMatchObject([{ yourMove: true, lines: 1 }, { yourMove: true, lines: 1 }]);
    await step(p.owner, p.id, 'line', { id: mine.lines[0].id, say: 'yes' });
    const done = (await step(p.co, p.id, 'line', { id: mine.lines[1].id, say: 'yes' })).json.record;
    expect(done).toMatchObject({ agreed: 70000, claimed: 0, lines: [{ state: 'agreed', marks: [{ say: 'yes', who: 'Asha Rao' }] }, { state: 'agreed', marks: [{ say: 'yes', who: 'Ravi Kale' }] }] });
    expect([await row(p.owner, p.id), await row(p.co, p.id)]).toMatchObject([{ yourMove: false, lines: 0 }, { yourMove: false, lines: 0 }]);
  });

  it('strikes a mistake out, with a reason, and keeps it readable for both', async () => {
    const p = await living();
    const { id } = (await step(p.owner, p.id, 'pay', TOKEN)).json.record.lines[0];
    expect((await step(p.owner, p.id, 'line', { id, say: 'strike' })).status).toBe(400); // no reason given
    expect((await step(p.lead, p.id, 'line', { id, say: 'strike', note: 'Not mine' })).status).toBe(409); // not theirs to strike
    await step(p.owner, p.id, 'line', { id, say: 'strike', note: 'Typed twice' });
    for (const who of [p.owner, p.lead]) expect((await see(who, p.id)).record).toMatchObject({ agreed: 0, claimed: 0, lines: [{ ...TOKEN, state: 'struck', can: [], marks: [{ say: 'strike', to: 'struck', who: 'Asha Rao', note: 'Typed twice' }] }] });
    for (const say of ['yes', 'no', 'keep', 'strike']) for (const who of [p.owner, p.lead]) expect((await step(who, p.id, 'line', { id, say, note: 'x' })).status).toBe(409);
    expect((await step(p.owner, p.id, 'pay', TOKEN)).status).toBe(200); // the right one can be written again
  });

  it('what both agreed on goes only when both say so', async () => {
    const p = await living();
    const { id } = (await step(p.owner, p.id, 'pay', TOKEN)).json.record.lines[0];
    await step(p.lead, p.id, 'line', { id, say: 'yes' });
    const asked = (await step(p.owner, p.id, 'line', { id, say: 'strike', note: 'I think it never came' })).json.record;
    expect(asked).toMatchObject({ agreed: 15000, lines: [{ state: 'asked', can: [] }] });
    expect(await row(p.lead, p.id)).toMatchObject({ yourMove: true, lines: 1 });
    expect((await step(p.lead, p.id, 'line', { id, say: 'keep', note: 'See my bank statement' })).json.record).toMatchObject({ agreed: 15000, lines: [{ state: 'agreed' }] });
    await step(p.owner, p.id, 'line', { id, say: 'strike', note: 'It was sent back' });
    expect((await step(p.co, p.id, 'line', { id, say: 'strike' })).json.record).toMatchObject({ agreed: 0, lines: [{ state: 'struck', marks: [{ to: 'agreed' }, { to: 'asked' }, { to: 'agreed' }, { to: 'asked' }, { to: 'struck', who: 'Ravi Kale' }] }] });
  });

  it('shows both sides of a dispute, and a yes still settles it', async () => {
    const p = await living();
    const { id } = (await step(p.lead, p.id, 'pay', TOKEN)).json.record.lines[0];
    expect((await step(p.owner, p.id, 'line', { id, say: 'no' })).status).toBe(400);
    await step(p.owner, p.id, 'line', { id, say: 'no', note: 'Nothing came in that day' });
    expect(await row(p.lead, p.id)).toMatchObject({ yourMove: true, lines: 1 });
    const kept = (await step(p.lead, p.id, 'line', { id, say: 'keep', note: 'Sent to your other account' })).json.record;
    expect(kept).toMatchObject({ agreed: 0, claimed: 15000, lines: [{ state: 'differ', marks: [{ note: 'Nothing came in that day' }, { note: 'Sent to your other account' }] }] });
    expect([await row(p.owner, p.id), await row(p.lead, p.id)]).toMatchObject([{ lines: 0 }, { lines: 0 }]); // nobody is pushed any more
    expect((await step(p.owner, p.id, 'line', { id, say: 'yes' })).json.record).toMatchObject({ agreed: 15000, claimed: 0 });
  });

  it('takes the same payment once, also when both sides write it down', async () => {
    const p = await living();
    await step(p.owner, p.id, 'pay', TOKEN);
    expect((await step(p.lead, p.id, 'pay', { ...TOKEN, ref: undefined })).json).toMatchObject({ error: 'already', message: expect.stringContaining('Say yes') });
    expect((await step(p.owner, p.id, 'pay', { ...TOKEN, ref: 'upi 1, APP t2' })).status).toBe(409);
    expect((await step(p.owner, p.id, 'pay', { ...TOKEN, ref: 'UPI 2' })).status).toBe(200); // a second transfer of the same amount
    expect((await see(p.lead, p.id)).record.lines).toHaveLength(2);
  });

  it('refuses what is no payment, and everybody who is not in it', async () => {
    const p = await living(), late = await user('late@example.com', 'Late');
    for (const bad of [{ amount: 0 }, { on: '2126-01-01' }, { on: '2026-02-30' }, { by: 'gold' }, { what: 'gift' }, { note: 'Aadhaar 2345 6789 0124' }, { extra: 1 }]) expect((await step(p.lead, p.id, 'pay', { ...TOKEN, ...bad })).status, JSON.stringify(bad)).toBe(400);
    const { id } = (await step(p.owner, p.id, 'pay', TOKEN)).json.record.lines[0];
    expect(await see(late, p.id)).not.toHaveProperty('record'); // invited, and has not said yes
    expect((await row(late, p.id)).lines).toBe(0);
    for (const [who, code] of [[late, 403], [p.other, 404]] as const) for (const [name, body] of [['pay', TOKEN], ['line', { id, say: 'yes' }]] as const) expect((await step(who, p.id, name, body)).status).toBe(code);
    expect((await step(p.lead, p.id, 'line', { id: 'nothing', say: 'yes' })).status).toBe(404);
    expect((await step(p.owner, p.id, 'unpay', { id })).status).toBe(404); // there is no way to delete
    expect((await see(p.owner, p.id)).record.lines).toMatchObject([{ id, state: 'open' }]);
  });

  it('does not call a payment that waits an answer to the draft', async () => {
    const p = await chosen(), said = async (who: Who) => sentence(await row(who, p.id));
    await step(p.owner, p.id, 'share');
    await step(p.lead, p.id, 'pay', { ...TOKEN, what: 'rent' });
    expect(await said(p.owner)).toBe('Meera Kale is reading the draft. 1 payment waits for your answer.');
    await step(p.lead, p.id, 'agree', { version: (await see(p.lead, p.id)).version });
    await step(p.owner, p.id, 'pay', { ...REST, what: 'rent' });
    expect(await said(p.lead)).toBe('You agreed. The others are still reading. 1 payment waits for your answer.');
  });

  it('two answers in the same moment: one wins, and nothing is said twice', async () => {
    const p = await living();
    const { id } = (await step(p.owner, p.id, 'pay', TOKEN)).json.record.lines[0];
    const both = await Promise.all([step(p.lead, p.id, 'line', { id, say: 'yes' }), step(p.co, p.id, 'line', { id, say: 'no', note: 'I do not know it' })]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await see(p.owner, p.id)).record.lines[0].marks).toHaveLength(1);
  });

  it('is stored locked', async () => {
    const p = await living();
    const { id } = (await step(p.owner, p.id, 'pay', REST)).json.record.lines[0];
    await step(p.lead, p.id, 'line', { id, say: 'no', note: 'Only half of it' });
    const stored = JSON.stringify([(await E.DB.prepare('SELECT * FROM money_lines').all()).results, (await E.DB.prepare('SELECT * FROM money_marks').all()).results, (await E.DB.prepare('SELECT * FROM audit').all()).results]);
    for (const word of ['234567890124', '55000', 'Paid by Ravi', 'Only half']) expect(stored).not.toContain(word);
  });
});

describe('payments from before there was a record', () => {
  it('are copied once, also when two people open the page together, and the old copy stays', async () => {
    const p = await living();
    const old = [{ id: 'old-1', ...TOKEN }, { id: 'old-2', ...REST }];
    const terms = await seal(E, { start: '2026-12-01', months: 11, rent: 35000, deposit: 70000, payments: old }, `terms:${p.id}`);
    await E.DB.prepare('UPDATE rentals SET terms = ? WHERE id = ?').bind(terms, p.id).run();
    const [mine, theirs] = await Promise.all([see(p.owner, p.id), see(p.lead, p.id)]);
    for (const v of [mine, theirs]) expect(v.record).toMatchObject({ of: 70000, agreed: 0, claimed: 70000, lines: old.map((x) => ({ ...x, side: 'owner', who: 'Asha Rao', at: null, state: 'open' })) });
    // Struck out, the old copy does not bring it back.
    await step(p.owner, p.id, 'line', { id: 'old-1', say: 'strike', note: 'Typed twice' });
    await step(p.lead, p.id, 'line', { id: 'old-2', say: 'yes' });
    expect((await see(p.co, p.id)).record).toMatchObject({ agreed: 55000, claimed: 0, lines: [{ id: 'old-1', state: 'struck' }, { id: 'old-2', state: 'agreed' }] });
    expect(await count('money_lines')).toBe(2);
    expect((await E.DB.prepare('SELECT terms FROM rentals WHERE id = ?').bind(p.id).first<any>()).terms).toBe(terms);
  });
});

describe('money before the agreement is registered', () => {
  it('stands in the draft, and a change to it asks everybody again', async () => {
    const p = await chosen();
    expect((await see(p.lead, p.id)).record).toMatchObject({ of: null, kinds: ['deposit', 'rent', 'other'], lines: [] });
    // The tenant's own word is not enough for the draft; the owner's yes is.
    const { id } = (await step(p.lead, p.id, 'pay', TOKEN)).json.record.lines[0];
    await step(p.owner, p.id, 'share');
    expect(JSON.stringify((await see(p.lead, p.id)).draft)).not.toContain('UPI 1');
    expect((await step(p.lead, p.id, 'agree', { version: (await see(p.lead, p.id)).version })).json.people[0].agreed).toBe(true);
    await step(p.owner, p.id, 'line', { id, say: 'yes' });
    const again = await see(p.lead, p.id);
    expect(again.people[0].agreed).toBe(false);
    expect(await row(p.lead, p.id)).toMatchObject({ yourMove: true });
    expect(JSON.stringify(again.draft)).toMatch(/₹15,000 by UPI on 20 November 2026, reference UPI 1, app T2/);
    // The owner writes the rest down: agreeing to the draft is a yes to it.
    await step(p.owner, p.id, 'pay', { ...REST, amount: 75000 });
    expect((await step(p.owner, p.id, 'file')).status).toBe(409);
    const v = (await step(p.lead, p.id, 'agree', { version: (await see(p.lead, p.id)).version })).json;
    expect(v).toMatchObject({ people: [{ agreed: true }], record: { of: 90000, agreed: 90000, claimed: 0 } });
    expect((await step(p.owner, p.id, 'file')).json.status).toBe('filing');
  });

  it('does not disappear when the deal comes to nothing', async () => {
    const p = await chosen();
    const { id } = (await step(p.owner, p.id, 'pay', TOKEN)).json.record.lines[0];
    await step(p.owner, p.id, 'unchoose');
    expect((await see(p.lead, p.id)).record).toMatchObject({ kinds: [], lines: [TOKEN] });
    await step(p.owner, p.id, 'decline', { note: 'Sorry' });
    await E.DB.prepare('UPDATE rentals SET updated_at = ?').bind(new Date(Date.now() - 60 * 86_400_000).toISOString()).run();
    await sweepClosed(E);
    for (const who of [p.owner, p.lead]) {
      expect(await see(who, p.id)).toMatchObject({ status: 'closed', record: { kinds: ['refund'], claimed: 15000, lines: [TOKEN] } });
      expect(await row(who, p.id)).toMatchObject({ status: 'closed' });
    }
    expect((await step(p.lead, p.id, 'line', { id, say: 'yes' })).json.record.agreed).toBe(15000);
    expect((await step(p.lead, p.id, 'pay', REST)).status).toBe(409);
    // The token goes back, and both can see that it did.
    expect((await step(p.owner, p.id, 'pay', { ...TOKEN, what: 'refund', on: '2026-11-25', ref: 'UPI 2' })).json.record).toMatchObject({ agreed: 15000, account: { held: 15000, back: 0, open: { back: 15000 }, due: 0, settled: false } });
    // And the database itself refuses to drop a deal that has lines.
    await expect(E.DB.prepare('DELETE FROM rentals WHERE id = ?').bind(p.id).run()).rejects.toThrow(/FOREIGN KEY/);
  });

  it('is not shown to the partner who files it', async () => {
    const p = await chosen(), partner = await user('partner@example.com', 'Nikhil Papers');
    await post(p.admin as Who, `/api/admin/users/${partner.actor.id}/role`, { role: 'broker' });
    await step(p.owner, p.id, 'pay', { ...TOKEN, note: 'From her brother' });
    await step(p.owner, p.id, 'terms', { terms: TERMS, partner: partner.actor.id });
    await step(p.owner, p.id, 'share');
    await step(p.lead, p.id, 'agree', { version: (await see(p.lead, p.id)).version });
    expect((await step(p.owner, p.id, 'file')).json.status).toBe('filing');
    const v = await see(partner, p.id);
    expect(v.part).toBe('partner');
    expect(v).not.toHaveProperty('record');
    expect(JSON.stringify(v)).not.toContain('From her brother');
    expect((await step(partner, p.id, 'pay', TOKEN)).status).toBe(403);
  });
});

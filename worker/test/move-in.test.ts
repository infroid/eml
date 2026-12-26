// The steps that follow a registered agreement: the home's list, each agreement's copy, and who may do what with it.
import { describe, expect, it } from 'vitest';
import { getPlan, setPlan, tickIfStands } from '../src/services/move-in';
import { loadActor } from '../src/services/users';
import { E, api, approve, completeListing, user } from './helpers';
import { OWNER, TENANT, TERMS } from './people';

type Who = { cookie: string; actor: { id: string; email: string } };
const post = (who: Who, path: string, body: unknown = {}) => api(who.cookie, 'POST', path, body);
const step = (who: Who, id: string, name: string, body: unknown = {}) => post(who, `/api/rentals/${id}/${name}`, body);
const see = async (who: Who, id: string) => (await api(who.cookie, 'GET', `/api/rentals/${id}`)).json;
const list = async (who: Who) => (await api(who.cookie, 'GET', '/api/rentals')).json.results as any[];
const plan = (who: Who, home: string) => api(who.cookie, 'GET', `/api/listings/${home}/move-in`);
const save = (who: Who, home: string, steps: unknown, revision: string | null = null) => api(who.cookie, 'PUT', `/api/listings/${home}/move-in`, { steps, revision });
const titled = (v: any, title: string) => v.moveIn.steps.find((s: any) => s.title === title);

const APP = { title: 'Register in the society app', by: 'each', due: 3, note: 'Pick the flat and register as a tenant.', link: 'https://society.example/app' };
const MAIL = { title: 'Write to the society office', by: 'owner', due: 3, mail: { to: 'Office@Example.com', copyTenants: true, subject: 'Tenants of {flat}, {building}: {tenants}', body: 'Dear office,\n\nFrom {first day} to {last day} ({months}) these people live in {flat}:\n\n{tenants}\n\nRegistered on {registered on} as {registration number}.\n\n{owner}' } };
const LIFT = { title: 'Book the lift', by: 'one', due: -2 };
const STEPS = [APP, MAIL, LIFT];

async function people() {
  const p = { owner: await user('owner@example.com', 'Asha Rao'), lead: await user('meera@example.com', 'Meera Kale'), co: await user('ravi@example.com', 'Ravi Kale'), partner: await user('partner@example.com', 'Nikhil Papers'), admin: await user('admin@example.com', 'Admin'), other: await user('other@example.com', 'Other') };
  return { ...p, home: await completeListing(p.owner.cookie) };
}
type P = Awaited<ReturnType<typeof people>>;
/** An agreement that was made elsewhere, with both tenants in it. */
async function living(p: P, start = '2099-02-01') {
  const { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, start, months: 11, rent: 30000, deposit: 90000, emails: ['meera@example.com', 'ravi@example.com'], registration: { number: 'TST-9', on: '2026-12-20' } })).json;
  for (const who of [p.lead, p.co]) await step(who, id, 'join');
  return id as string;
}

describe('the list an owner keeps for a home', () => {
  it('is saved as typed, and nobody overwrites a version they have not read', async () => {
    const p = await people();
    expect((await plan(p.owner, p.home)).json).toEqual({ title: '2 BHK in Test Society, Baner', steps: [], revision: null });
    const first = (await save(p.owner, p.home, STEPS)).json;
    expect(first.steps).toEqual([APP, { ...MAIL, mail: { ...MAIL.mail, to: 'office@example.com' } }, LIFT]);
    const late = await save(p.owner, p.home, []); // as if there were no list yet
    expect([late.status, late.json.detail.steps.length]).toEqual([409, 3]);
    await E.DB.prepare("UPDATE move_plans SET updated_at = '2026-12-01T00:00:00.000Z'").run();
    expect((await save(p.owner, p.home, [LIFT], first.revision)).status).toBe(409);
    expect((await save(p.owner, p.home, [LIFT], '2026-12-01T00:00:00.000Z')).json.steps).toEqual([LIFT]);
  });

  it('refuses what would mislead somebody later', async () => {
    const p = await people();
    const bad: [string, unknown][] = [
      ['an email on a tenant step', { ...MAIL, by: 'each' }], ['a word we cannot fill in', { ...MAIL, mail: { ...MAIL.mail, body: 'Their PAN is {pan}.' } }], ['a link without https', { ...APP, link: 'http://society.example' }],
      ['nobody to do it', { title: 'Keys' }], ['a misspelt field', { ...APP, when: 3 }], ['an Aadhaar number', { ...APP, note: 'Use 2345 6789 0124' }], ['no title', { ...APP, title: ' ' }],
    ];
    for (const [what, s] of bad) expect((await save(p.owner, p.home, [s])).status, what).toBe(400);
    expect((await save(p.owner, p.home, Array(21).fill(LIFT))).status).toBe(400);
    expect((await save(p.owner, p.home, 'steps')).status).toBe(400);
    expect((await plan(p.owner, p.home)).json.revision).toBeNull();
  });

  it('is private: not on the page of the home, not for other people', async () => {
    const p = await people();
    await save(p.owner, p.home, STEPS);
    expect((await plan(p.other, p.home)).status).toBe(404);
    expect((await save(p.other, p.home, [])).status).toBe(404);
    expect((await api(null, 'GET', `/api/listings/${p.home}/move-in`)).status).toBe(401);
    await post(p.owner, `/api/listings/${p.home}/submit`);
    const slug = (await approve(p.admin.cookie, p.home)).json.slug;
    for (const path of [`/l/${slug}`, `/l/${slug}.md`, `/api/public/listings/${slug}`]) expect((await api(null, 'GET', path)).text, path).not.toMatch(/office@example|society app/);
    // An owner's assistant may keep the list. An admin's assistant may not touch the homes of others.
    const ai = async (who: Who) => (await loadActor(E, who.actor.id, 'mcp'))!;
    expect((await getPlan(E, await ai(p.owner), p.home)).steps).toHaveLength(3);
    await expect(setPlan(E, await ai(p.admin), p.home, [])).rejects.toMatchObject({ status: 404 });
    // An admin edits homes on the web, but not this list: it decides what tenants are told and where the owner's email goes.
    expect((await plan(p.admin, p.home)).status).toBe(404);
    expect((await save(p.admin, p.home, [], (await plan(p.owner, p.home)).json.revision)).status).toBe(404);
  });
});

describe('the steps of an agreement', () => {
  it('are copied when a partner registers it, filled in for the owner, and never shown to the partner', async () => {
    const p = await people();
    await save(p.owner, p.home, STEPS);
    await post(p.owner, `/api/listings/${p.home}/submit`);
    const slug = (await approve(p.admin.cookie, p.home)).json.slug;
    await post(p.admin, `/api/admin/users/${p.partner.actor.id}/role`, { role: 'broker' });
    for (const [who, d] of [[p.owner, OWNER], [p.lead, TENANT], [p.co, { ...TENANT, name: 'Ravi Kale', phone: '9800000003', pan: 'KLMPR9876Z' }]] as const) await api(who.cookie, 'PUT', '/api/me/details', { ...d, consent: true });
    const { id } = (await post(p.lead, '/api/rentals', { home: slug })).json;
    await step(p.lead, id, 'invite', { email: 'ravi@example.com' });
    await step(p.co, id, 'join');
    await step(p.lead, id, 'send', { moveIn: '2027-02-01', months: 11 });
    await step(p.owner, id, 'choose');
    await step(p.owner, id, 'terms', { terms: TERMS, partner: p.partner.actor.id });
    await step(p.owner, id, 'share');
    for (const who of [p.lead, p.co]) await step(who, id, 'agree', { version: (await see(who, id)).version });
    await step(p.owner, id, 'file');
    expect((await see(p.lead, id)).moveIn).toBeNull(); // not before it is registered
    expect(JSON.stringify(await see(p.partner, id))).not.toMatch(/moveIn|office@example/);
    await api(p.partner.cookie, 'POST', `/api/rentals/${id}/papers?kind=agreement&name=deed.pdf`, new TextEncoder().encode(`%PDF-1.4\n${'made up '.repeat(20)}`));
    expect((await step(p.partner, id, 'done', { number: 'TST-1-2027', on: '2027-01-20' })).json).toEqual({ left: true });

    const v = await see(p.owner, id);
    expect(v.moveIn.steps.map((s: any) => [s.title, s.on, s.mine, s.done])).toEqual([[APP.title, '2027-02-04', false, false], [MAIL.title, '2027-02-04', true, false], [LIFT.title, '2027-01-30', false, false]]);
    expect(titled(v, MAIL.title).mail).toEqual({
      to: 'office@example.com', cc: ['meera@example.com', 'ravi@example.com'], gaps: [], subject: 'Tenants of B-502, Test Society: Meera Kale and Ravi Kale',
      body: 'Dear office,\n\nFrom 1 February 2027 to 31 December 2027 (11 months) these people live in B-502:\n\n1. Meera Kale\n2. Ravi Kale\n\nRegistered on 20 January 2027 as TST-1-2027.\n\nAsha Rao',
    });
    // The tenants read where it goes and what it says about them, not the email. Nothing is stored in the clear.
    const t = await see(p.lead, id);
    expect(titled(t, MAIL.title)).toMatchObject({ mine: false, mail: null, tells: { to: 'office@example.com', copy: true, about: ['flat', 'building', 'tenants', 'first day', 'last day', 'months', 'registered on', 'registration number', 'owner'] } });
    expect(t.moveIn.typed).toBeUndefined();
    expect((await E.DB.prepare('SELECT move_in FROM rentals WHERE id = ?').bind(id).first<{ move_in: string }>())!.move_in).not.toContain('society');
  });

  it('are ticked by whoever they belong to, and wait in the list until then', async () => {
    const p = await people();
    await save(p.owner, p.home, STEPS);
    const id = await living(p);
    const [app, mail, lift] = (await see(p.owner, id)).moveIn.steps.map((s: any) => s.id);
    expect([(await list(p.owner))[0], (await list(p.lead))[0]]).toMatchObject([{ yourMove: true, todo: 1 }, { yourMove: true, todo: 2 }]);

    expect((await step(p.owner, id, 'tick', { id: app })).status).toBe(403);
    expect((await step(p.lead, id, 'tick', { id: mail })).status).toBe(403);
    expect((await step(p.lead, id, 'tick', { id: 'nothing' })).status).toBe(404);
    expect((await step(p.other, id, 'tick', { id: app })).status).toBe(404);

    // One tenant settles the lift for everybody. The app is each person's own.
    await step(p.lead, id, 'tick', { id: lift });
    const half = (await step(p.lead, id, 'tick', { id: app })).json;
    expect(titled(half, LIFT.title)).toMatchObject({ done: true, doneBy: 'Meera Kale', undo: true });
    expect(titled(half, APP.title)).toMatchObject({ done: false, settled: true, each: [{ name: 'Meera Kale', me: true, done: true }, { name: 'Ravi Kale', me: false, done: false }] });
    expect([(await list(p.lead))[0], (await list(p.co))[0]]).toMatchObject([{ yourMove: false, todo: 0 }, { yourMove: true, todo: 1 }]);
    await Promise.all([step(p.co, id, 'tick', { id: app }), step(p.owner, id, 'tick', { id: mail })]);
    const all = await see(p.owner, id);
    expect(all.moveIn.steps.every((s: any) => s.done)).toBe(true);
    expect(titled(all, MAIL.title).mail).toBeNull(); // sent, so the filled-in words are not shown again

    // Only your own tick comes back.
    await step(p.co, id, 'untick', { id: lift });
    expect(titled(await see(p.co, id), LIFT.title).done).toBe(true);
    await step(p.lead, id, 'untick', { id: lift });
    expect(titled(await see(p.co, id), LIFT.title)).toMatchObject({ done: false, settled: false });
  });

  it('can be changed for this agreement alone, and a step that stays keeps its ticks', async () => {
    const p = await people();
    await save(p.owner, p.home, STEPS);
    const id = await living(p);
    const { typed, revision } = (await see(p.owner, id)).moveIn;
    for (const [who, i] of [[p.lead, 0], [p.owner, 1], [p.lead, 2]] as const) await step(who, id, 'tick', { id: typed[i].id });
    expect((await step(p.lead, id, 'movein', { steps: [] })).status).toBe(403);

    const keys = { title: 'Hand over the keys', by: 'owner', due: 0 };
    const next = (await step(p.owner, id, 'movein', { revision, steps: [keys, { ...typed[1], title: 'Email the office' }, { ...typed[2], by: 'each' }, { ...typed[1], title: 'The same id twice' }] })).json;
    expect(next.moveIn.steps.map((s: any) => [s.title, s.done])).toEqual([[keys.title, false], ['Email the office', true], [LIFT.title, false], ['The same id twice', false]]);
    expect(new Set(next.moveIn.steps.map((s: any) => s.id)).size).toBe(4);
    expect((await E.DB.prepare('SELECT COUNT(*) AS n FROM move_ticks').first<{ n: number }>())!.n).toBe(1);
    expect((await plan(p.owner, p.home)).json.steps).toHaveLength(3); // the home's list is as it was
    // A second tab that still shows the older list saves nothing, and no tick is lost.
    expect((await step(p.owner, id, 'movein', { revision, steps: [] })).status).toBe(409);
    expect((await step(p.owner, id, 'movein', { steps: [] })).status).toBe(409);
    const at = next.moveIn.revision;
    expect((await step(p.owner, id, 'movein', { revision: at, steps: [{ ...keys, by: 'nobody' }] })).status).toBe(400);
    expect((await step(p.owner, id, 'movein', { revision: at, steps: [] })).json.moveIn).toEqual({ steps: [], typed: [], revision: null });
  });

  it('ask again when the owner changes an email that was sent already', async () => {
    const p = await people();
    await save(p.owner, p.home, [MAIL]);
    const id = await living(p);
    const { typed: [mail], revision } = (await see(p.owner, id)).moveIn;
    await step(p.owner, id, 'tick', { id: mail.id });
    const renamed = (await step(p.owner, id, 'movein', { revision, steps: [{ ...mail, title: 'Email the office', due: 5 }] })).json.moveIn;
    expect(renamed.steps[0]).toMatchObject({ done: true, mail: null });
    const moved = (await step(p.owner, id, 'movein', { revision: renamed.revision, steps: [{ ...renamed.typed[0], mail: { ...mail.mail, to: 'new@example.com' } }] })).json.moveIn;
    expect(moved.steps[0]).toMatchObject({ done: false, mail: { to: 'new@example.com' } });
  });

  it('take a tick only from somebody who is still in the agreement, on a list that still stands', async () => {
    const p = await people();
    await save(p.owner, p.home, [LIFT]);
    const id = await living(p);
    const { typed: [lift] } = (await see(p.owner, id)).moveIn;
    const row = (await E.DB.prepare('SELECT * FROM rentals WHERE id = ?').bind(id).first<any>())!;
    const ticks = async () => (await E.DB.prepare('SELECT COUNT(*) AS n FROM move_ticks').first<{ n: number }>())!.n;
    // Both requests were let in before something changed, and write only afterwards.
    await tickIfStands(E, { ...row, move_in: 'an older list' }, lift.id, p.lead.actor.id, false).run();
    expect(await ticks()).toBe(0);
    await E.DB.prepare("DELETE FROM rental_people WHERE email = 'ravi@example.com'").run(); // the app keeps whoever said yes, so this is only the guard behind it
    await tickIfStands(E, row, lift.id, p.co.actor.id, false).run();
    expect(await ticks()).toBe(0);
    await tickIfStands(E, row, lift.id, p.lead.actor.id, false).run();
    expect(await ticks()).toBe(1);
  });

  it('do not appear for tenants who live there already, and name what an email still lacks', async () => {
    const p = await people();
    await save(p.owner, p.home, STEPS);
    const { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, start: '2026-01-01', months: 11, rent: 30000, deposit: 0, emails: ['meera@example.com'] })).json;
    expect((await see(p.owner, id)).moveIn.steps).toEqual([]);
    expect((await see(p.lead, id)).moveIn).toBeUndefined(); // she has not said yes
    const v = (await step(p.owner, id, 'movein', { steps: [MAIL], revision: null })).json;
    expect(v.moveIn.steps[0].mail).toMatchObject({ cc: ['meera@example.com'], gaps: ['registered on', 'registration number'] });
    expect(v.moveIn.steps[0].mail.body).toContain('1. meera@example.com\n\nRegistered on [registered on] as [registration number].');
  });
});

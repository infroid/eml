import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXTS } from '../src/services/message-texts';
import { today } from '../src/util';
import { E, FULL, api, approve, completeListing, user } from './helpers';
import { OWNER, TENANT, TERMS } from './people';

type Who = { cookie: string; actor: { id: string; email: string } };
type Sent = { url: string; key: string | null; auth: string | null; body: any };
const sent: Sent[] = [];
let answer = 200;
const post = (who: Who | null, path: string, body: unknown = {}) => api(who?.cookie ?? null, 'POST', path, body);
const step = async (who: Who, id: string, name: string, body: unknown = {}) => {
  const r = await post(who, `/api/rentals/${id}/${name}`, body);
  expect(r.status, `${name}: ${r.text}`).toBe(200);
  return r.json;
};
const rows = async () => (await E.DB.prepare('SELECT * FROM messages').all<any>()).results;
/** Everything that went out since the last time, once `n` messages are through: "address: subject", sorted. */
async function told(n: number) {
  await vi.waitFor(async () => { expect(sent.length).toBeGreaterThanOrEqual(n); expect((await rows()).filter((r) => r.state === 'sending')).toEqual([]); }, { timeout: 3000 });
  await new Promise((r) => setTimeout(r, 30)); // one too many would show up now
  return sent.splice(0).map((s) => `${s.body.to}: ${s.body.subject ?? s.body.template.name}`).sort();
}
const emailsOn = () => { E.RESEND_KEY = 're_test_0123456789'; };
const whatsAppOn = () => { E.WHATSAPP_TOKEN = 'wa-test-0123456789'; E.WHATSAPP_NUMBER_ID = '1000000001'; };

beforeEach(() => {
  sent.length = 0; answer = 200;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const h = new Headers(init?.headers);
    sent.push({ url: String(url), key: h.get('Idempotency-Key'), auth: h.get('Authorization'), body: JSON.parse(String(init?.body)) });
    return new Response('{}', { status: answer });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const k of ['RESEND_KEY', 'EMAIL_DAILY_LIMIT', 'WHATSAPP_TOKEN', 'WHATSAPP_NUMBER_ID', 'WHATSAPP_DAILY_LIMIT'] as const) delete E[k];
});

const CO = { ...TENANT, name: 'Ravi Kale', phone: '9800000003', pan: 'KLMPR9876Z' };
/** An owner with a live home, two tenants, a partner broker and an admin. Nothing is sent while they are made. */
async function people() {
  const p = { owner: await user('owner@example.com', 'Asha Rao'), lead: await user('meera@example.com', 'Meera Kale'), co: await user('ravi@example.com', 'Ravi Kale'), partner: await user('partner@example.com', 'Nikhil Papers'), admin: await user('admin@example.com', 'Admin') };
  const home = await completeListing(p.owner.cookie);
  await post(p.owner, `/api/listings/${home}/submit`);
  const slug = (await approve(p.admin.cookie, home)).json.slug as string;
  await post(p.admin, `/api/admin/users/${p.partner.actor.id}/role`, { role: 'broker' });
  for (const [who, d] of [[p.owner, OWNER], [p.lead, TENANT], [p.co, CO]] as [Who, object][]) await api(who.cookie, 'PUT', '/api/me/details', { ...d, consent: true });
  return { ...p, home, slug };
}
type P = Awaited<ReturnType<typeof people>>;
const ask = async (who: Who, slug: string) => (await post(who, '/api/rentals', { home: slug })).json.id as string;
const agree = async (who: Who, id: string) => step(who, id, 'agree', { version: (await api(who.cookie, 'GET', `/api/rentals/${id}`)).json.version });
/** The whole way. `after` runs after each step with its name. */
async function wholeDeal(p: P, after: (name: string) => Promise<void> = async () => {}, police?: Who) {
  const id = await ask(p.lead, p.slug);
  const go = async (who: Who, name: string, body?: unknown) => { await step(who, id, name, body); await after(name); };
  await go(p.lead, 'visit', { on: '2099-01-10', slot: 'morning' });
  await go(p.owner, 'answer', { ok: true });
  await go(p.lead, 'invite', { email: 'ravi@example.com' });
  await go(p.co, 'join');
  await go(p.lead, 'send', { moveIn: '2027-02-01', months: 11 });
  await go(p.owner, 'choose');
  await go(p.owner, 'terms', { terms: TERMS, partner: p.partner.actor.id, police: police?.actor.id ?? null });
  await go(p.owner, 'share');
  await agree(p.lead, id); await after('agree');
  await agree(p.co, id); await after('agree by the last');
  await go(p.owner, 'file');
  const pdf = await api(p.partner.cookie, 'POST', `/api/rentals/${id}/papers?kind=agreement&name=deed.pdf`, new TextEncoder().encode(`%PDF-1.4\n${'made up '.repeat(40)}`));
  expect(pdf.status, pdf.text).toBe(201);
  await go(p.partner, 'done', { number: 'HVL-1-2027', on: '2026-12-20' });
  return id;
}

describe('while both ways are off', () => {
  it('a whole deal and a review send nothing, write nothing down and offer no choice', async () => {
    const p = await people();
    await wholeDeal(p);
    await api(null, 'POST', '/api/tick', {}, { Authorization: 'Bearer test-tick-secret' });
    await new Promise((r) => setTimeout(r, 50));
    expect(sent).toEqual([]);
    expect(await rows()).toEqual([]);
    expect((await api(null, 'GET', '/api/health')).json.config).toMatchObject({ email: false, whatsapp: false });
    expect((await api(p.lead.cookie, 'GET', '/api/me')).json.messages).toEqual({ email: false, whatsapp: false });
    expect((await api(p.lead.cookie, 'PUT', '/api/me/messages', { whatsapp: true })).status).toBe(409);
  });
  it('half of what WhatsApp needs is still off, and switching on sends nothing old', async () => {
    E.WHATSAPP_TOKEN = 'wa-test-0123456789';
    const p = await people(), id = await ask(p.lead, p.slug);
    await step(p.lead, id, 'visit', { on: '2099-01-10', slot: 'morning' });
    emailsOn();
    await api(null, 'POST', '/api/tick', {}, { Authorization: 'Bearer test-tick-secret' });
    await new Promise((r) => setTimeout(r, 50));
    expect(sent).toEqual([]);
  });
});

describe('emails', () => {
  it('tell the person whose turn it is after each step, and never the one who took it', async () => {
    const p = await people(), log: Record<string, string[]> = {};
    emailsOn();
    const expected: Record<string, number> = { visit: 1, answer: 1, invite: 1, send: 1, choose: 2, share: 2, 'agree by the last': 1, file: 1, done: 3 };
    await wholeDeal(p, async (name) => { log[name] = await told(expected[name] ?? 0); });
    expect(log).toEqual({
      visit: ['owner@example.com: Somebody would like to visit your home'],
      answer: ['meera@example.com: The owner answered about your visit'],
      invite: ['ravi@example.com: You were added as a tenant'],
      join: [],
      send: ['owner@example.com: Somebody would like to rent your home'],
      choose: ['meera@example.com: The owner chose you', 'ravi@example.com: The owner chose you'],
      terms: [],
      share: ['meera@example.com: Your rent agreement is ready to read', 'ravi@example.com: Your rent agreement is ready to read'],
      agree: [],
      'agree by the last': ['owner@example.com: Every tenant agreed'],
      file: ['partner@example.com: An agreement is yours to register'],
      done: ['meera@example.com: Your rent agreement is registered', 'owner@example.com: Your rent agreement is registered', 'ravi@example.com: Your rent agreement is registered'],
    });
    expect((await rows()).every((r) => r.state === 'sent' && r.way === 'email')).toBe(true);
  });

  it('are a line and a link, with nothing about the people', async () => {
    const p = await people();
    emailsOn();
    const all: Sent[] = [];
    const id = await wholeDeal(p, async () => { await new Promise((r) => setTimeout(r, 30)); all.push(...sent.splice(0)); });
    expect(all).toHaveLength(13);
    for (const s of all) {
      expect(s.url).toBe('https://api.resend.com/emails');
      expect(s.auth).toBe('Bearer re_test_0123456789');
      expect(s.key!.length).toBeLessThanOrEqual(256);
      expect(s.body).toMatchObject({ from: 'EaseMyLease <updates@easymylease.in>', reply_to: 'easemylease@infroid.in' });
      expect(s.body.text).toContain(`https://eml.test/app/#/rental/${id}`);
      expect(s.body.text).toContain('To stop these emails: https://eml.test/app/#/messages');
      expect(JSON.stringify(s.body)).not.toMatch(/Asha|Meera|Ravi|Nikhil|98000000|ABCPR|FGHPK|30,?000|HVL|B-502/);
    }
  });

  it('stop for somebody who switched them off, and for a blocked person', async () => {
    const p = await people(), id = await ask(p.lead, p.slug);
    emailsOn();
    expect((await api(p.owner.cookie, 'PUT', '/api/me/messages', { email: false })).json).toMatchObject({ email: false, whatsapp: false });
    await step(p.lead, id, 'visit', { on: '2099-01-10', slot: 'morning' });
    await E.DB.prepare('UPDATE users SET disabled = 1 WHERE id = ?').bind(p.lead.actor.id).run();
    await step(p.owner, id, 'answer', { ok: true });
    expect(await told(0)).toEqual([]);
  });

  it('do not tell the owner about a request that was never sent', async () => {
    const p = await people(), id = await ask(p.lead, p.slug);
    emailsOn();
    await step(p.lead, id, 'withdraw');
    expect(await told(0)).toEqual([]);
  });

  it('tell everybody else who asked for the home once it is let', async () => {
    const p = await people(), other = await user('other@example.com', 'Other');
    await api(other.cookie, 'PUT', '/api/me/details', { ...TENANT, name: 'Other Person', consent: true });
    await step(other, await ask(other, p.slug), 'send', { moveIn: '2027-02-01', months: 11 });
    let last: string[] = [];
    emailsOn();
    await wholeDeal(p, async (name) => { last = await told(name === 'done' ? 4 : 0); });
    expect(last).toContain('other@example.com: A request has ended');
  });

  it('follow the police verification: whoever does it, the tenants who are asked, and the end', async () => {
    const p = await people(), rupa = await user('rupa@example.com', 'Rupa Station');
    await post(p.admin, `/api/admin/users/${rupa.actor.id}/role`, { role: 'broker' });
    emailsOn();
    let last: string[] = [];
    const count: Record<string, number> = { visit: 1, answer: 1, invite: 1, send: 1, choose: 2, share: 2, 'agree by the last': 1, file: 1, done: 4 };
    const id = await wholeDeal(p, async (name) => { last = await told(count[name] ?? 0); }, rupa);
    expect(last).toContain('rupa@example.com: A police verification is yours to do');
    await step(rupa, id, 'policeReturn', { note: 'A photo of Asha is missing' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0].body)).not.toMatch(/photo|Asha|Rupa/);
    expect(await told(1)).toEqual(['owner@example.com: The police verification came back to you']);
    // Somebody the tenants never said yes to: they are asked, and that person hears of it after the last yes.
    await step(p.owner, id, 'police', { who: p.partner.actor.id });
    expect(await told(2)).toEqual(['meera@example.com: Who may have your details for the police?', 'ravi@example.com: Who may have your details for the police?']);
    await step(p.lead, id, 'allow', { who: p.partner.actor.id });
    expect(await told(0)).toEqual([]);
    await step(p.co, id, 'allow', { who: p.partner.actor.id });
    expect(await told(1)).toEqual(['partner@example.com: A police verification is yours to do']);
    expect((await api(p.partner.cookie, 'POST', `/api/rentals/${id}/papers?kind=police&name=report.pdf`, new TextEncoder().encode(`%PDF-1.4\n${'made up '.repeat(40)}`))).status).toBe(201);
    await step(p.partner, id, 'policeDone');
    expect(await told(3)).toEqual(['meera@example.com: The police verification is done', 'owner@example.com: The police verification is done', 'ravi@example.com: The police verification is done']);
  });

  it('ask the tenants for the owner too, and tell the owner after the last yes', async () => {
    const p = await people(), { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, start: '2026-12-01', months: 11, rent: 30000, deposit: 0, emails: ['meera@example.com'] })).json;
    await step(p.lead, id, 'join');
    emailsOn();
    await step(p.owner, id, 'police', { who: null });
    expect(await told(1)).toEqual(['meera@example.com: Who may have your details for the police?']);
    await step(p.lead, id, 'allow', { who: p.owner.actor.id });
    expect(await told(1)).toEqual(['owner@example.com: A police verification is yours to do']);
  });

  it('tell the tenants about a changed move-in list, only those with a step to do and once a day', async () => {
    const p = await people(), { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, start: '2099-02-01', months: 11, rent: 30000, deposit: 0, emails: ['meera@example.com', 'ravi@example.com', 'new@example.com'], registration: { number: 'TST-9', on: '2026-12-20' } })).json;
    for (const who of [p.lead, p.co]) await step(who, id, 'join');
    const list = async () => (await api(p.owner.cookie, 'GET', `/api/rentals/${id}`)).json.moveIn;
    const save = async (steps: unknown[]) => step(p.owner, id, 'movein', { steps, revision: (await list()).revision });
    emailsOn();
    await save([{ title: 'Leave the keys with the guard', by: 'owner' }]);
    expect(await told(0)).toEqual([]);
    const APP = { title: 'Register in the society app', by: 'each', note: 'Gate code 4417' };
    await save([APP]);
    const [{ id: app }] = (await list()).steps;
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0].body.text).toContain(`https://eml.test/app/#/rental/${id}`);
    expect(JSON.stringify(sent.map((s) => s.body))).not.toMatch(/society app|4417|Asha/);
    expect(await told(2)).toEqual(['meera@example.com: Your steps for moving', 'ravi@example.com: Your steps for moving']); // not the one who has not said yes
    await save([{ ...APP, id: app, title: 'Register in the app of the society' }]);
    expect(await told(0)).toEqual([]);
    await E.DB.prepare('DELETE FROM messages').run(); // as if it were the next day
    await step(p.lead, id, 'tick', { id: app });
    await step(p.lead, id, 'untick', { id: app });
    await step(p.lead, id, 'tick', { id: app });
    expect(await told(0)).toEqual([]);
    await save([{ ...APP, id: app, due: 3 }]);
    expect(await told(1)).toEqual(['ravi@example.com: Your steps for moving']);
  });

  it('tell the other side what waits for them on the way out, and never the day or a word of it', async () => {
    const p = await people(), day = today(), { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, start: '2026-12-01', months: 11, rent: 30000, deposit: 0, emails: ['meera@example.com', 'ravi@example.com'] })).json;
    for (const who of [p.lead, p.co]) await step(who, id, 'join');
    const both = (subject: string) => ['meera@example.com', 'ravi@example.com'].map((x) => `${x}: ${subject}`);
    emailsOn();
    const { exit } = await step(p.lead, id, 'notice', { lastDay: day, why: 'We move to Nashik' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0].body)).not.toMatch(/Nashik|Meera|202\d/);
    expect(await told(1)).toEqual(['owner@example.com: A last day waits for your answer']);
    await step(p.owner, id, 'noticeAnswer', { id: exit.pending.id, say: 'yes' });
    expect(await told(2)).toEqual(both('There is an answer about the last day'));
    const record = { kind: 'out', on: day, meters: [], note: 'All clean' };
    const { seen } = (await step(p.owner, id, 'handover', record)).exit.handover.out;
    expect(await told(2)).toEqual(both('Is this how the home was?'));
    const again = (await step(p.owner, id, 'handover', { ...record, seen, keys: 'Two' })).exit.handover.out.seen;
    expect(await told(0), 'once a day').toEqual([]);
    await step(p.co, id, 'handoverYes', { kind: 'out', seen: again });
    expect(await told(0)).toEqual([]);
    await step(p.lead, id, 'settle', { seen: 0 });
    expect(await told(1)).toEqual(['owner@example.com: Is everything settled?']);
  });

  it('tell the other side about a payment that waits for their answer, and nobody once it is settled', async () => {
    const p = await people(), { id } = (await post(p.owner, '/api/rentals/existing', { home: p.home, start: '2026-12-01', months: 11, rent: 30000, deposit: 70000, emails: ['meera@example.com', 'ravi@example.com', 'new@example.com'], registration: { number: 'TST-9', on: '2026-12-20' } })).json;
    for (const who of [p.lead, p.co]) await step(who, id, 'join');
    const OWNER_HEARS = ['owner@example.com: A payment waits for your answer'], TENANTS_HEAR = ['meera@example.com: A payment waits for your answer', 'ravi@example.com: A payment waits for your answer'];
    const pay = async (who: Who, amount: number) => (await step(who, id, 'pay', { what: 'deposit', amount, on: '2026-12-02', by: 'upi', ref: 'UPI-4417' })).record.lines.find((l: any) => l.amount === amount).id as string;
    const say = (who: Who, line: string, word: string) => step(who, id, 'line', { id: line, say: word, note: 'Never arrived' });
    emailsOn();
    const first = await pay(p.lead, 15000);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.text).toContain(`https://eml.test/app/#/rental/${id}`);
    expect(JSON.stringify(sent[0].body)).not.toMatch(/15,?000|4417|Meera/);
    expect(await told(1)).toEqual(OWNER_HEARS);
    const second = await pay(p.lead, 16000);
    expect(await told(0), 'the first one still waits').toEqual([]);
    await say(p.owner, first, 'yes');
    expect(await told(0)).toEqual([]);
    await say(p.owner, second, 'no');
    expect(await told(2)).toEqual(TENANTS_HEAR);
    await say(p.lead, second, 'strike');
    expect(await told(0)).toEqual([]);
    await say(p.lead, first, 'strike'); // both agreed on it, so the owner has to say yes to that
    expect(await told(1)).toEqual(OWNER_HEARS);
    await say(p.owner, first, 'strike');
    expect(await told(0)).toEqual([]);
    await pay(p.owner, 17000);
    expect(await told(2)).toEqual(TENANTS_HEAR);
  });

  it('go to a stranger once for each deal, and show no title that no admin has read', async () => {
    const p = await people(), id = await ask(p.lead, p.slug);
    emailsOn();
    for (let i = 0; i < 2; i++) { await step(p.lead, id, 'invite', { email: 'new@example.com' }); await step(p.lead, id, 'remove', { email: 'new@example.com' }); }
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.text).toContain('Sign in with Google at this address');
    expect(sent[0].body.text).toContain(FULL.title);
    sent.length = 0;
    const draft = await completeListing(p.owner.cookie, { title: 'Win money at evil.example <b>now</b>' });
    const r = await post(p.owner, '/api/rentals/existing', { home: draft, start: '2026-12-01', months: 11, rent: 30000, deposit: 0, emails: ['someone@example.com'] });
    expect(r.status, r.text).toBe(201);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.text).toContain('Somebody added you as a tenant for a home.');
    expect(JSON.stringify(sent[0].body)).not.toContain('evil');
  });

  it('keep the limits: for the day, for a stranger, and for one person who types many addresses', async () => {
    const p = await people(), day = new Date().toISOString().slice(0, 10);
    emailsOn();
    const invite = async (email: string) => {
      const id = await ask(p.lead, p.slug);
      await step(p.lead, id, 'invite', { email });
      await step(p.lead, id, 'withdraw');
      await new Promise((r) => setTimeout(r, 30));
    };
    for (let i = 0; i < 5; i++) await invite('new@example.com');
    expect(sent).toHaveLength(3);
    for (let i = 0; i < 10; i++) await invite(`n${i}@example.com`);
    expect(sent).toHaveLength(10);
    sent.length = 0;
    E.EMAIL_DAILY_LIMIT = '10';
    await step(p.lead, await ask(p.lead, p.slug), 'visit', { on: '2099-01-10', slot: 'morning' });
    expect(await told(0)).toEqual([]);
    expect(await rows()).toHaveLength(10);
    expect((await rows()).every((r) => r.day === day)).toBe(true);
  });

  it('that fail are counted and stop nobody', async () => {
    const p = await people(), id = await ask(p.lead, p.slug);
    emailsOn(); answer = 422;
    await step(p.lead, id, 'visit', { on: '2099-01-10', slot: 'morning' });
    await vi.waitFor(async () => expect(await rows()).toMatchObject([{ state: 'failed', error: 'HTTP 422' }]));
    expect((await api(p.admin.cookie, 'GET', '/api/admin/messages')).json).toMatchObject({ email: { on: true, today: 1, failed: 1, limit: 100 }, whatsapp: { on: false, today: 0 } });
    expect((await api(p.owner.cookie, 'GET', '/api/admin/messages')).status).toBe(403);
  });
});

describe('emails about a listing', () => {
  it('reach the admins, then the owner, and ask once whether a silent home is still free', async () => {
    emailsOn();
    const owner = await user('owner@example.com'), admin = await user('admin@example.com');
    const id = await completeListing(owner.cookie);
    await post(owner, `/api/listings/${id}/submit`);
    expect(await told(1)).toEqual(['admin@example.com: A home waits for review']);
    await post(admin, `/api/admin/listings/${id}/reject`, { note: 'More light in the photos, please' });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0].body)).not.toContain('More light');
    expect(await told(1)).toEqual(['owner@example.com: Your listing needs a change']);
    await post(owner, `/api/listings/${id}/submit`);
    await told(1);
    await approve(admin.cookie, id);
    expect(await told(1)).toEqual(['owner@example.com: Your home is approved']);
    await E.DB.prepare("UPDATE listings SET last_confirmed_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").bind(id).run();
    for (const n of [1, 0]) {
      await api(null, 'POST', '/api/tick', {}, { Authorization: 'Bearer test-tick-secret' });
      expect(await told(n)).toEqual(n ? ['owner@example.com: Is your home still free?'] : []);
    }
    await post(admin, `/api/admin/listings/${id}/take-down`, { reason: 'It is let' });
    expect(await told(1)).toEqual(['owner@example.com: Your listing needs a change']);
  });
});

describe('WhatsApp', () => {
  it('goes only to somebody who said yes, at the number in their own details, with a template and nothing else', async () => {
    const p = await people(), id = await ask(p.lead, p.slug);
    whatsAppOn();
    await step(p.lead, id, 'visit', { on: '2099-01-10', slot: 'morning' });
    expect(await told(0)).toEqual([]);
    expect((await api(p.lead.cookie, 'PUT', '/api/me/messages', { whatsapp: true })).json).toMatchObject({ on: { email: false, whatsapp: true }, whatsapp: true, hasNumber: true });
    await step(p.owner, id, 'answer', { ok: true });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ url: 'https://graph.facebook.com/v26.0/1000000001/messages', auth: 'Bearer wa-test-0123456789' });
    expect(sent[0].body).toEqual({
      messaging_product: 'whatsapp', to: '919800000002', type: 'template',
      template: { name: 'eml_visit_answered', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: FULL.title }] }] },
    });
    await told(1);
    expect(JSON.stringify(await rows())).not.toMatch(/98000|example\.com/);
  });

  it('needs a number first, and ends when the details are deleted or the person says no', async () => {
    const p = await people(), id = await ask(p.lead, p.slug), nobody = await user('nobody@example.com');
    whatsAppOn();
    expect((await api(nobody.cookie, 'PUT', '/api/me/messages', { whatsapp: true })).status).toBe(400);
    await api(p.lead.cookie, 'PUT', '/api/me/messages', { whatsapp: true });
    await api(p.owner.cookie, 'PUT', '/api/me/messages', { whatsapp: true });
    await api(p.owner.cookie, 'PUT', '/api/me/messages', { whatsapp: false });
    await step(p.lead, id, 'visit', { on: '2099-01-10', slot: 'morning' });
    await api(p.lead.cookie, 'DELETE', '/api/me/details');
    await step(p.owner, id, 'answer', { ok: false });
    expect(await told(0)).toEqual([]);
  });

  it('works beside email, each with its own limit', async () => {
    const p = await people(), id = await ask(p.lead, p.slug);
    whatsAppOn(); emailsOn(); E.WHATSAPP_DAILY_LIMIT = '0';
    await api(p.owner.cookie, 'PUT', '/api/me/messages', { whatsapp: true });
    await step(p.lead, id, 'visit', { on: '2099-01-10', slot: 'morning' });
    expect(await told(1)).toEqual(['owner@example.com: Somebody would like to visit your home']);
  });
});

describe('the texts', () => {
  it('fit what Meta approves: the title once at most, never first or last, and short enough', () => {
    for (const [kind, { line, subject }] of Object.entries(TEXTS)) {
      expect(line.split('{home}').length, kind).toBeLessThanOrEqual(2);
      expect(line, kind).toMatch(/^[A-Z](?!.*\{home\}[.?!]?$).*[.?!]$/);
      expect(line.replace('{home}', 'x'.repeat(120)).length, kind).toBeLessThan(300);
      expect(subject.length, kind).toBeLessThan(60);
      expect(kind).toMatch(/^[a-z_]+$/);
    }
    expect(new Set(Object.values(TEXTS).map((t) => t.line)).size).toBe(Object.keys(TEXTS).length);
  });
});

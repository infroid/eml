import { describe, expect, it } from 'vitest';
import { E, FULL, JPEG, api, approve, completeListing, user } from './helpers';

/** A live home, its owner and an admin. */
async function liveHome(overrides: Record<string, unknown> = {}) {
  const [owner, admin] = [await user('friend@example.com'), await user('admin@example.com')];
  const id = await completeListing(owner.cookie, overrides);
  await api(owner.cookie, 'POST', `/api/listings/${id}/submit`);
  const slug = (await approve(admin.cookie, id)).json.slug as string;
  const mine = async () => (await api(owner.cookie, 'GET', `/api/listings/${id}`)).json;
  const seen = async () => (await api(null, 'GET', `/api/public/listings/${slug}`)).json;
  const patch = (body: unknown) => api(owner.cookie, 'PATCH', `/api/listings/${id}`, body);
  const queue = async () => (await api(admin.cookie, 'GET', '/api/admin/queue')).json as any[];
  const sendBack = (note: string) => api(admin.cookie, 'POST', `/api/admin/listings/${id}/reject`, { note });
  return { owner, admin, id, slug, mine, seen, patch, queue, sendBack };
}
const inKv = async (url: string) => (await E.MEDIA.get(url.slice(1), 'arrayBuffer')) !== null;

describe('an edit to an approved home', () => {
  it('waits beside the live version until an admin approves it', async () => {
    const h = await liveHome();
    const saved = await h.patch({ title: 'A brand new headline', location: { city: 'Goa' } });
    expect(saved.json).toMatchObject({ status: 'published', edit: 'waiting', title: 'A brand new headline', location: { city: 'Goa', locality: 'Baner' } });
    expect(await h.seen()).toMatchObject({ title: FULL.title, location: { city: 'Pune' } });
    expect((await api(null, 'GET', '/api/public/listings?city=Goa')).json.results).toHaveLength(0);
    expect((await api(null, 'GET', '/api/public/listings?city=Pune')).json.results[0].title).toBe(FULL.title);
    for (const path of ['/browse', `/l/${h.slug}`]) expect((await api(null, 'GET', path)).text).not.toContain('A brand new headline');

    const [waiting] = await h.queue();
    expect(waiting).toMatchObject({ id: h.id, title: 'A brand new headline', edit: 'waiting', ownerEmail: 'friend@example.com', live: { title: FULL.title, location: { city: 'Pune' } } });
    expect((await approve(h.admin.cookie, h.id)).json).toMatchObject({ status: 'published', edit: null, title: 'A brand new headline' });
    expect(await h.seen()).toMatchObject({ title: 'A brand new headline', location: { city: 'Goa', locality: 'Baner' }, description: FULL.description });
    expect((await api(null, 'GET', '/api/public/listings?city=Goa')).json.results).toHaveLength(1);
    expect(await h.queue()).toEqual([]);
    expect((await h.mine()).flatNumber).toBe('B-502');
  });

  it('rent, deposit, negotiable and the date change at once, also next to words that wait', async () => {
    const h = await liveHome();
    expect((await h.patch({ rental: { expectedRent: 28000 } })).json).toMatchObject({ status: 'published', edit: null });
    expect((await h.seen()).rental.expectedRent).toBe(28000);
    const both = await h.patch({ summary: 'New words', rental: { expectedRent: 27000, securityDeposit: 50000, negotiable: true, availableFrom: '2027-03-01', petsAllowed: true } });
    expect(both.json).toMatchObject({ edit: 'waiting', summary: 'New words', rental: { petsAllowed: true, expectedRent: 27000 } });
    const seen = await h.seen();
    expect(seen).toMatchObject({ summary: FULL.summary, rental: { expectedRent: 27000, securityDeposit: 50000, negotiable: true, availableFrom: '2027-03-01' } });
    expect(seen.rental.petsAllowed).toBeUndefined();
    // A later rent change reaches the waiting version too, so approving does not bring the old rent back.
    await h.patch({ rental: { expectedRent: 26000 } });
    await approve(h.admin.cookie, h.id);
    expect(await h.seen()).toMatchObject({ summary: 'New words', rental: { expectedRent: 26000, petsAllowed: true } });
    expect((await api(null, 'GET', '/api/public/listings')).json.results[0].rent).toBe(26000);
  });

  it('hides a phone number at once, and shows one only after approval', async () => {
    const h = await liveHome({ contact: { name: 'Asha', phone: '+919800000001', publishPhone: true } });
    expect((await h.seen()).contact.phone).toBe('+919800000001');
    expect((await h.patch({ contact: { publishPhone: false } })).json).toMatchObject({ edit: null, contact: { publishPhone: false } });
    expect((await h.seen()).contact.phone).toBeNull();
    expect((await h.patch({ contact: { publishPhone: true } })).json.edit).toBe('waiting');
    expect((await h.seen()).contact.phone).toBeNull();
  });

  it('is gone again when the owner puts everything back, or discards it', async () => {
    const h = await liveHome();
    await h.patch({ title: 'Changed my mind' });
    expect((await h.patch({ title: FULL.title })).json.edit).toBeNull();
    expect(await h.queue()).toEqual([]);

    await h.patch({ title: 'Changed again' });
    const added = (await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/photos?room=kitchen`, JPEG)).json;
    await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/photos/${(await h.mine()).photos[0].id}`);
    const stranger = await user('other@example.com');
    expect((await api(stranger.cookie, 'DELETE', `/api/listings/${h.id}/edit`)).status).toBe(404);
    expect((await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/edit`)).json).toMatchObject({ edit: null, title: FULL.title, status: 'published' });
    expect((await h.mine()).photos).toHaveLength(3);
    expect(await inKv(added.url)).toBe(false);
    expect((await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/edit`)).status).toBe(409);
  });

  it('sent back: the live version stays, the owner reads why, fixes it and sends it again', async () => {
    const h = await liveHome();
    await h.patch({ description: 'Come to flat B-502' });
    expect((await h.sendBack('Take the flat number out')).status).toBe(200);
    expect(await h.mine()).toMatchObject({ status: 'published', edit: 'sent_back', reviewNote: 'Take the flat number out', description: 'Come to flat B-502' });
    expect((await h.seen()).description).toBe(FULL.description);
    expect(await h.queue()).toEqual([]);
    expect((await api(h.admin.cookie, 'POST', `/api/admin/listings/${h.id}/approve`, { revision: (await h.mine()).updatedAt })).status).toBe(409);

    expect((await h.patch({ description: 'Come and see it' })).json.edit).toBe('sent_back'); // still being fixed
    expect(await h.queue()).toEqual([]);
    expect((await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/submit`)).json).toMatchObject({ status: 'published', edit: 'waiting', reviewNote: null });
    expect((await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/submit`)).status).toBe(409);
    await approve(h.admin.cookie, h.id);
    expect((await h.seen()).description).toBe('Come and see it');
  });

  it('a paused or let home stays so when its edit is approved', async () => {
    const h = await liveHome();
    for (const to of ['paused', 'rented']) {
      await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/availability`, { to });
      expect((await h.patch({ title: `Edited while ${to}` })).json).toMatchObject({ status: to, edit: 'waiting' });
      expect((await approve(h.admin.cookie, h.id)).json).toMatchObject({ status: to, edit: null, title: `Edited while ${to}` });
      expect((await api(null, 'GET', `/l/${h.slug}`)).status).toBe(404);
    }
    // Opened again while an edit waits: tenants get the approved version.
    await h.patch({ title: 'Not read yet' });
    await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/availability`, { to: 'available' });
    expect((await h.seen()).title).toBe('Edited while rented');
  });

  it('a home that was never approved has no live version: its edits apply directly', async () => {
    const f = await user('friend@example.com');
    const id = await completeListing(f.cookie);
    expect((await api(f.cookie, 'PATCH', `/api/listings/${id}`, { title: 'Still only a draft' })).json).toMatchObject({ status: 'draft', edit: null });
    await E.DB.prepare("UPDATE listings SET status = 'rented' WHERE id = ?").bind(id).run(); // imported as rented, never read
    expect((await api(f.cookie, 'PATCH', `/api/listings/${id}`, { title: 'Imported and corrected' })).json).toMatchObject({ status: 'rented', edit: null, title: 'Imported and corrected' });
  });

  it('two changes at the same moment are both kept', async () => {
    const h = await liveHome();
    const [a, b] = await Promise.all([h.patch({ title: 'First of two' }), h.patch({ summary: 'Second of two' })]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await h.mine()).toMatchObject({ title: 'First of two', summary: 'Second of two', edit: 'waiting' });
  });

  it('is approved only as the admin saw it, and only when it is complete', async () => {
    const h = await liveHome();
    await h.patch({ title: 'What the admin saw' });
    const [saw] = await h.queue();
    await new Promise((r) => setTimeout(r, 5));
    await h.patch({ title: 'What came after' });
    expect((await api(h.admin.cookie, 'POST', `/api/admin/listings/${h.id}/approve`, { revision: saw.updatedAt })).json.error).toBe('changed');
    expect((await h.seen()).title).toBe(FULL.title);
    await h.patch({ summary: null });
    const refused = await approve(h.admin.cookie, h.id);
    expect([refused.status, refused.json.error, refused.json.detail.missing]).toEqual([409, 'incomplete', ['summary']]);
  });
});

describe('photos of an approved home', () => {
  it('a new photo is private until approved', async () => {
    const h = await liveHome();
    const p = (await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/photos?room=kitchen`, JPEG)).json;
    expect(p.edit).toBe('waiting');
    expect((await h.mine()).photos.map((x: any) => x.id)).toContain(p.id);
    expect((await h.seen()).photos).toHaveLength(3);
    expect((await api(null, 'GET', p.url)).status).toBe(404);
    const preview = await api(h.owner.cookie, 'GET', p.url);
    expect([preview.status, preview.headers.get('cache-control')]).toEqual([200, 'private, no-store']);
    await approve(h.admin.cookie, h.id);
    expect((await h.seen()).photos).toHaveLength(4);
    expect((await api(null, 'GET', p.url)).status).toBe(200);
  });

  it('a removed photo stays live, cover included, until approved, and is then deleted', async () => {
    const h = await liveHome();
    await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/photos`, JPEG); // so that three are left
    await approve(h.admin.cookie, h.id);
    const first = (await h.mine()).photos[0];
    const cover = async () => (await api(null, 'GET', '/api/public/listings')).json.results[0].cover;
    expect((await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/photos/${first.id}`)).status).toBe(200);
    expect((await h.mine()).photos.map((x: any) => x.id)).not.toContain(first.id);
    expect((await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/photos/${first.id}`)).status).toBe(404);
    expect((await api(null, 'GET', first.url)).status).toBe(200);
    expect(await cover()).toBe(first.url);
    await approve(h.admin.cookie, h.id);
    expect((await api(null, 'GET', first.url)).status).toBe(404);
    expect(await inKv(first.url)).toBe(false);
    expect(await cover()).not.toBe(first.url);
  });

  it('new words on a photo wait too, and going back to the old ones ends the wait', async () => {
    const h = await liveHome();
    const [p] = (await h.mine()).photos;
    const tag = (meta: object) => api(h.owner.cookie, 'PATCH', `/api/listings/${h.id}/photos/${p.id}`, meta);
    await tag({ room: 'kitchen', alt: 'New public text' });
    expect((await h.mine()).photos[0]).toMatchObject({ room: 'kitchen', alt: 'New public text' });
    expect((await h.seen()).photos[0]).toMatchObject({ room: 'living', alt: null });
    await tag({ room: 'living' });
    expect((await h.mine()).edit).toBe('waiting'); // the alt text still waits
    await approve(h.admin.cookie, h.id);
    expect((await h.seen()).photos[0]).toMatchObject({ room: 'living', alt: 'New public text' });
    await tag({ room: 'kitchen' });
    await tag({ room: 'living' });
    expect((await h.mine()).edit).toBeNull();
  });

  it('adding a photo and removing it again leaves nothing to read', async () => {
    const h = await liveHome();
    const p = (await api(h.owner.cookie, 'POST', `/api/listings/${h.id}/photos`, JPEG)).json;
    await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/photos/${p.id}`);
    expect((await h.mine()).edit).toBeNull();
    expect(await inKv(p.url)).toBe(false);
  });
});

describe('preview', () => {
  it('shows the owner the changed version and says that tenants see the earlier one', async () => {
    const h = await liveHome();
    await h.patch({ title: 'My changed headline' });
    const page = await api(h.owner.cookie, 'GET', `/l/${h.slug}/preview`);
    expect(page.text).toContain('My changed headline');
    expect(page.text).toContain('Tenants see the earlier one until we have read it.');
    await api(h.owner.cookie, 'DELETE', `/api/listings/${h.id}/edit`);
    expect((await api(h.owner.cookie, 'GET', `/l/${h.slug}/preview`)).text).toContain('Tenants see this same page.');
  });
});

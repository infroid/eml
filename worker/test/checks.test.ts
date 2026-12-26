import { describe, expect, it } from 'vitest';
import { type Checked, checkText } from '../src/services/checks';
import { api, completeListing, user } from './helpers';

const home = (o: Partial<Checked>): Checked => ({ title: '2 BHK in Baner', summary: null, description: null, highlights: [], photos: [], contact: {}, flatNumber: null, ...o });
const bad = (o: Partial<Checked>) => checkText(home(o)).filter((c) => !c.ok).map((c) => c.text);

describe('what is checked before an admin reads a home', () => {
  it('finds a phone number anywhere tenants can read', () => {
    for (const description of ['Call 9800000001', 'Call +91 98000-00001', 'WhatsApp 98000 00001 now', '(0)9800000001']) expect(bad({ description }), description).toEqual(['A phone number is in the text']);
    expect(bad({ photos: [{ alt: 'Ring 9800000001' }] })).toHaveLength(1);
    expect(bad({ highlights: ['9800000001'] })).toHaveLength(1);
    // The number the owner chose to show is no secret, another one still is.
    expect(bad({ description: 'Call 98000 00001', contact: { phone: '+919800000001', publishPhone: true } })).toEqual([]);
    expect(bad({ description: 'Call 98000 00002', contact: { phone: '+919800000001', publishPhone: true } })).toHaveLength(1);
  });
  it('finds the flat number, or words that give one', () => {
    for (const description of ['Come to B-502', 'come to b 502.', 'It is flat no. 12', 'Unit number: 7']) expect(bad({ description, flatNumber: 'B-502' }), description).toEqual(['A flat number is in the text']);
  });
  it('is not fooled by other figures', () => {
    const description = 'RERA P52100012345, 1204 sq ft, ₹1204 a month, 11 floors, possession 2026-12-25, 2 BHK, flat no longer than a year old';
    expect(bad({ description, flatNumber: '1204' })).toEqual([]);
    expect(bad({ description: 'A bright 2 BHK flat', flatNumber: '2' })).toEqual([]);
  });
  it('comes with every home in the queue', async () => {
    const [f, admin] = [await user('friend@example.com'), await user('admin@example.com')];
    const id = await completeListing(f.cookie, { description: 'Flat B-502, call 9800000001' });
    await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
    expect((await api(admin.cookie, 'GET', '/api/admin/queue')).json[0].checks).toEqual([{ ok: false, text: 'A phone number is in the text' }, { ok: false, text: 'A flat number is in the text' }]);
  });
});

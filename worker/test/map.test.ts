import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openMap, shownPlace } from '../src/services/map';
import { updateListing } from '../src/services/listings';
import { E, FULL, api, approve, completeListing, user } from './helpers';

const KEY = 'test-maps-key-0123456789-abcdefghij';
const GATE = { lat: 18.57426, lng: 73.72232, about: false };
const HOUSE = { lat: 18.56012, lng: 73.77345, about: true };
const live = async (over: Record<string, unknown> = {}) => {
  const owner = await user('owner@example.com'), admin = await user('admin@example.com');
  const id = await completeListing(owner.cookie, over);
  expect((await api(owner.cookie, 'POST', `/api/listings/${id}/submit`)).status).toBe(200);
  const done = await approve(admin.cookie, id);
  expect(done.status, done.text).toBe(200);
  return { id, slug: done.json.slug as string, owner, admin };
};
const at = (pin: object | null, more: Record<string, unknown> = {}) => ({ ...FULL, ...more, location: { ...FULL.location, ...(more.location as object), pin } });
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180));

beforeEach(() => { E.MAPS_KEY = KEY; });
afterEach(() => { delete E.MAPS_KEY; delete E.MAPS_DAILY_LIMIT; });

describe('without a key', () => {
  it('there is no trace of a map', async () => {
    const { slug } = await live(at(GATE));
    delete E.MAPS_KEY;
    for (const path of ['/browse?city=Pune', '/browse?city=Pune&view=map', `/l/${slug}`]) {
      const { status, text } = await api(null, 'GET', path);
      expect(status).toBe(200);
      expect(text).toContain(FULL.title);
      expect(text).not.toMatch(/eml-switch|data-map|eml-map\.js|maps\/embed/);
    }
    expect((await api(null, 'POST', '/api/map/open')).status).toBe(404);
    expect((await api(null, 'GET', '/api/me')).json).toEqual({ signedIn: false });
    expect((await api(null, 'GET', '/api/health')).json.config.map).toBe(false);
  });
});

describe('the place of a home', () => {
  it('a gate is shown where it is', async () => {
    const { slug } = await live(at(GATE));
    expect((await api(null, 'GET', `/api/public/listings/${slug}`)).json.location).toMatchObject({ pincode: '411045', pin: GATE });
    expect((await api(null, 'GET', `/l/${slug}`)).text).toContain('embed/v1/place?q=18.57426,73.72232');
  });

  it('a house on its own is only an area, everywhere the public can look', async () => {
    const { id, slug, owner } = await live(at(HOUSE, { location: { mapsUrl: 'https://maps.google.com/?q=18.56012,73.77345' } }));
    const pages = await Promise.all([`/api/public/listings/${slug}`, '/api/public/listings', `/l/${slug}`, '/browse?view=map', '/browse'].map((p) => api(null, 'GET', p)));
    for (const p of pages) expect(p.text).not.toMatch(/18\.5601|73\.7734/);
    const { pin } = pages[0].json.location;
    expect(pin.about).toBe(true);
    expect(metres(pin, HOUSE)).toBeLessThan(300);
    expect((await api(owner.cookie, 'GET', `/api/listings/${id}`)).json.location.pin).toEqual(HOUSE);
  });

  it('the area always holds the house, and does not follow small moves of the pin', () => {
    for (let i = 0; i < 500; i++) {
      const house = { lat: 8 + ((i * 7.31) % 29), lng: 68 + ((i * 3.77) % 29), about: true };
      expect(metres(shownPlace(house) as any, house)).toBeLessThan(241);
    }
    expect(shownPlace({ lat: 18.5601, lng: 73.7701, about: true })).toEqual(shownPlace({ lat: 18.5605, lng: 73.7705, about: true }));
  });

  it('a new pin on a live home waits for the admin; taking it off or hiding the spot does not', async () => {
    const { id, slug, owner, admin } = await live(at(GATE));
    const seen = async () => (await api(null, 'GET', `/api/public/listings/${slug}`)).json.location.pin;
    const save = (pin: object | null) => api(owner.cookie, 'PATCH', `/api/listings/${id}`, { location: { pin } });
    expect((await save({ ...GATE, lat: 18.6 })).json.edit).toBe('waiting');
    expect(await seen()).toEqual(GATE);
    expect((await approve(admin.cookie, id)).status).toBe(200);
    expect(await seen()).toEqual({ ...GATE, lat: 18.6 });
    await save({ ...GATE, lat: 18.6, about: true });
    expect(await seen()).toEqual({ ...shownPlace({ ...GATE, lat: 18.6, about: true }), about: true });
    expect((await save(null)).json.edit).toBe(null);
    expect(await seen()).toBe(null);
  });

  it('must be in India, and an assistant cannot set it', async () => {
    const owner = await user('owner@example.com');
    const id = await completeListing(owner.cookie);
    expect((await api(owner.cookie, 'PATCH', `/api/listings/${id}`, { location: { pin: { lat: 48.8, lng: 2.3, about: false } } })).status).toBe(400);
    await expect(updateListing(E, { ...owner.actor, via: 'mcp' }, id, { location: { pin: GATE } })).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('a home needs a pin code before it is sent', async () => {
    const owner = await user('owner@example.com');
    const id = await completeListing(owner.cookie, { location: { city: 'Pune', locality: 'Baner' } });
    expect((await api(owner.cookie, 'POST', `/api/listings/${id}/submit`)).json.detail.missing).toEqual(['location.pincode']);
  });
});

describe('/browse on the map', () => {
  it('shows homes with a place, says how many have none, and keeps the search in every link', async () => {
    await live(at(GATE, { title: 'On the map in Mapville', location: { city: 'Mapville' } }));
    await live(at(null, { title: 'Not on the map in Mapville', location: { city: 'Mapville' } }));
    const list = (await api(null, 'GET', '/browse?city=Mapville&bedrooms=2&sort=rent')).text;
    expect(list).toContain('href="/browse?city=Mapville&#38;bedrooms=2&#38;sort=rent&#38;view=map"');
    expect(list).toContain('Not on the map in Mapville');
    const map = (await api(null, 'GET', '/browse?city=Mapville&bedrooms=2&sort=rent&view=map')).text;
    expect(map).toContain('On the map in Mapville');
    expect(map).not.toContain('Not on the map in Mapville');
    expect(map).toContain('1 more home fits, but it is not on the map yet.');
    expect(map).toContain('href="/browse?city=Mapville&#38;bedrooms=2&#38;sort=rent">');
    expect(map).toContain('<input type="hidden" name="view" value="map">');
    expect(map).not.toContain(KEY); // only an opened map gets it, and is counted
  });

  it('is a list when no home that fits has a place', async () => {
    await live(at(null, { location: { city: 'Listville' } }));
    const { text } = await api(null, 'GET', '/browse?city=Listville&view=map');
    expect(text).toContain('These homes are not on the map yet');
    expect(text).not.toContain('eml-map.js');
  });

  it('searches an area, also as a list, and an empty area keeps its map', async () => {
    await live(at({ lat: 12.97, lng: 77.59, about: false }, { title: 'A home in the south' }));
    for (const more of ['', '&view=map']) {
      const { text } = await api(null, 'GET', `/browse?box=12.9,77.5,13.1,77.7${more}`);
      expect(text).toContain('Homes in this area');
      expect(text).toContain('A home in the south');
    }
    const empty = (await api(null, 'GET', '/browse?box=25.1,80.1,25.2,80.2&view=map')).text;
    expect(empty).toContain('Nothing is open here yet');
    expect(empty).toContain('data-map-canvas');
    for (const bad of ['1,2,3', '13,77,12,78', 'a,b,c,d']) expect((await api(null, 'GET', `/browse?box=${bad}`)).text).not.toContain('Homes in this area');
  });
});

describe('the daily limit', () => {
  it('hands out the key until the day is used up, and starts again the next Pacific day', async () => {
    E.MAPS_DAILY_LIMIT = '2';
    const noon = new Date('2027-03-01T20:00:00Z');
    expect(await openMap(E, noon)).toEqual({ key: KEY });
    expect(await openMap(E, noon)).toEqual({ key: KEY });
    await expect(openMap(E, noon)).rejects.toMatchObject({ status: 429 });
    await expect(openMap(E, new Date('2027-03-02T07:59:00Z'))).rejects.toMatchObject({ status: 429 }); // still 1 March in California
    expect(await openMap(E, new Date('2027-03-02T08:01:00Z'))).toEqual({ key: KEY });
    expect((await E.DB.prepare("SELECT n FROM map_loads WHERE day = '2027-03-01'").first<{ n: number }>())?.n).toBe(2);
    E.MAPS_DAILY_LIMIT = '0';
    await expect(openMap(E, new Date('2027-03-05T08:01:00Z'))).rejects.toMatchObject({ status: 429 });
  });

  it('is asked by the page itself, and never kept', async () => {
    const r = await api(null, 'POST', '/api/map/open');
    expect(r.json).toEqual({ key: KEY });
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect((await api(null, 'POST', '/api/map/open', undefined, { Origin: 'https://evil.example' })).status).toBe(403);
  });
});

import { describe, expect, it } from 'vitest';
import { changedWords, changesOf } from '../../web/src/changes';

const home = (over: Record<string, any> = {}) => ({
  id: 'a', status: 'published', edit: null, updatedAt: '1', title: '2 BHK in Baner', summary: 'Quiet', description: null, highlights: ['Lift'],
  location: { city: 'Pune', locality: 'Baner', society: null }, unit: { configuration: '2 BHK', carpetAreaSqft: 800 }, rental: { expectedRent: 30000, petsAllowed: false }, amenities: {},
  videos: [], portalLinks: [], contact: { phone: '+919800000000', publishPhone: false }, flatNumber: null, notes: null,
  photos: [{ id: 'p1', url: '/1', alt: 'Hall', room: 'living' }, { id: 'p2', url: '/2', alt: null, room: 'other' }], ...over,
});
const review = (live: any, now: Record<string, any>) => changesOf({ ...live, ...now, edit: 'waiting', live });

describe('what an admin reads about a change', () => {
  it('names each changed field with both versions, and nothing else', () => {
    const changes = review(home(), { updatedAt: '2', title: 'Sunny 2 BHK in Baner', unit: { configuration: '2 BHK', carpetAreaSqft: 1200 }, contact: { phone: '+919800000000', publishPhone: true } });
    expect(changes.map(({ label, was, now }) => [label, was, now])).toEqual([
      ['Headline', '2 BHK in Baner', 'Sunny 2 BHK in Baner'],
      ['Carpet area', '800 sq ft', '1,200 sq ft'],
      ['Phone number shown', 'No', 'Yes'],
    ]);
  });

  it('shows every field it has no words for, so nothing can go live unseen', () => {
    const changes = review(home(), { rental: { expectedRent: 30000, petsAllowed: false, somethingNew: 'yes' }, extra: 5 });
    expect(changes.map((c) => [c.label, c.was, c.now])).toEqual([['rental.somethingNew', 'Nothing', 'Yes'], ['extra', 'Nothing', '5']]);
  });

  it('counts photos and shows changed words on them', () => {
    const live = home();
    const changes = review(live, { photos: [{ ...live.photos[0], alt: 'Large hall' }, { id: 'p3', url: '/3', alt: null, room: null }] });
    expect(changes.map((c) => [c.label, c.was, c.now])).toEqual([
      ['Photos', '2 photos', '2 photos. Photo 2 is new. 1 is removed.'],
      ['Words on photo 1', 'Hall, Living room', 'Large hall, Living room'],
    ]);
  });

  it('names several new photos', () => {
    const live = home();
    expect(review(live, { photos: [...live.photos, { id: 'p3' }, { id: 'p4' }] })[0].now).toBe('4 photos. Photos 3 and 4 are new.');
    expect(review(live, { photos: [...live.photos, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }] })[0].now).toBe('5 photos. Photos 3, 4 and 5 are new.');
    expect(review(live, { photos: [] })[0].now).toBe('0 photos. 2 are removed.');
  });

  it('says in a few words what changed', () => {
    const live = home();
    expect(changedWords(review(live, { title: 'x', photos: [] }))).toBe('headline and photos');
    expect(changedWords(review(live, { title: 'x', summary: 'y', description: 'z', flatNumber: 'B1' }))).toBe('headline, one line about it and 2 more things');
  });
});

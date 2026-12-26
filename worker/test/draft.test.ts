import { describe, expect, it } from 'vitest';
import { Details, Terms, Wish } from '../src/schemas';
import { buildDraft, costs, endOf, filingSheet, gapsIn, gapsInTerms, inWords } from '../src/services/draft';
import { OWNER, TENANT, TERMS } from './people';

describe('numbers and days', () => {
  it('writes amounts the Indian way', () => {
    expect([35000, 70000, 105, 100000, 1250000, 12500019, 1].map(inWords)).toEqual(['thirty-five thousand', 'seventy thousand', 'one hundred five', 'one lakh', 'twelve lakh fifty thousand', 'one crore twenty-five lakh nineteen', 'one']);
  });
  it('ends the day before the same date', () => {
    expect(endOf('2026-12-25', 11)).toBe('2027-11-24'); // as in a registered agreement
    expect(endOf('2027-01-01', 12)).toBe('2027-12-31');
    expect(endOf('2027-01-31', 1)).toBe('2027-02-28'); // February has no 31st
    expect(endOf('2027-03-31', 1)).toBe('2027-04-30');
    expect(endOf('2027-02-01', 1)).toBe('2027-02-28');
  });
  it('charges what the state charged for a registered agreement', () => {
    expect(costs({ rent: 35000, deposit: 70000, months: 11, premises: { municipal: false } })).toEqual({ stampDuty: 980, registration: 500, handling: 300, total: 1780 });
    expect(costs({ rent: 35000, deposit: 70000, months: 11, premises: { municipal: true } })!.registration).toBe(1000);
    expect(costs({ rent: 35000 })).toBeNull();
  });
});

describe('what may be typed', () => {
  it('refuses an Aadhaar number anywhere, and lets phone numbers and amounts pass', () => {
    for (const s of ['234567890124', 'my id 2345 6789 0124', '2345-6789-0124.']) {
      expect(Wish.safeParse({ note: s }).success, s).toBe(false);
      expect(Details.safeParse({ work: s }).success, s).toBe(false);
      expect(Terms.safeParse({ extra: [s] }).success, s).toBe(false);
    }
    for (const s of ['234567890123', 'call 9800000001', '+91 98000 00001', 'reference 000123456789', 'between 25 and 30']) expect(Wish.safeParse({ note: s }).success, s).toBe(true);
  });
  it('reads a PAN in any case, and refuses a day that does not exist', () => {
    expect(Details.parse({ pan: ' abcpe1234f ' }).pan).toBe('ABCPE1234F');
    expect(Details.safeParse({ pan: 'ABC1234' }).success).toBe(false);
    expect(Terms.safeParse({ start: '2027-02-30' }).success).toBe(false);
  });
  it('names what is missing', () => {
    expect(gapsIn(TENANT, 'tenant')).toEqual([]);
    expect(gapsIn({ ...TENANT, pan: undefined }, 'tenant')).toEqual(['pan']);
    expect(gapsIn({ ...TENANT, pan: undefined, noPan: true }, 'tenant')).toEqual([]);
    expect(gapsIn({ ...TENANT, now: { city: 'Pune' } }, 'tenant')).toEqual(['now.line', 'now.district', 'now.state', 'now.pincode', 'now.policeStation']);
    expect(gapsIn(OWNER, 'owner')).toEqual([]);
    expect(gapsIn(OWNER, 'tenant')).toEqual(['home.policeStation', 'work', 'kin.name', 'kin.age', 'kin.relation']);
    expect(gapsInTerms(TERMS)).toEqual([]);
    expect(gapsInTerms({ ...TERMS, premises: { ...TERMS.premises, state: 'Goa' } })).toEqual(['premises.state']); // the draft follows Maharashtra's law
    expect(gapsInTerms({ ...TERMS, deposit: 0, depositBy: undefined })).toEqual([]);
  });
});

describe('the draft', () => {
  const deal = { terms: TERMS, owner: OWNER, tenants: [TENANT, { ...TENANT, name: 'Ravi Kale', pan: 'KLMPR9876Z' }] };
  it('says the terms, and hides PAN numbers from everybody but whoever files it', () => {
    const d = buildDraft(deal, false), all = JSON.stringify(d);
    expect(all).toContain('₹30,000 (rupees thirty thousand only) a month, on or before day 5');
    expect(all).toContain('11 months, from 1 February 2027 to 31 December 2027');
    expect(all).toContain('PAN KLMXXXXXXZ');
    for (const pan of [OWNER.pan, TENANT.pan, 'KLMPR9876Z']) expect(all).not.toContain(pan);
    expect(d.licensees).toHaveLength(2);
    expect(d.clauses.map((c) => c.title)).toEqual(['Period', 'Licence fee', 'Deposit', 'Maintenance', 'Electricity and other use', 'Use', 'Changes to the premises', 'No transfer', 'Visits by the Licensor', 'Lock-in', 'Ending it early', 'Handing back', 'What stays in the premises', 'Renewal', 'Registration', 'Also agreed']);
    expect(JSON.stringify(buildDraft(deal, true))).toContain('KLMPR9876Z');
  });
  it('leaves out what was not agreed', () => {
    const d = buildDraft({ ...deal, terms: { ...TERMS, lockIn: 0, deposit: 0, notice: 0, items: [], extra: [], renewalPercent: undefined } }, false);
    expect(d.clauses.map((c) => c.title)).not.toContain('Lock-in');
    expect(JSON.stringify(d)).toContain('No deposit is taken');
    expect(JSON.stringify(d)).not.toMatch(/undefined|null|NaN/);
  });
  it('gives the filer every field, in full', () => {
    const s = filingSheet(deal);
    expect(s.map((x) => x.title)).toEqual(['Property', 'Terms', 'Owner (licensor)', 'Tenant 1 (licensee)', 'Tenant 2 (licensee)']);
    expect(Object.fromEntries(s[4].rows)).toMatchObject({ PAN: 'KLMPR9876Z', 'Previous address': 'Same as permanent', 'Family member': 'Leela Kale, 58, Mother', 'Permanent address: police station': 'Shivajinagar' });
    expect(JSON.stringify(s)).not.toMatch(/undefined|null/);
  });
});

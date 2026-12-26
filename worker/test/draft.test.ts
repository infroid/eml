import { describe, expect, it } from 'vitest';
import { Details, Terms, Wish } from '../src/schemas';
import type { Terms as T } from '../src/schemas';
import { buildDraft, cautionsIn, costs, differencesFrom, endOf, filingSheet, filingSteps, gapsIn, gapsInTerms, inWords, problemsIn, yearsOf } from '../src/services/draft';
import { LAWS, stateOfPin } from '../src/services/law';
import { OWNER, TENANT, TERMS } from './people';

/** The same home in another state. */
const inState = (state: string, more: T = {}): T => ({ ...TERMS, ...more, premises: { ...TERMS.premises, state } });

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
    const real = { rent: 35000, deposit: 70000, months: 11, premises: { state: 'Maharashtra', municipal: false } };
    expect(costs(real)).toEqual({ rows: [['Stamp duty', 980], ['Registration', 500], ['Handling on the state’s site', 300]], total: 1780 });
    expect(costs({ ...real, premises: { ...real.premises, municipal: true } })!.total).toBe(2280);
    expect(costs({ rent: 35000 })).toBeNull();
    // Two years with a rise: 12 x 10,000 and 12 x 11,000 come to 252,000, and 0.25% of that is 630.
    expect(costs({ ...real, start: '2027-01-01', rent: 10000, deposit: 0, months: 24, yearlyRise: 10 })!.rows[0]).toEqual(['Stamp duty', 630]);
    // Goa has one amount. Elsewhere we do not guess.
    expect(costs(inState('Goa'))).toEqual({ rows: [['Stamp duty', 500]], total: 500 });
    expect(costs(inState('Karnataka'))).toBeNull();
  });
  it('raises the rent after every 12 months, from the day after', () => {
    expect(yearsOf({ start: '2027-02-01', months: 30, rent: 30000, yearlyRise: 5 })).toEqual([{ from: '2027-02-01', months: 12, rent: 30000 }, { from: '2028-02-01', months: 12, rent: 31500 }, { from: '2029-02-01', months: 6, rent: 33075 }]);
    expect(yearsOf({ start: '2027-02-01', months: 12, rent: 30000, yearlyRise: 5 })).toHaveLength(1);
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
    expect(gapsInTerms({ ...TERMS, premises: { ...TERMS.premises, state: 'Kerala' } })).toEqual(['premises.state']); // a law we have not read
    expect(gapsInTerms({ ...TERMS, deposit: 0, depositBy: undefined, refundDays: undefined })).toEqual([]);
    // Survey number, village and the rest are for Maharashtra's form only.
    const { surveyNumber: _, village: __, municipal: ___, policeStation: ____, taluka: _____, ...plain } = TERMS.premises!;
    expect(gapsInTerms({ ...TERMS, premises: plain })).toEqual(['premises.surveyNumber', 'premises.village', 'premises.taluka', 'premises.policeStation', 'premises.municipal']);
    expect(gapsInTerms({ ...TERMS, premises: { ...plain, state: 'Goa' } })).toEqual([]);
    // Somebody on the owner's side is complete too, and who signs for the owner names the power of attorney.
    const { email: _e, ...joint } = { ...OWNER, email: undefined, as: 'owner' as const };
    expect(gapsInTerms({ ...TERMS, side: [joint] })).toEqual([]);
    expect(gapsInTerms({ ...TERMS, side: [{ ...joint, as: 'attorney' }] })).toEqual(['side']);
    expect(gapsInTerms({ ...TERMS, depositBy: undefined, depositPaid: [{ amount: 90000, on: '2027-01-05', by: 'upi' }] })).toEqual([]);
  });
});

describe('the draft', () => {
  const deal = { terms: TERMS, owner: OWNER, tenants: [TENANT, { ...TENANT, name: 'Ravi Kale', pan: 'KLMPR9876Z' }] };
  const said = (terms: T, tenants = deal.tenants) => Object.fromEntries(buildDraft({ ...deal, terms, tenants }, false).clauses.map((c) => [c.title, [c.text, ...(c.list ?? [])].join(' ')]));

  it('says the terms, and hides PAN numbers from everybody but whoever files it', () => {
    const d = buildDraft(deal, false), all = JSON.stringify(d);
    expect(all).toContain('₹30,000 (rupees thirty thousand only) a month, on or before day 5');
    expect(all).toContain('11 months, from 1 February 2027 to 31 December 2027');
    expect(all).toContain('PAN KLMXXXXXXZ');
    for (const pan of [OWNER.pan, TENANT.pan, 'KLMPR9876Z']) expect(all).not.toContain(pan);
    expect(d.tenants).toHaveLength(2);
    expect(d.clauses.map((c) => c.title)).toEqual(['Period', 'Handing over', 'Licence fee', 'Deposit', 'Deposit back', 'Maintenance', 'Electricity and other use', 'Use', 'Society', 'Care and repairs', 'Changes to the premises', 'No transfer', 'Visits by the owner', 'Undisturbed', 'What the owner confirms', 'Police and identity papers', 'One for all', 'Lock-in', 'Ending it early', 'If it is broken', 'If nobody can live there', 'Handing back', 'Renewal', 'What stays in the premises', 'Notices', 'Disputes', 'The whole agreement', 'Registration', 'Also agreed']);
    expect(JSON.stringify(buildDraft(deal, true))).toContain('KLMPR9876Z');
  });
  it('leaves out what was not agreed', () => {
    const c = said({ ...TERMS, lockIn: 0, deposit: 0, notice: 0, items: [], extra: [], renewalPercent: undefined }, [TENANT]);
    for (const t of ['Lock-in', 'Deposit back', 'Income tax', 'Late payment', 'One for all', 'Also agreed']) expect(Object.keys(c)).not.toContain(t);
    expect(c.Deposit).toBe('No deposit is taken.');
    expect(c['Ending it early']).toBe('Either side may end this agreement with 15 days of written notice.');
  });
  it('writes the deposit down as it was paid, part by part', () => {
    const paid = [{ amount: 20000, on: '2027-01-03', by: 'upi' as const, ref: 'UPI 77' }, { amount: 30000, on: '2027-01-10', by: 'bank' as const }];
    const c = said({ ...TERMS, depositPaid: paid });
    expect(c.Deposit).toContain('The remaining ₹40,000 (rupees forty thousand only) is paid by bank transfer or UPI before the keys are handed over. Paid already: ₹20,000 by UPI on 3 January 2027, reference UPI 77 ₹30,000 by bank transfer on 10 January 2027');
    expect(said({ ...TERMS, deposit: 50000, depositBy: 'cash', depositPaid: paid }).Deposit).not.toMatch(/cash|remaining/); // all of it is paid, and none in cash
    expect(c['Deposit back']).toContain('within 7 days after the premises are handed back, by bank transfer or UPI, to whoever paid it');
  });
  it('names tax only where tax law asks for it', () => {
    expect(said({ ...TERMS, rent: 50000 })['Income tax']).toBeUndefined();
    expect(said({ ...TERMS, rent: 50001 })['Income tax']).toContain('Section 393(1)');
    expect(said({ ...TERMS, rent: 49000, months: 24, yearlyRise: 5 })['Income tax']).toContain('₹50,000'); // above it from the second year on
    expect(said({ ...TERMS, ownerAbroad: true })['Income tax']).toContain('section 393(2)');
  });
  it('lets nobody be put out without an order, in any state', () => {
    for (const { state } of LAWS) {
      const c = said(inState(state, { deposit: 60000 }));
      expect(c['Handing back'], state).toContain('does not lock them out, does not remove their belongings and does not cut off any service');
      expect(c.Undisturbed, state).toContain('does not cut off or hold back water');
      expect(JSON.stringify(c), state).not.toMatch(/undefined|null|NaN|false|\[object|\s{2}|\s[.,]|\.\./);
    }
  });
  it('follows the law of the state', () => {
    const mh = said(TERMS), goa = said(inState('Goa')), ka = said(inState('Karnataka')), tn = said(inState('Tamil Nadu')), up = said(inState('Uttar Pradesh', { deposit: 60000, months: 12 }));
    expect(mh.Period).toContain('section 24 of the Maharashtra Rent Control Act, 1999 (“the Act”)');
    expect(mh['Handing back']).toContain('may apply to the Competent Authority under section 24 of the Act');
    expect(goa.Period).not.toContain('Maharashtra');
    expect(goa['Police and identity papers']).toContain('Goa (Verification of Tenants) Act, 2024');
    expect(ka.Rent).toContain('The Tenants pay');
    expect(ka.Period).toContain('Transfer of Property Act, 1882');
    // Tamil Nadu: the owner cannot end it early at will. Deposit back on the day, visits between 7 and 8, half a month of repairs.
    expect(tn['Ending it early']).toContain('The Landlord may end it before the last day only for a reason in section 21(2) of the Act');
    expect(tn['Lock-in']).not.toContain('neither side');
    expect(tn['Deposit back']).toContain('on the day the premises are handed back');
    expect(tn['Visits by the owner']).toContain('between 7 in the morning and 8 in the evening');
    expect(tn['Care and repairs']).toContain('half of one month’s rent');
    expect(up['Handing back']).toContain('four times the monthly rent after that');
    expect(up.Registration).toContain('the Rent Authority hears of it');
    expect(said(inState('Uttar Pradesh', { deposit: 60000 })).Registration).not.toContain('Rent Authority'); // 11 months for a home need not be reported
    expect(said(inState('Delhi')).Registration).not.toContain('Sub-Registrar');
    expect(said(inState('Delhi', { months: 13 })).Registration).toContain('Sub-Registrar');
    expect(said(inState('Telangana')).Registration).toContain('Sub-Registrar'); // every lease
  });
  it('has everybody on the owner’s side, and a line to sign for each who signs on paper', () => {
    const side: T['side'] = [{ ...OWNER, name: 'Dev Rao', pan: 'ZZZPR1111Z', as: 'owner' }];
    const d = buildDraft({ ...deal, terms: inState('Goa', { side, witnesses: [{ name: 'Lata More', address: '4 Church Road, Panaji' }] }) }, false);
    expect(d.owners).toHaveLength(2);
    expect(JSON.stringify(d)).not.toContain('ZZZPR1111Z');
    expect(d.signers.map(([n]) => n)).toEqual(['Asha Rao', 'Dev Rao', 'Meera Kale', 'Ravi Kale', 'Lata More', '']);
    const signed = buildDraft({ ...deal, terms: inState('Goa', { side: [{ ...side[0], as: 'attorney', deed: 'No. 12 of 2026, Panaji' }] }) }, false);
    expect(signed.owners[1]).toContain('who signs for the Licensor under a power of attorney (No. 12 of 2026, Panaji)');
    expect(signed.signers.map(([n]) => n).slice(0, 2)).toEqual(['Dev Rao', 'Meera Kale']);
    expect(buildDraft(deal, false).signers).toEqual([]); // Maharashtra signs on the state's site
  });
  it('gives the filer every field, in full, and the steps of that state', () => {
    const s = filingSheet(deal, true);
    expect(s.map((x) => x.title)).toEqual(['Property', 'Terms', 'Owner (licensor)', 'Tenant 1 (licensee)', 'Tenant 2 (licensee)', 'Witnesses']);
    expect(Object.fromEntries(s[4].rows)).toMatchObject({ PAN: 'KLMPR9876Z', 'Previous address': 'Same as permanent', 'Family member': 'Leela Kale, 58, Mother', 'Permanent address: police station': 'Shivajinagar' });
    for (const { state } of LAWS) expect(JSON.stringify([filingSheet({ ...deal, terms: inState(state) }, true), filingSteps(inState(state), true)]), state).not.toMatch(/undefined|null|NaN|false/);
    expect(filingSteps(TERMS, true)).toMatchObject({ number: 'Registration number', link: [expect.stringContaining('igrmaharashtra.gov.in'), expect.any(String)] });
    expect(filingSteps(inState('Goa'), true).steps.join(' ')).toMatch(/₹500.*two witnesses.*Form I within 5 days/);
    expect(filingSteps(inState('Tamil Nadu'), true).steps.join(' ')).toContain('tenancy.tn.gov.in');
  });
  it('leaves out what only the police want for a broker who only registers, except where the state’s site asks for it', () => {
    const tenant = (state: string) => filingSheet({ ...deal, terms: inState(state) }, false).find((x) => x.title.startsWith('Tenant 1'))!.rows.map(([k]) => k);
    expect(tenant('Maharashtra')).toEqual(expect.arrayContaining(['Work', 'Previous address', 'Family member', 'Permanent address: police station']));
    expect(tenant('Goa')).toContain('PAN');
    expect(tenant('Goa').join()).not.toMatch(/Work|Previous|Family|police/);
    expect(filingSteps(inState('Goa'), false).steps.join(' ')).not.toContain('Form I');
  });
});

describe('what has to change, and what is worth a look', () => {
  it('stops what the law does not allow', () => {
    expect(problemsIn(TERMS)).toEqual([]);
    expect(problemsIn(inState('Uttar Pradesh'))).toEqual(['In Uttar Pradesh the deposit for a home is at most 2 months of rent. That is ₹60,000 here.']);
    expect(problemsIn(inState('Goa', { rent: 2500 }))[0]).toContain('Up to ₹2,500 a month');
    expect(problemsIn({ ...TERMS, lockIn: 12 })).toEqual(['The lock-in is longer than the agreement.']);
    expect(problemsIn({ ...TERMS, depositPaid: [{ amount: 90001, on: '2027-01-03', by: 'upi' }] })[0]).toContain('more than the deposit');
  });
  it('points at cash, at a high deposit, and at clauses that take the law into one’s own hands', () => {
    expect(cautionsIn(TERMS)).toEqual([]);
    expect(cautionsIn({ ...TERMS, depositBy: 'cash' })[0]).toContain('₹20,000 or more in cash');
    expect(cautionsIn({ ...TERMS, depositBy: 'cash', depositPaid: [{ amount: 80000, on: '2027-01-03', by: 'upi' }] })).toEqual([]);
    expect(cautionsIn(inState('Tamil Nadu', { deposit: 100000 }))[0]).toContain('above 3 months');
    for (const x of ['The owner may remove the tenants without going to court.', 'The deposit is forfeited.', 'The owner may lock them out.', 'The owner can cut off the electricity.']) expect(cautionsIn({ ...TERMS, extra: [x] }), x).toHaveLength(1);
    for (const x of ['One cat may live in the premises.', 'The owner gives 15 days of notice before painting.', 'The society cuts the lawn.']) expect(cautionsIn({ ...TERMS, extra: [x] }), x).toEqual([]);
  });
  it('shows where the draft and the listing differ, and nothing else', () => {
    const home = { rent: 30000, deposit: 90000, maintenance: 'owner', building: 'Test  society', address: 'Test Society, Baner.', areaSqft: 800.4, floor: null, pincode: '411045', pets: null };
    expect(differencesFrom(home, TERMS)).toEqual([]);
    expect(differencesFrom({ ...home, rent: 28000, pincode: '411057', address: 'Maan Road', pets: true }, { ...TERMS, pets: false })).toEqual([['Rent', '₹28,000', '₹30,000'], ['Address', 'Maan Road', 'Test Society, Baner'], ['Pin code', '411057', '411045'], ['Pets', 'Welcome', 'Not allowed']]);
  });
  it('knows the state from the pin code, and says nothing where two states share it', () => {
    expect(['411057', '403001', '560001', '110001', '500032', '600001', '201301', '226001'].map(stateOfPin)).toEqual(['Maharashtra', 'Goa', 'Karnataka', 'Delhi', 'Telangana', 'Tamil Nadu', 'Uttar Pradesh', 'Uttar Pradesh']);
    expect(['248001', '605001', '700001', '520001', '', null, 'abc'].map(stateOfPin)).toEqual(Array(7).fill(undefined));
  });
});

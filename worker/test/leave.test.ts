// The rules of leaving: days, sums and the words of a notice. No database here.
import { describe, expect, it } from 'vitest';
import { accountOf, earliest, noticeMail, refundOf, remarksOn, rulesOf, standing } from '../src/services/leave';
import { TERMS } from './people';

// TERMS: 1 February 2027 for 11 months, a lock-in of 6 months, 1 month of notice, the deposit back within 7 days.
const RULES = rulesOf(TERMS);
const inState = (state: string) => rulesOf({ ...TERMS, premises: { ...TERMS.premises, state } });
const line = (what: string, amount: number, side: string, state = 'agreed') => ({ what, amount, side, state }) as any;

describe('the last day', () => {
  it('follows the notice, the lock-in and the end of the agreement', () => {
    expect(RULES).toMatchObject({ ends: '2027-12-31', lockInEnds: '2027-07-31', notice: 1, refundDays: 7 });
    expect(earliest(RULES, 'tenant', '2027-03-10')).toBe('2027-07-31'); // still locked in
    expect(earliest(RULES, 'tenant', '2027-08-15')).toBe('2027-09-15'); // a month later
    expect(earliest(RULES, 'tenant', '2027-08-31')).toBe('2027-10-01'); // September has no 31st
    expect(earliest(RULES, 'owner', '2027-12-20')).toBe('2027-12-31'); // it ends by itself before the month is over
    expect(earliest({ ...RULES, notice: 0, lockInEnds: null }, 'tenant', '2027-08-15')).toBe('2027-08-30');
    expect(earliest({ ends: '2027-12-31' }, 'tenant', '2027-08-15')).toBeNull(); // added by hand: we do not know
  });

  it('is remarked on by what the agreement says, and never judged', () => {
    const say = (day: string, side: 'owner' | 'tenant' = 'tenant', r = RULES) => remarksOn(r, side, day, '2027-05-10').join(' ');
    expect(say('2027-12-31')).toBe('That is the last day of the agreement, so it ends by itself.');
    expect(say('2028-01-15')).toContain('ends on 31 December 2027');
    expect(say('2027-05-20')).toMatch(/lock-in runs until 31 July 2027.*1 month of notice.*10 June 2027.*needs a yes from both sides/);
    expect(say('2027-08-10')).toBe('This keeps to the 1 month of notice in the agreement.');
    expect(say('2027-08-10', 'tenant', { ends: '2027-12-31' })).toContain('added by hand');
    // An owner in Tamil Nadu cannot simply give notice (Act 42 of 2017); a tenant can.
    expect(say('2027-08-10', 'owner', inState('Tamil Nadu'))).toMatch(/In Tamil Nadu the owner may end it before 31 December 2027 only for/);
    expect(say('2027-08-10', 'tenant', inState('Tamil Nadu'))).not.toContain('In Tamil Nadu');
    expect(earliest(inState('Tamil Nadu'), 'owner', '2027-08-15')).toBe('2027-12-31');
  });

  it('is the one both agreed on until a newer one gets a yes', () => {
    const at = (...n: [string, string][]) => standing(n.map(([last_day, state]) => ({ last_day, state })), '2027-12-31', '2027-08-01');
    expect(at()).toMatchObject({ day: '2027-12-31', agreed: true, pending: null, leaving: false });
    expect(at(['2027-09-30', 'open'])).toMatchObject({ day: '2027-09-30', agreed: false, pending: { last_day: '2027-09-30' }, leaving: true });
    expect(at(['2027-09-30', 'back'])).toMatchObject({ day: '2027-12-31', leaving: false });
    expect(at(['2027-09-30', 'yes'], ['2027-09-15', 'no'])).toMatchObject({ day: '2027-09-30', agreed: true, pending: { last_day: '2027-09-15' } });
    expect(at(['2027-09-30', 'yes'], ['2027-10-15', 'yes'])).toMatchObject({ day: '2027-10-15', agreed: true, pending: null });
    expect(standing([], '2027-12-31', '2027-12-31').leaving).toBe(true); // the last day is here, whether or not anybody said a word
  });
});

describe('the deposit', () => {
  it('gives back at once what nobody argues about', () => {
    const paid = line('deposit', 90000, 'tenant');
    expect(accountOf([paid, line('rent', 30000, 'tenant')], 90000)).toMatchObject({ held: 90000, left: 90000, due: 90000, settled: false });
    // 5,000 is agreed, 8,000 is not: 77,000 goes back now, and 8,000 stays open between them.
    const argued = [paid, line('deduction', 5000, 'owner'), line('deduction', 8000, 'owner', 'refused')];
    expect(accountOf(argued, 90000)).toMatchObject({ kept: 5000, open: { kept: 8000 }, left: 85000, due: 77000, settled: false });
    expect(accountOf([...argued, line('refund', 77000, 'owner')], 90000)).toMatchObject({ back: 77000, left: 8000, due: 0, settled: false });
    // The owner lets go of it and returns the rest.
    expect(accountOf([paid, line('deduction', 5000, 'owner'), line('deduction', 8000, 'owner', 'struck'), line('refund', 77000, 'owner'), line('refund', 8000, 'owner')], 90000)).toMatchObject({ left: 0, due: 0, settled: true });
  });

  it('takes each side at its word against itself, and settles only on a yes from both', () => {
    // A tenant who writes down that the money came back has said so. An owner who writes it down waits for them.
    expect(accountOf([line('deposit', 90000, 'owner', 'open'), line('refund', 90000, 'tenant', 'open')], 90000)).toMatchObject({ held: 90000, back: 90000, due: 0, settled: false });
    expect(accountOf([line('deposit', 90000, 'tenant'), line('refund', 90000, 'owner', 'open')], 90000)).toMatchObject({ back: 0, open: { back: 90000 }, left: 90000, due: 0 });
    expect(accountOf([line('deposit', 90000, 'tenant', 'open')], 90000)).toMatchObject({ held: 0, open: { held: 90000 } });
    expect(accountOf([], 90000).settled).toBe(false); // nobody wrote the deposit down
    expect(accountOf([], 0).settled).toBe(true);
    // Damage for more than the deposit: the tenants still owe the rest. Interest on top of a refund does not hold anything up.
    expect(accountOf([line('deposit', 10000, 'tenant'), line('deduction', 12000, 'owner')], 10000)).toMatchObject({ left: -2000, settled: false });
    expect(accountOf([line('deposit', 10000, 'tenant'), line('refund', 10100, 'owner')], 10000).settled).toBe(true);
  });

  it('is late from the day after it was due, with the interest of the agreement', () => {
    const r = { ends: '2027-12-31', refundDays: 7, lateInterest: 12 };
    expect(refundOf(r, '2027-09-30', 90000, '2027-10-07')).toEqual({ by: '2027-10-07', late: 0 });
    // 90,000 x 12% x 10 days / 365 = 295.89
    expect(refundOf(r, '2027-09-30', 90000, '2027-10-17')).toEqual({ by: '2027-10-07', late: 10, percent: 12, interest: 295.89 });
    expect(refundOf(r, '2027-09-30', 0, '2027-10-17')).toEqual({ by: '2027-10-07', late: 0 });
    expect(refundOf({ ends: '2027-12-31' }, '2027-09-30', 90000, '2027-10-17')).toBeNull();
    expect(inState('Uttar Pradesh').refundDays).toBe(0); // there the deposit goes back when the home does
  });
});

describe('a notice as a letter', () => {
  const people = { owner: 'Asha Rao', tenants: ['Meera Kale', 'Ravi Kale'], flat: 'B-502', building: 'Test Society', to: ['asha@example.com'] };
  it('says who, which home, which day and what happens then', () => {
    const m = noticeMail('tenant', { lastDay: '2027-09-30', why: 'We move to Nashik.' }, RULES, { ...TERMS, registration: { number: 'TST-1', on: '2027-01-20' } }, people);
    expect(m).toMatchObject({ to: 'asha@example.com', subject: 'Notice for flat B-502, Test Society: last day 30 September 2027' });
    expect(m.body).toBe('Dear Asha Rao,\n\nThis is our written notice under our agreement for flat B-502, Test Society, which started on 1 February 2027. We end it with 30 September 2027 as the last day.\n\nThe number of the agreement is TST-1.\n\nWe move to Nashik.\n\nOn the last day we look at the home together, write down the meter readings, and we hand back all keys.\n\nPlease return the deposit of ₹90,000 within 7 days after that, by bank transfer or UPI, with a written list of anything you keep back.\n\nRegards,\nMeera Kale and Ravi Kale');
  });
  it('from an owner promises the list, and does not call the normal end a notice to leave early', () => {
    const { body } = noticeMail('owner', { lastDay: '2027-12-31' }, RULES, TERMS, { ...people, tenants: ['Meera Kale'], to: [] });
    expect(body).toContain('ends on 31 December 2027. I do not ask for a new one, and the last day of the stay is 31 December 2027.');
    expect(body).toContain('I return the deposit of ₹90,000 within 7 days after that, less only what the agreement lets me keep back, with a written list and the bills.');
  });
});

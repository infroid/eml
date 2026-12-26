// The words of a rent agreement, what is still missing in it, and the sheet for whoever files it. Pure functions: no
// database, no secrets. What differs from state to state is in law.ts. Why each clause says what it says is explained in
// docs/findings/rent-agreements.md. In Maharashtra the state prints its own final text from what is typed into its form, so
// there this is what people read and agree to first. Elsewhere people sign these words. Not legal advice.
import { cap, inr, longDate, plural } from '../../../design/html';
import type { Details, Side, Terms } from '../schemas';
import { type Law, lawOf } from './law';

export type Party = Partial<Details>;
export interface Deal { terms: Terms; owner: Party; tenants: Party[] }
/** `list` is printed under the text. */
export interface Clause { title: string; text: string; list?: string[] }
export type SheetPart = { title: string; rows: [string, string][] };

// ---------- numbers and days ----------
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** 35000 is "thirty-five thousand": lakh and crore, as on a cheque. */
export function inWords(n: number): string {
  if (n === 0) return 'zero';
  const below100 = (x: number) => (x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? `-${ONES[x % 10]}` : ''));
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  if (crore) parts.push(`${inWords(crore)} crore`);
  for (const [size, name] of [[100_000, 'lakh'], [1000, 'thousand'], [100, 'hundred']] as const) {
    const x = Math.floor((n % (size === 100_000 ? 10_000_000 : size === 1000 ? 100_000 : 1000)) / size);
    if (x) parts.push(`${below100(x)} ${name}`);
  }
  if (n % 100) parts.push(below100(n % 100));
  return parts.join(' ');
}
const money = (n: number) => `${inr(n)} (rupees ${inWords(n)} only)`;

/** The last day: 11 months from 25 December end on 24 November. */
export function endOf(start: string, months: number): string {
  const [y, m, d] = start.split('-').map(Number);
  const lastOfMonth = new Date(Date.UTC(y, m - 1 + months + 1, 0)); // of the month in which the term runs out
  return (d > lastOfMonth.getUTCDate() ? lastOfMonth : new Date(Date.UTC(y, m - 1 + months, d - 1))).toISOString().slice(0, 10);
}

/** The rent of each year of the agreement: one entry, unless it runs for more than 12 months and goes up in between. */
export function yearsOf(t: Pick<Terms, 'start' | 'months' | 'rent' | 'yearlyRise'>) {
  const years: { from: string; months: number; rent: number }[] = [];
  for (let gone = 0, rent = t.rent!; gone < t.months!; gone += 12, rent = Math.round(rent * (1 + (t.yearlyRise ?? 0) / 100))) {
    const from = gone ? new Date(Date.parse(endOf(t.start!, gone)) + 86_400_000).toISOString().slice(0, 10) : t.start!;
    years.push({ from, months: Math.min(12, t.months! - gone), rent });
  }
  return years;
}
export const paidOf = (t: Terms) => (t.depositPaid ?? []).reduce((sum, p) => sum + (p.amount || 0), 0); // a row still being typed has none

// ---------- what it costs ----------
/**
 * Only where the law gives an amount that we have read or seen charged.
 * Maharashtra, up to 60 months: stamp duty is 0.25% of the whole rent plus 10% a year on a refundable deposit (Article 36A).
 * Registration is ₹1,000 inside a municipal corporation and ₹500 elsewhere, and handling was ₹300 in December 2026.
 * Checked against a registered agreement: 11 months at ₹35,000 with ₹70,000 deposit was charged ₹980, ₹500 and ₹300.
 * Goa: one amount for a leave and licence agreement (Article 34A).
 */
export function costs(t: Terms) {
  const law = lawOf(t.premises?.state);
  if (!law || !t.rent || !t.months || t.deposit == null) return null;
  const rows: [string, number][] = [];
  if (law.sign === 'online') {
    const rent = yearsOf({ ...t, start: t.start ?? '2027-01-01' }).reduce((sum, y) => sum + y.months * y.rent, 0);
    rows.push(['Stamp duty', Math.ceil((0.0025 * (rent + (t.deposit * 0.1 * t.months) / 12)) / 10) * 10], ['Registration', t.premises?.municipal ? 1000 : 500], ['Handling on the state’s site', 300]);
  } else if (law.stamp) rows.push(['Stamp duty', law.stamp]);
  return rows.length ? { rows, total: rows.reduce((sum, [, n]) => sum + n, 0) } : null;
}
export type Costs = NonNullable<ReturnType<typeof costs>>;

// ---------- what is still missing ----------
const missing = (list: [string, unknown][]) => list.filter(([, v]) => v === undefined || v === null || v === '').map(([k]) => k);
const place = (a: Party['home'], at: string): [string, unknown][] => [[`${at}.line`, a?.line], [`${at}.city`, a?.city], [`${at}.district`, a?.district], [`${at}.state`, a?.state], [`${at}.pincode`, a?.pincode]];
const person = (p: Party): [string, unknown][] => [['name', p.name], ['age', p.age], ['gender', p.gender], ['phone', p.phone], ['pan', p.pan || p.noPan || null], ...place(p.home, 'home')];
/** Field names of what the agreement still needs from a person. The police form asks more of a tenant than of an owner. */
export function gapsIn(d: Party | null | undefined, as: 'owner' | 'tenant'): string[] {
  const p = d ?? {}, police = (a: Party['home'], at: string): [string, unknown] => [`${at}.policeStation`, a?.policeStation];
  return missing([
    ...person(p),
    ...(as === 'tenant' ? [police(p.home, 'home'), ['work', p.work] as [string, unknown], ['kin.name', p.kin?.name] as [string, unknown], ['kin.age', p.kin?.age] as [string, unknown], ['kin.relation', p.kin?.relation] as [string, unknown], ...(p.now ? [...place(p.now, 'now'), police(p.now, 'now')] : [])] : []),
  ]);
}
/** What is missing from another owner, or from who signs for the owner. */
export const gapsInSide = (s: Partial<Side>): string[] => missing([...person(s), ...(s.as === 'attorney' ? [['deed', s.deed] as [string, unknown]] : [])]);
export function gapsInTerms(t: Terms): string[] {
  const p = t.premises ?? {}, law = lawOf(p.state), paid = paidOf(t) >= (t.deposit ?? 0);
  return [...missing([
    ['premises.flat', p.flat], ['premises.building', p.building], ['premises.floor', p.floor], ['premises.areaSqft', p.areaSqft], ['premises.address', p.address], ['premises.district', p.district], ['premises.state', law?.state], ['premises.pincode', p.pincode],
    // The state's form for a leave and licence asks for these too.
    ...(law?.sign === 'online' ? [['premises.surveyNumber', p.surveyNumber], ['premises.village', p.village], ['premises.taluka', p.taluka], ['premises.policeStation', p.policeStation], ['premises.municipal', p.municipal]] as [string, unknown][] : []),
    ['start', t.start], ['months', t.months], ['rent', t.rent], ['dueDay', t.dueDay], ['deposit', t.deposit], ['depositBy', paid ? 'done' : t.depositBy], ['refundDays', !t.deposit || law?.refundAtOnce ? 'set' : t.refundDays],
    ['maintenanceBy', t.maintenanceBy], ['repairLimit', t.repairLimit], ['lockIn', t.lockIn], ['notice', t.notice], ['costsBy', t.costsBy], ['place', t.place],
  ]), ...(t.side?.some((s) => gapsInSide(s).length) ? ['side'] : [])];
}

const NO_CASH = 20_000;
/** What cannot stay as it is: the draft does not go out before it is changed. */
export function problemsIn(t: Terms): string[] {
  const law = lawOf(t.premises?.state), out: string[] = [];
  if (law?.over && t.rent && t.rent <= law.over) out.push(`Up to ${inr(law.over)} a month, the ${law.act} governs the home, and this draft is not made for that. Ask a lawyer.`);
  if (law?.deposit && !law.deposit.unless && t.rent && t.deposit && t.deposit > law.deposit.months * t.rent) out.push(`In ${law.state} the deposit for a home is at most ${monthsOf(law.deposit.months)} of rent. That is ${inr(law.deposit.months * t.rent)} here.`);
  if (t.deposit != null && paidOf(t) > t.deposit) out.push(`The payments you wrote down come to ${inr(paidOf(t))}. That is more than the deposit of ${inr(t.deposit)}.`);
  if (t.lockIn && t.months && t.lockIn > t.months) out.push('The lock-in is longer than the agreement.');
  return out;
}
const NOT_HELD_UP = /without (going to |an? )?(court|notice|order)|forfeit|lock(ed|s|ing)? (them |the tenants? )?out|(cut|disconnect|switch)\w* (off )?(the )?(water|power|electric|gas)|throw \w+ out/i;
/** What is worth a second look. Nothing here stops the draft. */
export function cautionsIn(t: Terms): string[] {
  const law = lawOf(t.premises?.state), out: string[] = [], rest = (t.deposit ?? 0) - paidOf(t);
  const cash = (t.depositPaid ?? []).filter((p) => p.by === 'cash').reduce((sum, p) => sum + p.amount, 0) + (t.depositBy === 'cash' && rest > 0 ? rest : 0);
  if (cash >= NO_CASH) out.push('Tax law does not allow a loan or deposit of ₹20,000 or more in cash, given or returned. Whether that covers a rent deposit is a question for your accountant. A bank transfer avoids it.');
  if (law?.deposit?.unless && t.rent && t.deposit && t.deposit > law.deposit.months * t.rent) out.push(`In ${law.state} a deposit above ${monthsOf(law.deposit.months)} of rent holds only because both sides agree to it. The draft says so.`);
  if (law && law.registerOver > 0 && t.months && t.months > law.registerOver) out.push(`With more than ${law.registerOver} months, it also has to be registered with the Sub-Registrar.`);
  if (law?.state === 'Goa') out.push('Was this building rented out before 20 April 1994? Then Goa’s rent control law may still govern it. Ask a lawyer first.');
  if (t.extra?.some((x) => NOT_HELD_UP.test(x))) out.push('One of your extra clauses reads as if you may act without a court. A court will not hold it up, and it can be used against you.');
  return out;
}

/** Where the draft says something else than the listing, as [what, in the listing, in the draft]. */
export function differencesFrom(home: { rent?: number | null; deposit?: number | null; maintenance?: string | null; building?: string | null; address?: string | null; areaSqft?: number | null; floor?: number | null; pincode?: string | null; pets?: boolean | null; availableFrom?: string | null }, t: Terms): [string, string, string][] {
  const p = t.premises ?? {}, plain = (s: unknown) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const pets = (v: boolean) => (v ? 'Welcome' : 'Not allowed'), area = (n: number) => `${Math.round(n)} sq ft`;
  const rows: [string, unknown, unknown, ((v: any) => string)?][] = [
    ['Rent', home.rent, t.rent, inr], ['Deposit', home.deposit, t.deposit, inr], ['Maintenance is paid by', home.maintenance, t.maintenanceBy, (v) => (v === 'owner' ? 'The owner' : 'The tenants')],
    ['Building', home.building, p.building], ['Address', home.address, p.address], ['Carpet area', home.areaSqft && Math.round(home.areaSqft), p.areaSqft && Math.round(p.areaSqft), area], ['Floor', home.floor, p.floor], ['Pin code', home.pincode, p.pincode], ['Pets', home.pets, t.pets, pets],
  ];
  return rows.filter(([, a, b]) => a !== undefined && a !== null && a !== '' && b !== undefined && b !== null && b !== '' && plain(a) !== plain(b)).map(([what, a, b, say = String]) => [what, say(a), say(b)]);
}

// ---------- the agreement ----------
/** ABCDE1234F as ABCXXXXXXF: how the state's own Index II shows it. */
export const maskPan = (pan: string) => `${pan.slice(0, 3)}XXXXXX${pan.slice(-1)}`;
const panOf = (d: Party, full: boolean) => (d.pan ? (full ? d.pan : maskPan(d.pan)) : 'none');
export const addressOf = (a?: Party['home']) => (a ? [a.line, a.city, a.taluka && a.taluka !== a.city ? a.taluka : '', a.district && a.district !== a.city ? a.district : '', [a.state, a.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '');
const party = (d: Party, full: boolean) => [d.name, `PAN ${panOf(d, full)}`, `age ${d.age}`, d.gender, `mobile ${d.phone}`, d.email && `email ${d.email}`, `living at ${addressOf(d.home)}`].filter(Boolean).join(', ');
const PAID: Record<string, string> = { upi: 'UPI', bank: 'bank transfer or UPI', cheque: 'cheque', cash: 'cash' };
const monthsOf = (n: number) => plural(n, 'month');
const TDS_OVER = 50_000;
const CURE = 15; // days to put right what was broken

/** The people and the rent, by the names the law gives them. */
const LICENCE = { title: 'Leave and licence agreement', o: 'the Licensor', O: 'The Licensor', t: 'the Licensees', T: 'The Licensees', fee: 'licence fee', fees: 'licence fees' };
const TENANCY = { title: 'Rental agreement', o: 'the Landlord', O: 'The Landlord', t: 'the Tenants', T: 'The Tenants', fee: 'rent', fees: 'rent' };

interface Say { t: Terms; law: Law; w: typeof LICENCE; licence: boolean; many: boolean }
type Part = string | false | undefined | null | 0;
const clause = (title: string, ...parts: Part[]): Clause => ({ title, text: parts.filter(Boolean).join(' ') });

function theStay({ t, law, w: { o, O, t: T1, T, fee }, licence }: Say): Clause[] {
  const period = `${monthsOf(t.months!)}, from ${longDate(t.start!)} to ${longDate(endOf(t.start!, t.months!))}`;
  return [
    clause('Period', licence
      ? `${O} gives ${T1} leave and licence to live in the premises described in the schedule for ${period}. This is a licence under ${law.over ? '' : `section 24 of the ${law.act} (“the Act”) and `}section 52 of the Indian Easements Act, 1882. ${O} stays in legal possession. It creates no tenancy and no other right in the premises.`
      : `${O} lets the premises described in the schedule to ${T1} for ${period}. It is a tenancy for this period only. It gives no right to stay longer, and no other right in the premises.`,
    law.over ? `The ${fee} is above the limit up to which the ${law.act} applies, so ${licence ? 'this agreement governs the stay' : 'this agreement and the Transfer of Property Act, 1882 govern the letting'}.` : !licence && `The ${law.act} (“the Act”) governs it.`),
    clause('Handing over', `${O} hands over the keys on the first day, with the premises clean and fit to live in${t.deposit ? ', once the deposit is paid' : ''}. On that day both sides write down and sign the condition of the premises, the number of keys and the meter readings. Photos taken that day count as part of it.`),
  ];
}

const paidLine = (p: NonNullable<Terms['depositPaid']>[number]) => `${inr(p.amount)} by ${p.by === 'bank' ? 'bank transfer' : PAID[p.by]} on ${longDate(p.on)}${p.ref ? `, reference ${p.ref}` : ''}`;
function theDeposit({ t, law, w: { o, O, T, fee, fees } }: Say): Clause[] {
  if (!t.deposit) return [clause('Deposit', 'No deposit is taken.')];
  const paid = t.depositPaid ?? [], rest = t.deposit - paidOf(t);
  return [
    { ...clause('Deposit', `${T} pay a refundable deposit of ${money(t.deposit)} without interest.`, law.deposit && t.deposit > law.deposit.months * t.rent! && `Both sides agree to a deposit of more than ${monthsOf(law.deposit.months)} of rent.`,
      rest > 0 && `${paid.length ? `The remaining ${money(rest)} is` : 'It is'} paid by ${PAID[t.depositBy!]} before the keys are handed over.`, paid.length > 0 && `${rest > 0 ? 'Paid already' : 'All of it is paid'}:`), ...(paid.length ? { list: paid.map(paidLine) } : {}) },
    clause('Deposit back', `${O} returns the deposit ${law.refundAtOnce || !t.refundDays ? 'on the day the premises are handed back' : `within ${plural(t.refundDays, 'day')} after the premises are handed back`}, by bank transfer or UPI, to whoever paid it. ${O} may keep back only unpaid ${fees}, unpaid bills and the cost of damage beyond normal wear and tear, and gives a written list of every deduction with its bill. The deposit does not take the place of the ${fee} for the last months, unless ${o} agrees in writing.`),
  ];
}

function theMoney(s: Say): Clause[] {
  const { t, w: { o, O, t: T1, T, fee } } = s, years = yearsOf(t);
  const tax = t.ownerAbroad ? `For income tax, ${o} does not live in India. ${T} deduct the tax that section 393(2) of the Income-tax Act, 2025 asks for from every payment, pay it to the government and give ${o} the certificate. What they deduct counts as paid.`
    : years.some((y) => y.rent > TDS_OVER) ? `Section 393(1) of the Income-tax Act, 2025 asks a tenant who pays more than ${inr(TDS_OVER)} a month to deduct tax, 2 percent in December 2026, once in each tax year or when the stay ends. Where it applies to them, ${T1} do that, pay it to the government and give ${o} the certificate. What they deduct counts as paid.` : '';
  return [
    clause(cap(fee), `${T} pay ${money(t.rent!)} a month, on or before day ${t.dueDay} of each month, by bank transfer or UPI to the account that ${o} names in writing.`,
      years.length > 1 && !!t.yearlyRise && `It goes up by ${t.yearlyRise} percent after every 12 months: ${years.slice(1).map((y) => `${inr(y.rent)} a month from ${longDate(y.from)}`).join(', ')}.`,
      `A part of a month is counted by the day. ${O} gives a written receipt for each payment.`),
    ...(tax ? [clause('Income tax', tax)] : []),
    ...theDeposit(s),
    ...(t.lateInterest ? [clause('Late payment', `Money that either side pays late, the deposit included, carries simple interest of ${t.lateInterest} percent a year from the day it was due.`)] : []),
    clause('Maintenance', t.maintenanceBy === 'owner' ? `${O} pays the monthly society maintenance.` : `${T} pay the monthly society maintenance${t.maintenance ? `, ${inr(t.maintenance)} a month when this agreement is made` : ''}.`, `${O} pays property tax, non-occupancy charges, what the society asks for major repairs, and every other tax on the premises.`),
    clause('Electricity and other use', `${T} pay for the electricity, gas, metered water and internet they use, from the first day to the last, directly to the supplier, and show the receipts when asked. ${O} pays what is due from before.`),
  ];
}

function livingThere({ t, law, w: { o, O, t: T1, T, fee }, licence, many }: Say): Clause[] {
  return [
    clause('Use', `The premises are for living in only. They are a home for ${T1}${t.others?.length ? ` and for ${t.others.join('; ')}` : ''}. Guests are welcome. Nobody else moves in without ${o}’s written consent.`,
      'Working from home is fine. A business with customers or staff on the premises, paying guests and short stays are not.', `${T} do nothing unlawful there and do not disturb the neighbours.`, t.pets === true && 'Pets may live there.', t.pets === false && `Pets need ${o}’s written consent.`),
    clause('Society', `${T} follow the rules of the society that apply to every resident. ${O} gives them a copy, tells the society about them, and gets every consent that the society asks for.`),
    clause('Care and repairs', `${T} keep the premises clean and in the condition they were given, normal wear and tear excepted. They pay for ${t.repairLimit ? `small repairs from daily use up to ${inr(t.repairLimit)} each, and for ` : ''}damage that they or their guests cause.`,
      `${O} makes and pays for every other repair, among them the structure, leaks, wiring, plumbing and fittings that wear out: at once if the premises are unsafe or without water or electricity, and otherwise within ${CURE} days of being told in writing.`,
      `If ${o} does not, ${T1} may have it done and take the cost off the ${fee}, with the bill, up to ${law.repairShare < 1 ? `half of one month’s ${fee} in any month` : `one month’s ${fee}`}.`),
    clause('Changes to the premises', `${T} make no change or addition to the premises or the fittings without ${o}’s written consent.`),
    clause('No transfer', `${T} do not ${licence ? 'claim a tenancy, and do not ' : ''}sublet, assign, mortgage or give the premises or any part of them to anyone else.`),
    clause('Visits by the owner', `${O}, or somebody ${o} sends, may look at the premises ${law.visits ?? 'at a reasonable hour'}, after at least 24 hours of written notice that says why. In an emergency such as a fire or a leak no notice is needed.`),
    clause('Undisturbed', `As long as this agreement runs, ${T1} live in the premises undisturbed. ${O} does not cut off or hold back water, electricity, gas, the lift or any other essential service, also not in a dispute.`),
    clause('What the owner confirms', `${O} has the right to give the premises on these terms, with the consent of every co-owner and lender who has to give it. ${O} knows of no case, unpaid due or order that stands in the way. If the premises are sold, ${o} makes sure that the buyer keeps to this agreement and takes over the deposit. It binds the heirs of ${o} too.`),
    clause('Police and identity papers', law.police ?? `${O} gives the details of ${T1} to the local police where the law or a police order asks for it.`, `${T} help with it. ${O} uses copies of identity papers for this agreement, its registration, the society and the police, and for nothing else.`),
    ...(many ? [clause('One for all', `Each of ${T1} answers for the whole of what this agreement asks of them, the full ${fee} included. If one of them leaves, the others stay on the same terms. A new person joins only by a change that everybody signs.`)] : []),
  ];
}

function theEnd({ t, law, w: { o, O, t: T1, T, fee }, licence }: Say): Clause[] {
  const notice = `${t.notice ? monthsOf(t.notice) : `${CURE} days`} of written notice`;
  const start = (s: string) => (t.lockIn ? `After the lock-in, ${s}` : cap(s));
  const leave = `If ${T1} leave earlier, they owe the ${fee} until the lock-in ends or somebody else moves in, whichever comes first.`;
  return [
    ...(t.lockIn ? [clause('Lock-in', law.ownerEnds ? `For the first ${monthsOf(t.lockIn)} ${T1} do not end this agreement, unless ${o} breaks it or the premises cannot be lived in. ${leave}`
      : `For the first ${monthsOf(t.lockIn)} neither side ends this agreement, unless the other side breaks it or the premises cannot be lived in. ${leave} If ${o} asks them to leave earlier, ${o} owes them the ${fee} for the rest of the lock-in.`, 'Both sides take this as a fair estimate of the loss.')] : []),
    clause('Ending it early', law.ownerEnds ? `${start(T1)} may end this agreement with ${notice}. ${O} may end it before the last day only for ${law.ownerEnds}.` : `${start('either side')} may end this agreement with ${notice}.`),
    clause('If it is broken', `If one side breaks this agreement, the other may ask in writing to put it right. If that is not done within ${CURE} days, ${law.ownerEnds ? `${T1} may end it with ${CURE} more days of written notice, and ${o} may apply to ${law.decides}` : `the other may end it with ${CURE} more days of written notice, during the lock-in too`}. Not paying the ${fee} on time counts as breaking it.`),
    clause('If nobody can live there', `If the premises cannot be lived in and ${T1} did not cause it, no ${fee} is due for that time, and ${law.ownerEnds ? `${T1}` : 'either side'} may end this agreement with written notice.`),
    clause('Handing back', `On the last day ${T1} leave with all their belongings, hand back the premises and all keys, and pay the bills up to that day. Both sides look at the premises together, against what they wrote down on the first day.`,
      licence && !law.over && 'If this agreement ends early, the licence ends on that day, and section 24 of the Act applies from then on.',
      `If ${T1} stay on, they owe ${law.staying}, until they leave, and ${o} may apply to ${law.decides}.`,
      `Until there is an order, ${o} does not lock them out, does not remove their belongings and does not cut off any service.`),
    clause('Renewal', 'This agreement does not renew itself, and staying on is not a renewal. Both sides say at least one month before the last day whether they want a new one.', !!t.renewalPercent && `In a new one the monthly ${fee} goes up by ${t.renewalPercent} percent over the last one paid.`, law.registerOver === 0 && 'A new agreement is registered again.'),
    ...(t.items?.length ? [{ ...clause('What stays in the premises', `${O} gives these in good working order. ${T} hand them back in the same condition, normal wear and tear excepted.`), list: t.items }] : []),
  ];
}

function thePaper({ t, law, w: { o, O, t: T1 }, licence }: Say): Clause[] {
  const payers = { owner: o, tenant: T1, both: `${o} and ${T1} in equal halves` }[t.costsBy!];
  return [
    clause('Notices', 'A notice counts when it is in writing and goes to the address, the email or the mobile number that stands in this agreement, also as a message on WhatsApp. Each side tells the other when one of them changes.'),
    clause('Disputes', `Both sides first talk, and if that does not help, they ask a mediator whom both accept. Either side may still go to ${law.decides}${licence && !law.over ? ', or to the courts of the district where the premises are,' : ''} at any time. Nothing here takes away a right that the law gives to one of them.`),
    clause('The whole agreement', 'What both sides agreed on stands here. A paper on the side does not change it. A change counts only in writing, signed by both sides. If one part does not hold in law, the rest still does. A move-in checklist, on EaseMyLease or elsewhere, helps both sides and is not part of this agreement.'),
    clause('Registration', law.sign === 'online' ? `${O} has this agreement registered, as section 55 of the Act asks.` : 'This agreement is made on stamp paper, or with an e-Stamp certificate, of the value that the state asks for, and signed in front of two witnesses.',
      law.sign === 'paper' && needsRegistrar(t, law) && `${O} has it registered with the Sub-Registrar.`, reports(t, law) && `Both sides make sure that ${law.report!.to} hears of it, as the Act asks.`,
      `Stamp duty, registration fee and related charges are paid by ${payers}. Each side keeps a full copy.`),
    ...(t.extra ?? []).filter(Boolean).map((x) => clause('Also agreed', x)),
  ];
}
const clausesOf = (t: Terms, law: Law, tenants: number): Clause[] => {
  const s: Say = { t, law, w: law.form === 'licence' ? LICENCE : TENANCY, licence: law.form === 'licence', many: tenants > 1 };
  return [theStay, theMoney, livingThere, theEnd, thePaper].flatMap((part) => part(s));
};
const needsRegistrar = (t: Terms, law: Law) => t.months! > law.registerOver;
const reports = (t: Terms, law: Law) => !!law.report && t.months! >= law.report.from;

/** Call it only when nothing is missing. `full` shows whole PAN numbers: only for the person who files the agreement. */
export function buildDraft({ terms: t, owner, tenants }: Deal, full: boolean) {
  const p = t.premises!, law = lawOf(p.state)!, w = law.form === 'licence' ? LICENCE : TENANCY, side = t.side ?? [];
  const schedule = ([
    ['Flat', p.flat], ['Floor', p.floor], ['Building', p.building], ['Carpet area', p.areaSqft && `${p.areaSqft} sq ft`], ['Parking', p.parking], ['Address', [p.address, p.road].filter(Boolean).join(', ')],
    ['Survey number', p.surveyNumber], ['Village', p.village], ['Taluka', p.taluka], ['District', p.district], ['State', law.state], ['Limits', p.municipal === undefined ? '' : p.municipal ? 'Inside a municipal corporation' : 'Outside a municipal corporation'], ['Pin code', p.pincode],
  ] as [string, unknown][]).filter(([, v]) => v !== undefined && v !== '').map(([k, v]): [string, string] => [k, String(v)]);
  return {
    title: w.title, place: t.place!, end: endOf(t.start!, t.months!), sign: law.sign, names: { owner: w.O, tenants: w.T },
    owners: [party(owner, full), ...side.map((s) => party(s, full) + (s.as === 'attorney' ? `, who signs for ${w.o} under a power of attorney (${s.deed})` : ''))],
    tenants: tenants.map((d) => party(d, full)),
    recital: `${w.O} owns or is otherwise entitled to the premises described in the schedule. ${w.T} asked to live there for a time, and ${w.o} agrees on these terms.`,
    clauses: clausesOf(t, law, tenants.length), schedule,
    // Who puts a name under it, where it is signed on paper. With a power of attorney, that person signs instead of the owner.
    signers: law.sign === 'paper' ? [
      ...(side.some((s) => s.as === 'attorney') ? side.filter((s) => s.as === 'attorney') : [owner, ...side]).map((d): [string, string] => [d.name!, w === LICENCE ? 'Licensor' : 'Owner']),
      ...tenants.map((d): [string, string] => [d.name!, w === LICENCE ? 'Licensee' : 'Tenant']), ...[0, 1].map((i): [string, string] => [t.witnesses?.[i]?.name ?? '', `Witness ${i + 1}`]),
    ] : [],
  };
}
export type Draft = ReturnType<typeof buildDraft>;

// ---------- for whoever files it ----------
/** What to do once everybody agreed, in order. `police`: whoever does it also tells the police. */
export function filingSteps(t: Terms, police: boolean): { steps: string[]; link?: [string, string]; number: string } {
  const law = lawOf(t.premises?.state)!;
  if (law.sign === 'online') return {
    link: ['https://igrmaharashtra.gov.in/Home/eregistration_about', 'e-registration on the state’s site'], number: 'Registration number',
    steps: ['Open the state’s site below and type in the fields from this page.', 'The owner and each tenant sign there with their own Aadhaar, and so do two witnesses. Each person types their own number, and nobody passes it on.', 'Pay the stamp duty and the fee there, and submit it.', 'When it is registered, add the papers here with the number and the date.'],
  };
  return {
    number: needsRegistrar(t, law) ? 'Registration number' : 'Number of the e-Stamp or stamp paper',
    steps: [
      `Get stamp paper or an e-Stamp certificate in the names of the owner and the tenants. ${law.stamp ? `The stamp duty is ${inr(law.stamp)}.` : 'The stamp vendor or the state’s stamp office tells you the amount for this rent, deposit and period.'}`,
      'Print the agreement from this page and put it together with the stamp paper.', 'The owner and each tenant sign every page in front of two witnesses. The witnesses sign on the last page.',
      ...(needsRegistrar(t, law) ? ['Take it to the Sub-Registrar within four months of signing. Everybody who signed comes along, with an identity document.'] : []), ...(reports(t, law) ? [law.report!.how] : []),
      ...(law.police && police ? ['Give the tenants’ details to the police station in Form I within 5 days.'] : []), 'Scan everything as a PDF and add it here, with the number and the date.',
    ],
  };
}

type Rows = [string, unknown][];
/** Leaves out what nobody filled in. */
export const rowsOf = (list: Rows): [string, string][] => list.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]);
/** `full`: with the PAN, for the person who registers. */
export const personRows = (d: Party, full = false): Rows => [['Name', d.name], ...(full ? [['PAN', d.pan ?? 'Has none'] as [string, unknown]] : []), ['Age', d.age], ['Gender', cap(d.gender)], [full ? 'Mobile linked to Aadhaar' : 'Mobile', d.phone], ['Email', d.email]];
export const placeRows = (a: Party['home'], what: string, station = true): Rows => [[what, a?.line], [`${what}: city or village`, a?.city], [`${what}: taluka`, a?.taluka], [`${what}: district`, a?.district], [`${what}: state`, a?.state], [`${what}: pin code`, a?.pincode], [`${what}: police station`, station ? a?.policeStation : null]];
/** What only the police want to know about a tenant. */
export const policeRows = (d: Party): Rows => [['Work', d.work], ...(d.now ? placeRows(d.now, 'Previous address') : [['Previous address', d.home && 'Same as permanent'] as [string, unknown]]), ['Family member', d.kin && `${d.kin.name}, ${d.kin.age}, ${d.kin.relation}`]];

/**
 * Every field in the order the state's form asks for them. PAN in full. What the police want to know is on it for a broker who
 * also tells the police, and in Maharashtra always: the state's site asks for it as well, and passes it on.
 */
export function filingSheet({ terms: t, owner, tenants }: Deal, police: boolean): SheetPart[] {
  const p = t.premises!, law = lawOf(p.state)!, online = law.sign === 'online', rest = (t.deposit ?? 0) - paidOf(t), all = online || police;
  const [o, l] = law.form === 'licence' ? ['licensor', 'licensee'] : ['landlord', 'tenant'];
  const called = (who: string, role: string) => (who.toLowerCase() === role ? who : `${who} (${role})`);
  return [
    { title: 'Property', rows: rowsOf([['State', online ? null : law.state], ['District', p.district], ['Taluka', p.taluka], ['Village', p.village], ['Limits', p.municipal === undefined ? null : p.municipal ? 'Municipal corporation (urban)' : 'Outside a municipal corporation (rural)'], ['Type of unit', 'Apartment or flat'], ['Area', `${p.areaSqft} sq ft`], ['Flat number', p.flat], ['Floor', p.floor], ['Building', p.building], ['Road', p.road], ['Address', p.address], ['Parking', p.parking], ['Survey number', p.surveyNumber], ['Pin code', p.pincode], ['Police station', p.policeStation]]) },
    { title: 'Terms', rows: rowsOf([['Starts', longDate(t.start!)], ['Ends', longDate(endOf(t.start!, t.months!))], ['Months', t.months], ...yearsOf(t).map((y, i, all): [string, unknown] => [all.length > 1 && t.yearlyRise ? `Monthly ${law.form === 'licence' ? 'licence fee' : 'rent'} from ${longDate(y.from)}` : `Monthly ${law.form === 'licence' ? 'licence fee' : 'rent'}`, i && !t.yearlyRise ? null : inr(y.rent)]),
      ['Refundable deposit', inr(t.deposit)], ...(t.depositPaid ?? []).map((x, i): [string, unknown] => [`Deposit payment ${i + 1}`, `${inr(x.amount)} by ${x.by === 'bank' ? 'bank transfer' : PAID[x.by]}, ${longDate(x.on)}${x.ref ? `, reference ${x.ref}` : ''}`]), [(t.depositPaid?.length ? 'Deposit still to pay' : 'Deposit paid by'), rest > 0 ? (t.depositPaid?.length ? `${inr(rest)} by ${PAID[t.depositBy!]}` : PAID[t.depositBy!]) : null],
      ['Lock-in', t.lockIn ? monthsOf(t.lockIn) : 'None'], ['Notice', t.notice ? monthsOf(t.notice) : `${CURE} days`], ['Also living there', t.others?.join('; ')]]) },
    { title: called('Owner', o), rows: rowsOf([...personRows(owner, true), ...placeRows(owner.home, 'Address')]) },
    ...(t.side ?? []).map((s) => ({ title: s.as === 'owner' ? called('Joint owner', o) : 'Signs for the owner', rows: rowsOf([...personRows(s, true), ...placeRows(s.home, 'Address'), ['Power of attorney', s.deed]]) })),
    ...tenants.map((d, i) => ({
      title: called(tenants.length > 1 ? `Tenant ${i + 1}` : 'Tenant', l),
      rows: rowsOf([...personRows(d, true), ...placeRows(d.home, 'Permanent address', all), ...(all ? policeRows(d) : [])]),
    })),
    { title: 'Witnesses', rows: [0, 1].map((i): [string, string] => [`Witness ${i + 1}`, t.witnesses?.[i] ? `${t.witnesses[i].name}, ${t.witnesses[i].address}` : `Still open. ${online ? 'Has to have an Aadhaar card.' : 'Any adult who is not in the agreement.'}`]) },
  ];
}

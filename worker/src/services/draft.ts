// The words of a leave and licence agreement, and the sheet for whoever files it. Pure functions: no database, no secrets.
// The clauses follow a real agreement registered on the Maharashtra portal in December 2026, with three repairs that are
// explained in docs/findings/rent-agreements.md. The portal prints its own final text from what is typed into it, so this is
// what people read and agree to first. Not legal advice.
import { cap, inr, longDate, plural } from '../../../design/html';
import type { Details, Terms } from '../schemas';

export type Party = Partial<Details>;
export interface Deal { terms: Terms; owner: Party; tenants: Party[] }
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

// ---------- what it costs ----------
/**
 * Maharashtra, up to 60 months: stamp duty is 0.25% of the whole rent plus 10% a year on a refundable deposit (Article 36A).
 * Registration is ₹1,000 inside a municipal corporation and ₹500 elsewhere, and handling was ₹300 in December 2026.
 * Checked against a registered agreement: 11 months at ₹35,000 with ₹70,000 deposit was charged ₹980, ₹500 and ₹300.
 */
export function costs(t: Terms) {
  if (!t.rent || !t.months || t.deposit == null) return null;
  const stampDuty = Math.ceil((0.0025 * (t.rent * t.months + (t.deposit * 0.1 * t.months) / 12)) / 10) * 10;
  const registration = t.premises?.municipal ? 1000 : 500, handling = 300;
  return { stampDuty, registration, handling, total: stampDuty + registration + handling };
}

// ---------- what is still missing ----------
const missing = (list: [string, unknown][]) => list.filter(([, v]) => v === undefined || v === null || v === '').map(([k]) => k);
/** Field names of what the agreement still needs from a person. The police form asks more of a tenant than of an owner. */
export function gapsIn(d: Party | null | undefined, as: 'owner' | 'tenant'): string[] {
  const p = d ?? {};
  const place = (a: Party['home'], at: string): [string, unknown][] => [
    [`${at}.line`, a?.line], [`${at}.city`, a?.city], [`${at}.district`, a?.district], [`${at}.state`, a?.state], [`${at}.pincode`, a?.pincode],
    ...(as === 'tenant' ? [[`${at}.policeStation`, a?.policeStation] as [string, unknown]] : []),
  ];
  return missing([
    ['name', p.name], ['age', p.age], ['gender', p.gender], ['phone', p.phone], ['pan', p.pan || p.noPan || null], ...place(p.home, 'home'),
    ...(as === 'tenant' ? [['work', p.work] as [string, unknown], ['kin.name', p.kin?.name] as [string, unknown], ['kin.age', p.kin?.age] as [string, unknown], ['kin.relation', p.kin?.relation] as [string, unknown], ...(p.now ? place(p.now, 'now') : [])] : []),
  ]);
}
export const MAHARASHTRA = 'Maharashtra';
export function gapsInTerms(t: Terms): string[] {
  const p = t.premises ?? {};
  return missing([
    ['premises.flat', p.flat], ['premises.building', p.building], ['premises.floor', p.floor], ['premises.areaSqft', p.areaSqft], ['premises.address', p.address], ['premises.surveyNumber', p.surveyNumber], ['premises.village', p.village],
    ['premises.taluka', p.taluka], ['premises.district', p.district], ['premises.state', p.state === MAHARASHTRA ? p.state : null], ['premises.pincode', p.pincode], ['premises.policeStation', p.policeStation], ['premises.municipal', p.municipal],
    ['start', t.start], ['months', t.months], ['rent', t.rent], ['dueDay', t.dueDay], ['deposit', t.deposit], ['depositBy', t.deposit === 0 ? 'none' : t.depositBy], ['maintenanceBy', t.maintenanceBy], ['lockIn', t.lockIn], ['notice', t.notice], ['costsBy', t.costsBy], ['place', t.place],
  ]);
}

// ---------- the agreement ----------
/** ABCDE1234F as ABCXXXXXXF: how the state's own Index II shows it. */
export const maskPan = (pan: string) => `${pan.slice(0, 3)}XXXXXX${pan.slice(-1)}`;
const panOf = (d: Party, full: boolean) => (d.pan ? (full ? d.pan : maskPan(d.pan)) : 'none');
export const addressOf = (a?: Party['home']) => (a ? [a.line, a.city, a.taluka && a.taluka !== a.city ? a.taluka : '', a.district && a.district !== a.city ? a.district : '', [a.state, a.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '');
const party = (d: Party, full: boolean) => `${d.name}, PAN ${panOf(d, full)}, age ${d.age}, ${d.gender}, mobile ${d.phone}, living at ${addressOf(d.home)}`;
const PAID: Record<string, string> = { bank: 'bank transfer or UPI', cheque: 'cheque', cash: 'cash' };
const WHO = { owner: 'the Licensor', tenant: 'the Licensees', both: 'the Licensor and the Licensees in equal halves' };
const monthsOf = (n: number) => plural(n, 'month');

/** Call it only when nothing is missing. `full` shows whole PAN numbers: only for the person who files the agreement. */
export function buildDraft({ terms: t, owner, tenants }: Deal, full: boolean) {
  const p = t.premises!, end = endOf(t.start!, t.months!);
  const clauses: Clause[] = [];
  const add = (title: string, text: string, list?: string[]) => clauses.push({ title, text, list });

  add('Period', `The Licensor lets the Licensees use and live in the premises described in the schedule for ${monthsOf(t.months!)}, from ${longDate(t.start!)} to ${longDate(end)}. This is a leave and licence under section 24 of the Maharashtra Rent Control Act, 1999. It creates no tenancy and no other right in the premises.`);
  add('Licence fee', `The Licensees pay ${money(t.rent!)} a month, on or before day ${t.dueDay} of each month.`);
  if (t.deposit) add('Deposit', `The Licensees pay a refundable deposit of ${money(t.deposit)} without interest, by ${PAID[t.depositBy!]}${t.depositRef ? `, reference ${t.depositRef}` : ''}${t.depositOn ? `, on ${longDate(t.depositOn)}` : ''}. The Licensor returns it when the premises are handed back, less unpaid fees and the cost of damage beyond normal wear and tear.`);
  else add('Deposit', 'No deposit is taken.');
  add('Maintenance', `${t.maintenanceBy === 'owner' ? 'The Licensor pays' : 'The Licensees pay'} the monthly society maintenance. The Licensor pays property tax, non-occupancy charges and every other tax on the premises.`);
  add('Electricity and other use', 'The Licensees pay for the electricity, gas and internet they use, directly to the supplier, and show the receipts when asked.');
  add('Use', 'The premises are for living in only. The Licensees keep them in the condition they were given, repair damage they cause at their own cost, normal wear and tear excepted, do nothing unlawful there, and do not disturb the neighbours.');
  add('Changes to the premises', 'The Licensees make no change or addition to the premises or the fittings without the Licensor’s written consent.');
  add('No transfer', 'The Licensees do not claim a tenancy, and do not sublet, assign, mortgage or give the premises or any part of them to anyone else.');
  add('Visits by the Licensor', 'The Licensor, or somebody the Licensor sends, may look at the premises at a reasonable hour after giving reasonable notice.');
  if (t.lockIn) add('Lock-in', `For the first ${monthsOf(t.lockIn)} neither side ends this agreement. If the Licensees leave earlier, they pay the licence fee for the rest of the lock-in. If the Licensor asks them to leave earlier without a breach on their part, the Licensor makes good their loss.`);
  add('Ending it early', `${t.lockIn ? 'After the lock-in, either' : 'Either'} side may end this agreement with ${t.notice ? `${monthsOf(t.notice)} of written notice` : 'written notice'}. If the Licensees do not pay the fee on time or break a term of this agreement, the Licensor may end it with ${t.notice ? monthsOf(t.notice) : 'reasonable'} written notice at any time.`);
  add('Handing back', 'When the agreement ends, the Licensees leave with all their belongings and hand back the premises and the keys. If they stay on, they owe damages at double the daily licence fee, and the Licensor may apply to the Competent Authority for possession under section 24 of the Act.');
  if (t.items?.length) add('What stays in the premises', 'The Licensor gives these in good working order. The Licensees keep them so and hand them back in the same condition, normal wear and tear excepted.', t.items);
  if (t.renewalPercent) add('Renewal', `If both sides renew after this period, the monthly licence fee goes up by ${t.renewalPercent} percent over the last one paid. A renewal is a new agreement and is registered again.`);
  add('Registration', `The Licensor has this agreement registered. Stamp duty, registration fee and related charges are paid by ${WHO[t.costsBy!]}.`);
  for (const text of t.extra ?? []) if (text) add('Also agreed', text);

  const schedule: [string, string][] = [
    ['Flat', p.flat!], ['Floor', String(p.floor)], ['Building', p.building!], ['Area', `${p.areaSqft} sq ft`], ['Address', [p.address, p.road].filter(Boolean).join(', ')],
    ['Survey number', p.surveyNumber!], ['Village', p.village!], ['Taluka', p.taluka!], ['District', p.district!], ['Limits', p.municipal ? 'Inside a municipal corporation' : 'Outside a municipal corporation'], ['Pin code', p.pincode!],
  ];
  return {
    title: 'Leave and licence agreement', place: t.place!, end,
    licensor: party(owner, full), licensees: tenants.map((d) => party(d, full)),
    recital: `The Licensor owns or is otherwise entitled to the premises described in the schedule. The Licensees asked to live there for a time, and the Licensor agrees on these terms.`,
    clauses, schedule, costs: costs(t)!,
  };
}
export type Draft = ReturnType<typeof buildDraft>;

// ---------- the sheet for whoever files it ----------
/** Every field in the order the state's form and its police sheet ask for them. PAN in full. */
export function filingSheet({ terms: t, owner, tenants }: Deal): SheetPart[] {
  const p = t.premises!;
  const rows = (list: [string, unknown][]): [string, string][] => list.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]);
  const person = (d: Party): [string, unknown][] => [['Name', d.name], ['PAN', d.pan ?? 'Has none'], ['Age', d.age], ['Gender', cap(d.gender)], ['Mobile linked to Aadhaar', d.phone]];
  const place = (a: Party['home'], what: string): [string, unknown][] => [[what, a?.line], [`${what}: city or village`, a?.city], [`${what}: taluka`, a?.taluka], [`${what}: district`, a?.district], [`${what}: state`, a?.state], [`${what}: pin code`, a?.pincode], [`${what}: police station`, a?.policeStation]];
  return [
    { title: 'Property', rows: rows([['District', p.district], ['Taluka', p.taluka], ['Village', p.village], ['Limits', p.municipal ? 'Municipal corporation (urban)' : 'Outside a municipal corporation (rural)'], ['Type of unit', 'Apartment or flat'], ['Area', `${p.areaSqft} sq ft`], ['Flat number', p.flat], ['Floor', p.floor], ['Building', p.building], ['Road', p.road], ['Address', p.address], ['Survey number', p.surveyNumber], ['Pin code', p.pincode], ['Police station', p.policeStation]]) },
    { title: 'Terms', rows: rows([['Starts', longDate(t.start!)], ['Ends', longDate(endOf(t.start!, t.months!))], ['Months', t.months], ['Monthly licence fee', inr(t.rent)], ['Refundable deposit', inr(t.deposit)], ['Deposit paid by', t.deposit ? PAID[t.depositBy!] : null], ['Deposit reference', t.depositRef], ['Deposit paid on', t.depositOn && longDate(t.depositOn)], ['Lock-in', t.lockIn ? monthsOf(t.lockIn) : 'None'], ['Notice', t.notice ? monthsOf(t.notice) : 'None']]) },
    { title: 'Owner (licensor)', rows: rows([...person(owner), ...place(owner.home, 'Address')]) },
    ...tenants.map((d, i) => ({
      title: tenants.length > 1 ? `Tenant ${i + 1} (licensee)` : 'Tenant (licensee)',
      rows: rows([...person(d), ['Work', d.work], ...place(d.home, 'Permanent address'), ...(d.now ? place(d.now, 'Previous address') : [['Previous address', 'Same as permanent'] as [string, unknown]]), ['Family member', d.kin && `${d.kin.name}, ${d.kin.age}, ${d.kin.relation}`]]),
    })),
  ];
}

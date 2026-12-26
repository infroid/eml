// How a stay ends, as rules: the days, the deposit, and the words of a notice. Pure functions: the web app counts with the
// same ones. What is written down is in exit.ts. Why each rule is what it is: docs/findings/move-out.md. Not legal advice.
import { inr, longDate, plural } from '../../../design/html';
import type { Terms } from '../schemas';
import type { Line, Side } from './deposit';
import { endOf } from './draft';
import { lawOf } from './law';

export const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const later = (a: string, b: string) => (a > b ? a : b);

// ---------- the last day ----------
/** What the agreement says about its end. What we do not know is left out: an agreement added by hand has few terms here. */
export interface Rules { ends: string; lockInEnds?: string | null; notice?: number; refundDays?: number; lateInterest?: number; ownerEnds?: string; state?: string }
export function rulesOf(t: Terms, state = t.premises?.state): Rules {
  const law = lawOf(state);
  return {
    ends: endOf(t.start!, t.months!), notice: t.notice, lateInterest: t.lateInterest, state: law?.state, ownerEnds: law?.ownerEnds,
    lockInEnds: t.lockIn == null ? undefined : t.lockIn ? endOf(t.start!, t.lockIn) : null,
    refundDays: law?.refundAtOnce ? 0 : t.refundDays,
  };
}
/** The agreement counts no notice in months as 15 days (draft.ts, "Ending it early"). */
const NOTICE_DAYS = 15;
export const noticeWords = (months: number) => (months ? plural(months, 'month') : plural(NOTICE_DAYS, 'day'));
/** The first day on which a notice given on `on` can end it. A month from 26 December is 26 January: the day it is given does not count. */
export const noticeEnds = (on: string, months: number) => (months ? plusDays(endOf(on, months), 1) : plusDays(on, NOTICE_DAYS));
/** The earliest last day the agreement allows without the other side's yes. Null when we do not know its terms. */
export function earliest(r: Rules, side: Side, on: string): string | null {
  if (side === 'owner' && r.ownerEnds) return r.ends;
  if (r.notice === undefined || r.lockInEnds === undefined) return null;
  const day = later(noticeEnds(on, r.notice), r.lockInEnds ?? on);
  return day < r.ends ? day : r.ends;
}
/** What the agreement says to a last day that somebody names. Both sides read the same lines, and nobody is told who is right. */
export function remarksOn(r: Rules, side: Side, lastDay: string, on: string): string[] {
  if (lastDay === r.ends) return ['That is the last day of the agreement, so it ends by itself.'];
  if (lastDay > r.ends) return [`The agreement ends on ${longDate(r.ends)}. There is none for the days after that, unless you make a new one.`];
  const out: string[] = [];
  if (side === 'owner' && r.ownerEnds) out.push(`In ${r.state} the owner may end it before ${longDate(r.ends)} only for ${r.ownerEnds}.`);
  if (r.lockInEnds && lastDay < r.lockInEnds) out.push(`The lock-in runs until ${longDate(r.lockInEnds)}. What leaving earlier costs stands in the agreement.`);
  if (r.notice !== undefined && lastDay < noticeEnds(on, r.notice)) out.push(`The agreement asks for ${noticeWords(r.notice)} of notice. Counted from ${longDate(on)}, that is ${longDate(noticeEnds(on, r.notice))}.`);
  if (out.length) return [...out, 'An earlier day needs a yes from both sides.'];
  return r.notice === undefined || r.lockInEnds === undefined ? ['Look in the agreement for the notice and the lock-in. We do not know them, because it was added by hand.'] : [`This keeps to the ${noticeWords(r.notice)} of notice in the agreement.`];
}

/** Both sides can name a last day. The newest one that was not taken back is the one to answer; one that both agreed on stays
 * until a newer one gets a yes. Without any, it is the last day of the agreement. `on` is today. */
export function standing<N extends { last_day: string; state: string }>(notices: N[], ends: string, on: string) {
  const live = notices.filter((n) => n.state !== 'back'), newest = live.at(-1), yes = live.filter((n) => n.state === 'yes').at(-1);
  const pending = newest && newest.state !== 'yes' ? newest : null;
  return { day: yes?.last_day ?? pending?.last_day ?? ends, agreed: !!yes || !pending, pending, leaving: !!newest || on >= ends };
}

export interface Parties { owner: string; tenants: string[]; flat?: string | null; building?: string | null; to: string[] }
/** The notice as a letter, for the person who gives it to send. An agreement asks for one in writing, to the other side's address. */
export function noticeMail(side: Side, n: { lastDay: string; why?: string | null }, r: Rules, t: Terms & { registration?: { number: string; on: string } }, p: Parties) {
  const tenants = p.tenants.length > 1 ? `${p.tenants.slice(0, -1).join(', ')} and ${p.tenants.at(-1)}` : (p.tenants[0] ?? '');
  const home = [p.flat && `flat ${p.flat}`, p.building].filter(Boolean).join(', ') || 'the home', many = side === 'tenant' && p.tenants.length > 1;
  const [I, my] = many ? ['We', 'our'] : ['I', 'my'], last = longDate(n.lastDay);
  const back = r.refundDays === undefined ? 'in the time the agreement gives' : r.refundDays ? `within ${plural(r.refundDays, 'day')} after that` : 'on that day';
  const body = [
    `Dear ${side === 'owner' ? tenants : p.owner},`,
    n.lastDay >= r.ends ? `Our agreement for ${home}, which started on ${longDate(t.start!)}, ends on ${longDate(r.ends)}. ${I} do not ask for a new one, and the last day of the stay is ${last}.`
      : `This is ${my} written notice under our agreement for ${home}, which started on ${longDate(t.start!)}. ${I} end it with ${last} as the last day.`,
    t.registration && `The number of the agreement is ${t.registration.number}.`,
    n.why,
    `On the last day we look at the home together, write down the meter readings, and ${side === 'owner' ? 'you hand me the keys' : `${I === 'We' ? 'we' : 'I'} hand back all keys`}.`,
    t.deposit && (side === 'owner' ? `I return the deposit of ${inr(t.deposit)} ${back}, less only what the agreement lets me keep back, with a written list and the bills.` : `Please return the deposit of ${inr(t.deposit)} ${back}, by bank transfer or UPI, with a written list of anything you keep back.`),
    `Regards,\n${side === 'owner' ? p.owner : tenants}`,
  ].filter(Boolean).join('\n\n');
  return { to: p.to.join(','), cc: [] as string[], subject: `Notice for ${home}: last day ${last}`, body, gaps: [] as string[] };
}

// ---------- the deposit ----------
type Money = Pick<Line, 'what' | 'amount' | 'state' | 'side'>;
/** Whose word is enough for a line that nobody answered yet: the owner's for money they hold, the tenants' for money they owe or got back. */
const AGAINST: Partial<Record<Line['what'], Side>> = { deposit: 'owner', deduction: 'tenant', refund: 'tenant' };
const stands = (l: Money) => l.state === 'agreed' || l.state === 'asked' || (l.state === 'open' && l.side === AGAINST[l.what]);

/** Where the deposit stands: what the owner holds, keeps back and has returned. `open` is what the other side has not agreed to. */
export function accountOf(lines: Money[], agreed?: number | null) {
  const real = lines.filter((l) => l.state !== 'struck' && l.what in AGAINST);
  const sum = (what: Line['what'], yes: boolean) => real.filter((l) => l.what === what && stands(l) === yes).reduce((n, l) => n + l.amount, 0);
  const [held, kept, back] = [sum('deposit', true), sum('deduction', true), sum('refund', true)];
  const open = { held: sum('deposit', false), kept: sum('deduction', false), back: sum('refund', false) };
  const left = held - kept - back;
  return {
    held, kept, back, open, left,
    /** Nobody argues about this part, so it goes back now. */
    due: Math.max(0, left - open.kept - open.back),
    /** Nothing is left to return, and both sides said yes to every line. A deposit that nobody wrote down is not settled. */
    settled: (left === 0 || (left < 0 && held >= kept)) && real.every((l) => l.state === 'agreed') && (real.length > 0 || !agreed),
  };
}
export type Account = ReturnType<typeof accountOf>;

/** When the deposit goes back, counted from the day the home was handed back, and what the agreement adds when it is late. */
export function refundOf(r: Rules, handedBack: string, due: number, on: string) {
  if (r.refundDays === undefined) return null;
  const by = plusDays(handedBack, r.refundDays), days = due > 0 ? Math.max(0, daysFrom(by, on)) : 0;
  const interest = (n: number) => Math.round((due * r.lateInterest! * n) / 365) / 100;
  return { by, late: days, ...(days && r.lateInterest ? { percent: r.lateInterest, interest: interest(days) } : {}) };
}

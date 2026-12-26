// How an agreement and its parts are said on the screens (Rentals.tsx, Rental.tsx, Details.tsx, AgreementForm.tsx).
import { longDate, plural } from '../../design/html';

export const joinWords = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? ''));

export const SLOTS: [string, string][] = [['morning', 'Morning, 9 to 12'], ['afternoon', 'Afternoon, 12 to 4'], ['evening', 'Evening, 4 to 8']];
export const visitWords = (v: { on: string; slot: string }) => `${longDate(v.on)} in the ${v.slot}`;
export const PAPERS: [string, string][] = [['agreement', 'The signed agreement'], ['index2', 'Index II, if the state gives one'], ['police', 'Police verification report'], ['other', 'Another paper']];
export const PAID_FOR: [string, string][] = [['deposit', 'Deposit'], ['rent', 'Rent'], ['other', 'Something else']];
export const KEPT_FOR: [string, string][] = [['damage', 'Damage'], ['bills', 'Unpaid bills'], ['rent', 'Unpaid rent'], ['other', 'Something else']];
export const PAID_BY: [string, string][] = [['upi', 'UPI'], ['bank', 'Bank transfer'], ['cheque', 'Cheque'], ['cash', 'Cash']];
export const STAGES = ['Ask and choose', 'Agree on the draft', 'Sign and register'];
export const stageOf = (status: string) => ({ open: 0, sent: 0, chosen: 1, reading: 1, filing: 2, registered: 3 } as Record<string, number>)[status] ?? 0;

export interface RentalLine { id: string; status: string; part: 'owner' | 'tenant' | 'invited' | 'partner'; /** Something waits for this person. */ yourMove: boolean; /** The next step itself does, not only a payment. */ turn: boolean; /** Move-in steps that wait for this person. */ todo: number; /** Their turn in the police verification. */ police: 'do' | 'allow' | 'returned' | null; listingId: string; title: string; first: string; people: number; visitOn: string | null; visitOk: boolean | null; /** Payments that wait for this person's answer. */ lines: number; /** The way out: only for the owner and the tenants of a registered agreement. */ exit: { turn: 'notice' | 'handover' | 'settle' | null; handover: 'in' | 'out' | null; leaving: boolean; last: string; agreed: boolean; ended: string | null } | null }
/** Where it stands, said to the person who reads it. */
export const lineOf = (r: RentalLine) => `${standsAt(r)}${r.lines ? ` ${plural(r.lines, 'payment waits', 'payments wait')} for your answer.` : ''}`;
function standsAt(r: RentalLine): string {
  const who = r.people > 1 ? `${r.first} and ${plural(r.people - 1, 'other')}` : r.first;
  const day = r.visitOn && longDate(r.visitOn);
  if (r.part === 'invited') return r.status === 'registered' ? 'The owner says that you rent this home.' : `${r.first} would like to rent this home with you.`;
  if (r.part === 'partner') return r.status === 'registered' ? 'Registered. The police verification is yours to do.' : 'Agreed by everybody. It is yours to register.';
  if (r.status === 'filing') return 'It is being signed and registered.';
  const out = r.status === 'registered' ? r.exit && wayOut(r.exit, r.part) : null;
  if (out && r.exit!.turn) return out;
  if (r.status === 'registered' && r.police) return { do: 'Signed. The police verification is yours to do.', allow: 'Signed. Say who may have your details for the police.', returned: 'Signed. The police verification came back to you.' }[r.police];
  if (r.status === 'registered' && r.todo) return `${out ?? 'Signed.'} ${r.todo === 1 ? `One move-${out ? 'out' : 'in'} step waits` : `${r.todo} move-${out ? 'out' : 'in'} steps wait`} for you.`;
  if (out) return out;
  if (r.status === 'registered') return r.part === 'owner' ? (r.people ? `Signed. Rented by ${who}.` : 'Signed. No tenant is on the list.') : 'Signed. Your papers are here.';
  if (r.status === 'closed') return 'This one is over.';
  if (r.part === 'owner') {
    if (r.status === 'open') return r.visitOk == null ? `${r.first} would like to visit on ${day}.` : r.visitOk ? `${r.first} visits on ${day}.` : `You said no to a visit by ${r.first} on ${day}.`;
    if (r.status === 'sent') return `${who} would like to rent it.`;
    return r.status === 'chosen' ? `You chose ${who}. The draft is yours to write.` : r.turn ? `${who} read the draft and answered.` : `${who} ${r.people > 1 ? 'are' : 'is'} reading the draft.`;
  }
  if (r.status === 'open') return !day ? 'You have not sent your request yet.' : r.visitOk == null ? `You asked to visit on ${day}.` : r.visitOk ? `You visit on ${day}.` : `The owner cannot do ${day}. Pick another day.`;
  if (r.status === 'sent') return 'Sent. The owner has not chosen yet.';
  return r.status === 'chosen' ? 'The owner chose you and is writing the draft.' : r.turn ? 'The draft is ready for you to read.' : 'You agreed. The others are still reading.';
}

/** The way out of a registered agreement in one line, or null while nobody leaves and nothing waits. */
function wayOut(x: NonNullable<RentalLine['exit']>, part: string): string | null {
  const last = longDate(x.last), today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  if (x.ended) return `This stay ended on ${dayAt(x.ended)}. Its papers and records are here.`;
  if (x.turn === 'notice') return `${part === 'owner' ? 'The tenants name' : 'The owner names'} ${last} as the last day. Say yes or no.`;
  if (x.turn === 'handover') return `${part === 'owner' ? 'The tenants' : 'The owner'} wrote down how the home was on the ${x.handover === 'in' ? 'first' : 'last'} day. Look at it.`;
  if (x.turn === 'settle') return `The last day was ${last}. Is everything settled?`;
  return !x.leaving ? null : x.last < today ? `The last day was ${last}.` : `The last day is ${last}${x.agreed ? '' : ', not agreed yet'}.`;
}

/** What an agreement still needs, by the field names the server uses. */
export const FIELDS: Record<string, string> = {
  name: 'full name', age: 'age', gender: 'gender', phone: 'mobile number', pan: 'PAN', work: 'work', 'kin.name': 'family member', 'kin.age': 'age of the family member', 'kin.relation': 'relation of the family member',
  'home.line': 'address', 'home.city': 'city', 'home.district': 'district', 'home.state': 'state', 'home.pincode': 'pin code', 'home.policeStation': 'police station',
  'now.line': 'previous address', 'now.city': 'previous city', 'now.district': 'previous district', 'now.state': 'previous state', 'now.pincode': 'previous pin code', 'now.policeStation': 'previous police station',
  'premises.flat': 'flat number', 'premises.building': 'building', 'premises.floor': 'floor', 'premises.areaSqft': 'area', 'premises.address': 'address', 'premises.surveyNumber': 'survey number', 'premises.village': 'village', 'premises.taluka': 'taluka',
  'premises.district': 'district', 'premises.state': 'state', 'premises.pincode': 'pin code', 'premises.policeStation': 'police station', 'premises.municipal': 'whether it is inside a municipal corporation',
  email: 'email', depositPaid: 'deposit payments', refundDays: 'days to return the deposit', maintenance: 'monthly maintenance', repairLimit: 'limit for small repairs', yearlyRise: 'yearly rise', lateInterest: 'interest on late payments', renewalPercent: 'rise on renewal',
  others: 'people who live there too', side: 'joint owner or who signs for you', witnesses: 'witnesses', items: 'fittings and furniture', extra: 'extra clauses',
  start: 'first day', months: 'number of months', rent: 'rent', dueDay: 'day the rent is due', deposit: 'deposit', depositBy: 'way the deposit is paid', maintenanceBy: 'who pays the maintenance', lockIn: 'lock-in', notice: 'notice', costsBy: 'who pays for the registration', place: 'place of signing',
};
export const gapWords = (gaps: string[]) => joinWords([...new Set(gaps.map((g) => FIELDS[g] ?? FIELDS[g.split('.')[0]] ?? g))]);

const FIX: Record<string, string> = {
  others: 'Up to ten people, one on each line.',
  name: 'The full name.', city: 'The name of the city or village.', district: 'The name of the district.', state: 'The name of the state.', relation: 'Like mother, husband or brother.', work: 'A few words, up to 120 letters.',
  phone: 'Ten digits, without +91.', pan: 'Five letters, four digits, one letter, like ABCDE1234F.', pincode: 'Six digits.', age: 'A whole number. Tenants and owners are 18 or older.', line: 'House, street and area. At least five letters.',
  email: 'Like name@example.com.', deed: 'Up to 120 letters.', address: 'House, street and area. At least five letters.', refundDays: 'Between 0 and 60 days.', repairLimit: 'An amount up to ₹1,00,000, or 0.', maintenance: 'An amount, or 0.', yearlyRise: 'Between 0 and 50.', lateInterest: 'Between 0 and 24.',
  lastDay: 'Pick a day.', reading: 'As on the meter.', keys: 'Up to 200 letters.', note: 'A few words.', amount: 'An amount above zero.', start: 'Pick a day.', moveIn: 'Pick a day.', on: 'Pick a day.', months: 'Between 1 and 60.', dueDay: 'Between 1 and 28, so that every month has it.', lockIn: 'Between 0 and 60 months.', notice: 'Between 0 and 6 months.', floor: 'A whole number. 0 is the ground floor.',
  rent: 'An amount above zero.', deposit: 'An amount, or 0.', areaSqft: 'An area in square feet.', renewalPercent: 'Between 0 and 50.', number: 'As printed on the agreement.',
};
/** The server's list of wrong fields as a line for each field: { 'home.pincode': 'Six digits.' }. With `rows`, also which row: 'side.0.age'. */
export function wrongFields(e: any, rows = false): Record<string, string> {
  if (!Array.isArray(e?.detail)) return {};
  return Object.fromEntries(e.detail.filter((i: any) => i.path?.length).map((i: any) => {
    const path = i.path.filter((p: unknown) => typeof p === 'string');
    return [(rows ? i.path : path).join('.'), /Aadhaar/.test(i.message) ? i.message : (FIX[path.at(-1)] ?? 'Check this one. It is too short, too long or empty.')];
  }));
}
export const day = (d?: string | null) => (d ? longDate(d) : null);
/** The day in India on which something was done here. */
export const dayAt = (at: string) => longDate(new Date(Date.parse(at) + 5.5 * 3_600_000).toISOString().slice(0, 10));

// What the law of each state changes in an agreement. Facts only: the words are in draft.ts.
// Every fact has its source in docs/findings/rent-agreements.md ("What each state changes"). A state that is not here gets
// no draft: we have not read its law. To add one, read the Act itself, add an entry, its source and a test.

export interface Law {
  state: string;
  /** A licence to live there, or a tenancy for a fixed period. */
  form: 'licence' | 'tenancy';
  /** The state's own Act on letting homes. */
  act: string;
  /** The Act leaves out homes above this monthly rent, and the draft counts on that. Without it, the Act governs the agreement. */
  over?: number;
  /** The most the Act allows as deposit, in months of rent. `unless`: both sides may agree to more, in writing. */
  deposit?: { months: number; unless?: true };
  /** The deposit goes back on the day of handing over, not some days later. */
  refundAtOnce?: true;
  /** Hours in which the owner may visit. */
  visits?: string;
  /** Repairs that tenants may take off the rent: up to this share of one month's rent, each month. */
  repairShare: number;
  /** Set where the owner may end it early only for a reason in the Act. */
  ownerEnds?: string;
  /** What somebody owes who stays on after the end, and who decides about it. */
  staying: string;
  decides: string;
  /** Signed on the state's website with Aadhaar, or on stamp paper. */
  sign: 'online' | 'paper';
  /** The Sub-Registrar has to register it when it runs for more than this many months. 0: always. */
  registerOver: number;
  /** An authority that has to hear of it, from this many months on. */
  report?: { from: number; to: string; how: string };
  /** What the law says about telling the police. Elsewhere a local police order may ask for the same. */
  police?: string;
  /** Stamp duty, where the Act gives one amount. */
  stamp?: number;
}

/** Where no special authority decides. */
const COURT = 'the court that has jurisdiction over the premises';
const DOUBLE = 'damages at double the rate of the rent';

export const LAWS: Law[] = [
  {
    state: 'Maharashtra', form: 'licence', act: 'Maharashtra Rent Control Act, 1999', repairShare: 1,
    staying: 'damages at double the rate of the licence fee, as section 24(2) of the Act says', decides: 'the Competent Authority under section 24 of the Act',
    sign: 'online', registerOver: 0,
  },
  {
    state: 'Goa', form: 'licence', act: 'Goa, Daman and Diu Buildings (Lease, Rent and Eviction) Control Act, 1968', over: 2500, repairShare: 1,
    staying: 'damages at double the rate of the licence fee', decides: COURT, sign: 'paper', registerOver: 12, stamp: 500,
    police: 'The Licensor checks an identity document of each Licensee before letting them in, keeps a record, and gives the details to the police station in Form I within the 5 days that the Goa (Verification of Tenants) Act, 2024 and its Rules of 2026 allow.',
  },
  { state: 'Karnataka', form: 'tenancy', act: 'Karnataka Rent Act, 1999', over: 3500, repairShare: 1, staying: DOUBLE, decides: COURT, sign: 'paper', registerOver: 12 },
  { state: 'Delhi', form: 'tenancy', act: 'Delhi Rent Control Act, 1958', over: 3500, repairShare: 1, staying: DOUBLE, decides: COURT, sign: 'paper', registerOver: 12 },
  { state: 'Telangana', form: 'tenancy', act: 'Telangana Buildings (Lease, Rent and Eviction) Control Act, 1960', over: 3500, repairShare: 1, staying: DOUBLE, decides: COURT, sign: 'paper', registerOver: 0 },
  {
    state: 'Tamil Nadu', form: 'tenancy', act: 'Tamil Nadu Regulation of Rights and Responsibilities of Landlords and Tenants Act, 2017', deposit: { months: 3, unless: true }, refundAtOnce: true,
    visits: 'between 7 in the morning and 8 in the evening', repairShare: 0.5,
    ownerEnds: 'a reason in section 21(2) of the Act, by applying to the Rent Court. One such reason is rent for two months that is still unpaid one month after a written demand',
    staying: 'double the monthly rent, as section 23 of the Act says', decides: 'the Rent Court', sign: 'paper', registerOver: 12,
    report: { from: 0, to: 'the Rent Authority', how: 'Register it with the Rent Authority on tenancy.tn.gov.in. The Act asks this for every home, however short the time.' },
  },
  {
    state: 'Uttar Pradesh', form: 'tenancy', act: 'Uttar Pradesh Regulation of Urban Premises Tenancy Act, 2021', deposit: { months: 2 }, refundAtOnce: true,
    visits: 'between sunrise and sunset', repairShare: 0.5,
    staying: 'twice the monthly rent for the first two months and four times the monthly rent after that, as section 23 of the Act says', decides: 'the Rent Authority', sign: 'paper', registerOver: 12,
    report: { from: 12, to: 'the Rent Authority', how: 'Both of you report it to the Rent Authority within two months, in the form of the First Schedule of the Act.' },
  },
];

export const lawOf = (state?: string | null): Law | undefined => LAWS.find((l) => l.state === state);

/** The state a pin code lies in, for the states above. Prefixes that two states share are left out: the owner picks then. */
export function stateOfPin(pin?: string | null): string | undefined {
  if (!pin || !/^[1-9]\d{5}$/.test(pin)) return undefined;
  const two = Number(pin.slice(0, 2)), three = Number(pin.slice(0, 3));
  if (three === 403) return 'Goa';
  if (two >= 40 && two <= 44) return 'Maharashtra';
  if (two === 11) return 'Delhi';
  if (two === 50) return 'Telangana';
  if (two >= 56 && two <= 59) return 'Karnataka';
  if (two >= 60 && two <= 64 && three !== 605 && three !== 609) return 'Tamil Nadu'; // both also cover Puducherry
  if (two >= 20 && two <= 28 && !(three >= 244 && three <= 249) && three !== 262 && three !== 263) return 'Uttar Pradesh'; // the rest is Uttarakhand, or shared
  return undefined;
}

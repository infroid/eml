// Telling the police who rents a home: a service of its own, next to registering the agreement (rentals.ts). A partner broker
// does it, or the owner. Either gets the tenants' details only once every tenant has said yes to that person: by agreeing to
// a draft that names them, or later on its own (the step `allow`). Never a PAN, the rent or the deposit.
import { longDate } from '../../../design/html';
import type { Env } from '../env';
import { now } from '../util';
import { type Deal, type Party, type SheetPart, endOf, personRows, placeRows, policeRows, rowsOf } from './draft';
import { lawOf } from './law';

/** What the police ask about a home and the people in it (docs/findings/rent-agreements.md, "The police"). */
export function policeSheet({ terms: t, owner }: Deal, tenants: Party[], registration?: { number: string; on: string }): SheetPart[] {
  const p = t.premises ?? {};
  return [
    { title: 'Home', rows: rowsOf([['Flat number', p.flat], ['Floor', p.floor], ['Building', p.building], ['Address', p.address], ['Road', p.road], ['District', p.district], ['State', p.state], ['Pin code', p.pincode], ['Police station', p.policeStation]]) },
    { title: 'Agreement', rows: rowsOf([['Starts', t.start && longDate(t.start)], ['Ends', t.start && t.months && longDate(endOf(t.start, t.months))], ['Number', registration?.number], ['Signed or registered on', registration && longDate(registration.on)], ['Also living there', t.others?.join('; ')]]) },
    { title: 'Owner', rows: rowsOf([...personRows(owner), ...placeRows(owner.home, 'Address')]) },
    ...tenants.map((d, i) => ({ title: tenants.length > 1 ? `Tenant ${i + 1}` : 'Tenant', rows: rowsOf([...personRows(d), ...placeRows(d.home, 'Permanent address'), ...policeRows(d)]) })),
  ];
}

/** What to do, in order, for a broker or for the owner (`own`). We name only what we have read: which form a police station wants is for them to say. */
export function policeSteps(state: string | undefined, own: boolean): { steps: string[]; link?: [string, string] } {
  const law = lawOf(state);
  return {
    ...(state === 'Maharashtra' ? { link: ['https://citizen.mahapolice.gov.in/Citizen/MH/index.aspx', 'the citizen portal of the Maharashtra Police'] as [string, string] } : {}),
    steps: [
      law?.police ? 'Fill in Form I and give it to the police station of the home within 5 days.' : state === 'Maharashtra' ? 'Fill in the tenant form of the police for this home. Some cities, such as Pimpri-Chinchwad, have one of their own instead of the state’s portal.' : 'Ask the police station of the home for its tenant form, or look on its website, and fill it in.',
      `${own ? 'Ask the tenants for the photos and identity papers the form wants, and add your own.' : 'Ask the owner and the tenants yourself for the photos and identity papers the form wants.'} We do not keep them. Some forms also ask for two people who know the tenants.`,
      `Add what the police give you as a PDF ${own ? 'under Papers' : 'below'}: a report, a certificate or a receipt.`,
    ],
  };
}

export type PoliceState = 'none' | 'picked' | 'open' | 'returned' | 'done';
/** What the database knows about it (load and myRentals in rentals.ts). `able`: that broker is still a partner. */
export interface PoliceRow { police_id: string | null; police_state: string | null; police_able: number | null }
/** Its columns, from `police v` and `users q`. */
export const POLICE = "v.who_id AS police_id, v.state AS police_state, (q.role = 'broker' AND q.disabled = 0) AS police_able";
/** Is it with a broker, and not with the owner? */
export const withBroker = (r: PoliceRow, ownerId: string) => !!r.police_id && r.police_id !== ownerId;
/** How far it is. For the owner the report itself says that it is done. A broker who is no partner any more has given it back. */
export function policeState(r: PoliceRow, ownerId: string, report: boolean): PoliceState {
  const running = r.police_state === 'picked' || r.police_state === 'open';
  if (running && withBroker(r, ownerId)) return r.police_able ? (r.police_state as PoliceState) : 'returned';
  if (report) return 'done';
  return !r.police_id || r.police_state === 'done' ? 'none' : (r.police_state as PoliceState);
}

/** Did this tenant say yes to that person having their details? */
export const allowed = (ok: string | null | undefined, whoId: string | null) => !!whoId && (ok ?? '').split(' ').includes(whoId);

/** For a batch, right after a statement that changed something: names who does it, from the start. */
export const namePolice = (env: Env, rentalId: string, whoId: string, fee: number | null) =>
  env.DB.prepare(`INSERT INTO police (rental_id, who_id, fee, state, updated_at) SELECT ?1, ?2, ?3, 'picked', ?4 WHERE changes() > 0
    ON CONFLICT (rental_id) DO UPDATE SET who_id = ?2, fee = ?3, state = 'picked', note = NULL, updated_at = ?4`).bind(rentalId, whoId, fee, now());
/** For a batch: opens it once the agreement is registered and every tenant said yes to the person who does it. */
export const openPolice = (env: Env, rentalId: string) =>
  env.DB.prepare(`UPDATE police SET state = 'open', updated_at = ?2 WHERE rental_id = ?1 AND state = 'picked' AND EXISTS (SELECT 1 FROM rentals WHERE id = ?1 AND status = 'registered')
    AND EXISTS (SELECT 1 FROM rental_people WHERE rental_id = ?1) AND NOT EXISTS (SELECT 1 FROM rental_people p WHERE p.rental_id = ?1 AND (p.state != 'joined' OR instr(COALESCE(p.police_ok, ''), police.who_id) = 0))`).bind(rentalId, now());

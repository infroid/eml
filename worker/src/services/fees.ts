// What a partner broker does and asks for. Pure functions: the form in the web app counts with them too.

export interface Offer { registers: boolean; police: boolean; fees: { registration: number | null; police: number | null; both: number | null }; charges: boolean; includes: string | null }
export interface Partner extends Offer { id: string; name: string }

/**
 * The fee of each service, for the brokers an owner picked. One price for both stands with the registration, and leaves 0 for the police.
 * `charges`: the stamp duty and the charges of the state are in the fee for the registration, so nothing comes on top.
 */
export function feesOf(registers?: Partner | null, police?: Partner | null): { registration: number | null; police: number | null; charges: boolean } {
  const both = registers && police && registers.id === police.id ? registers.fees.both : null;
  const registration = both ?? registers?.fees.registration ?? null;
  return { registration, police: both != null ? 0 : (police?.fees.police ?? null), charges: registration != null && !!registers?.charges };
}

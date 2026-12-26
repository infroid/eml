// What a partner broker does and asks for. Pure functions: the form in the web app counts with them too.

export interface Offer { registers: boolean; police: boolean; fees: { registration: number | null; police: number | null; both: number | null }; includes: string | null }
export interface Partner extends Offer { id: string; name: string }

/** The fee of each service, for the brokers an owner picked. One price for both stands with the registration, and leaves 0 for the police. */
export function feesOf(registers?: Partner | null, police?: Partner | null): { registration: number | null; police: number | null } {
  const both = registers && police && registers.id === police.id ? registers.fees.both : null;
  if (both != null) return { registration: both, police: 0 };
  return { registration: registers?.fees.registration ?? null, police: police?.fees.police ?? null };
}

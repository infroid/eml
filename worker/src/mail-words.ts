// What an owner's move-in email can take from the agreement, written in braces: {tenants}. Shared by the server and the web app.
export const MAIL_WORDS = ['flat', 'building', 'tenants', 'first day', 'last day', 'months', 'registration number', 'registered on', 'owner'] as const;
export type MailWord = (typeof MAIL_WORDS)[number];
/** Every word in braces, as it was typed. */
export const bracesIn = (s: string) => [...s.matchAll(/\{([^{}\n]*)\}/g)].map((m) => m[1]);
export const isMailWord = (w: string): w is MailWord => (MAIL_WORDS as readonly string[]).includes(w);

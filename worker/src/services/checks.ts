// What the admin would otherwise have to look for in a home: private numbers in words that become public.

export interface Checked {
  title: string;
  summary: string | null;
  description: string | null;
  highlights: string[];
  photos: { alt: string | null }[];
  contact: { phone?: string | null; publishPhone?: boolean };
  flatNumber: string | null;
}

const PHONE = /(?<!\d)(?:\+?91[\s-]?|0)?([6-9](?:[\s-]?\d){9})(?!\d)/g;
const NAMED_FLAT = /\b(?:flat|unit|apartment|apt|door)\s*(?:no\b\.?|number|#)\s*[:-]?\s*[a-z]?[\s-]?\d/i;

/** "B-502" also matches "b 502". Short numbers mean too many other things to be sure. */
function flatPattern(flat: string | null) {
  const parts = flat?.match(/[a-z]+|\d+/gi) ?? [];
  return parts.join('').length < 3 ? null : new RegExp(`(?<![\\w₹,.-])${parts.join('[\\s-]*')}(?!\\w|,\\d|\\s*(?:sq|%))`, 'i');
}

export function checkText(l: Checked): { ok: boolean; text: string }[] {
  const text = [l.title, l.summary, l.description, ...l.highlights, ...l.photos.map((p) => p.alt)].filter(Boolean).join('\n');
  const shown = l.contact.publishPhone ? (l.contact.phone ?? '').slice(-10) : '';
  const phone = [...text.matchAll(PHONE)].some((m) => m[1].replace(/\D/g, '') !== shown);
  const flat = NAMED_FLAT.test(text) || !!flatPattern(l.flatNumber)?.test(text);
  return [
    { ok: !phone, text: phone ? 'A phone number is in the text' : 'No phone number in the text' },
    { ok: !flat, text: flat ? 'A flat number is in the text' : 'No flat number in the text' },
  ];
}

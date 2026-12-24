// Server-rendered public pages (fast, indexable, no JavaScript needed). Only publicView() data reaches here.
// The look and the markup come from design/, shared with the static site.
import SITE from '../../site/site.config.json';
import * as D from '../../design/html';
import { DESIGN, LOGO } from './brand';
import type { publicView } from './services/listings';

type Public = ReturnType<typeof publicView>;
interface Item { slug: string; title: string; locality: string | null; city: string | null; bedrooms: number | null; rent: number | null; furnishing: string | null; cover: string | null }

const { esc } = D;
const page = (o: Omit<D.PageOptions, 'logo' | 'version'>) => D.page({ logo: LOGO, version: DESIGN, ...o });
const TYPES = SITE.categories.map((c): [string, string] => [c.slug, c.name]);

export function browsePage(items: Item[], q: Record<string, string>, hasMore: boolean, pageNo: number, baseUrl: string) {
  const configured = SITE.cities.map((c) => c.name);
  const known = new Set(configured.map((c) => c.toLowerCase()));
  const others = [...new Set(items.map((i) => i.city ?? ''))].filter((c) => c && !known.has(c.toLowerCase()));
  const city = [...configured, ...others].find((c) => c.toLowerCase() === q.city?.trim().toLowerCase()) ?? D.cap(q.city?.trim());
  const type = q.category && q.category !== 'residential' ? SITE.categories.find((c) => c.slug === q.category)?.name : undefined;
  const heading = `${type ?? 'Homes'}${city ? ` in ${city}` : ' from owners'}`;
  const n = items.length;
  const line = !n ? 'Nothing fits all of that yet' : hasMore || pageNo > 1 ? `Page ${pageNo}, newest first` : n === 1 ? '1 home, straight from its owner' : `${n} homes, straight from their owners`;
  const cards = items.map((i, x) =>
    D.homeCard({
      url: `/l/${i.slug}`, slug: i.slug, photo: i.cover, alt: '', name: i.title, rent: i.rent,
      detail: [i.locality, city ? null : i.city, i.furnishing].filter(Boolean).join(', '),
    }, { level: 2, eager: x < 3 })).join('');
  const go = (p: number) => `/browse?${new URLSearchParams({ ...q, page: String(p) })}`;
  const pager = pageNo > 1 || hasMore
    ? `<nav class="eml-row eml-under" aria-label="Pages">${pageNo > 1 ? D.button('Newer homes', { href: go(pageNo - 1), icon: 'left' }) : ''}${hasMore ? D.button('More homes', { href: go(pageNo + 1) }) : ''}</nav>` : '';
  return page({
    title: `${heading} · EaseMyLease`,
    description: 'Rental listings straight from owners, no brokerage.',
    canonical: `${baseUrl}/browse`,
    image: `${baseUrl}/icons/share.png`,
    current: 'homes',
    body: `<div class="eml-wrap"><div class="eml-intro"><h1 class="eml-display">${esc(heading)}</h1><p class="eml-lead" role="status">${esc(line)}</p></div>
${D.searchForm({ cities: [...configured, ...others], types: TYPES, values: { ...q, city }, bar: true })}
<div class="eml-under">${n ? `<section class="eml-homes" aria-label="Homes">${cards}</section>${pager}` : D.empty('Try a wider search', 'Raise the rent a little, or look at every size. New homes appear here after review.', D.button('Clear the search', { href: '/browse' }))}</div>
<section class="eml-section" data-saved-homes hidden><h2 class="eml-heading">Homes you saved</h2><div class="eml-homes"></div></section></div>`,
  });
}

const PREVIEW_NOTE: Record<string, string> = {
  draft: 'a draft', submitted: 'waiting for review', rejected: 'sent back for changes', paused: 'paused', rented: 'marked rented', archived: 'archived', published: 'live',
};

/** `previewStatus` is set only on the owner's private preview. */
export function listingPage(l: Public, baseUrl: string, previewStatus?: string) {
  const open = !previewStatus || previewStatus === 'published';
  const { city, locality, society } = l.location;
  const amenities = l.amenities as { unit?: string[]; society?: string[] };
  const where = [locality, city].filter(Boolean).join(', ');
  const url = `/l/${l.slug}`;
  // Same-site path written by the importer; anything else is ignored.
  const sitePage = /^\/[a-z0-9-]+\/$/.test(String(l.sitePage ?? '')) ? String(l.sitePage) : '';
  const notice = previewStatus
    ? D.notice('Private preview', `This listing is ${PREVIEW_NOTE[previewStatus] ?? previewStatus}. ${previewStatus === 'published' ? 'Tenants see this same page.' : 'Only you and the reviewer can see this page.'}`, previewStatus === 'published' ? '' : 'attention', D.button('My listings', { href: '/app/', size: 'sm' }))
    : '';
  const phone = l.contact.phone;
  const rent = (l.rental as Record<string, any>).expectedRent as number | undefined;
  return page({
    title: `${l.title} · EaseMyLease`,
    description: l.summary ?? '',
    canonical: `${baseUrl}${url}`,
    image: l.photos[0] ? new URL(l.photos[0].url, baseUrl).href : undefined,
    noindex: !!previewStatus,
    dock: open && phone && rent != null ? D.callBar(rent, phone) : '',
    body: D.homeBody({
      title: l.title,
      lead: [where && `${where}.`, l.summary].filter(Boolean).join(' '),
      about: l.description ?? undefined,
      back: city ? { label: `All homes in ${city}`, href: `/browse?${new URLSearchParams({ city })}` } : { label: 'All homes', href: '/browse' },
      photos: D.arrange(l.photos.map((p) => ({ src: p.url, alt: p.alt ?? D.roomName(p.room) ?? l.title, room: p.room }))),
      videos: l.videos as { youtubeId: string; title?: string }[],
      unit: l.unit, rental: l.rental, project: l.project ?? {},
      highlights: l.highlights,
      inside: [...new Set([...((l.unit as any).furnishingItems ?? []), ...(amenities.unit ?? [])])] as string[],
      society: { name: society, amenities: amenities.society ?? [] },
      nearby: l.nearby as { name: string }[],
      after: sitePage ? `<p>${D.button('Society guide, charges and contacts', { href: sitePage })}</p>` : '',
      notice,
      phone, portals: (l.portalLinks as { platform: string; url: string }[]).map((p) => ({ name: D.PORTALS[p.platform] ?? 'another site', url: p.url })),
      open, state: open ? undefined : 'Not live',
      saveAs: previewStatus ? undefined : { url, photo: l.photos[0]?.url ?? null, name: l.title, detail: where, rent: rent ?? null },
    }),
  });
}

/** One message and a way on: not found, sign-in not ready. */
export const messagePage = (title: string, body: string, action = D.button('See open homes', { href: '/browse' })) =>
  page({ title: `${title} · EaseMyLease`, noindex: true, body: `<div class="eml-wrap"><div class="eml-stack eml-intro"><h1 class="eml-display">${esc(title)}</h1><p class="eml-lead">${esc(body)}</p><div class="eml-row">${action}</div></div></div>` });

export const notFoundPage = () => messagePage('This home is not here', 'It may have been rented, or the link may be old.');

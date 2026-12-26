// Server-rendered public pages (fast, indexable, no JavaScript needed). Only publicView() data reaches here.
// The look and the markup come from design/, shared with the static site.
import SITE from '../../site/site.config.json';
import * as F from '../../design/draw';
import * as D from '../../design/html';
import { homeLd, homeText, siteText } from '../../design/text';
import { DESIGN, LOGO } from './brand';
import type { SORTS } from './schemas';
import type { publicView } from './services/listings';

type Public = ReturnType<typeof publicView>;

const { esc } = D;
const page = (o: Omit<D.PageOptions, 'logo' | 'version'>) => D.page({ logo: LOGO, version: DESIGN, ...o });
const TYPES = SITE.categories.map((c): [string, string] => [c.slug, c.name]);
const SORT_NAMES: Record<(typeof SORTS)[number], string> = { new: 'Newest', space: 'Most space for the money', size: 'Largest', rent: 'Lowest rent', ready: 'Ready soonest', az: 'City, A to Z' };

/** `map` is there once Google's map is switched on: `view` when these homes go on it, `unplaced` how many more fit but have no place. */
export function browsePage(items: D.LiveHome[], cities: string[], q: Record<string, string>, hasMore: boolean, pageNo: number, baseUrl: string, map?: { view: boolean; unplaced: number }) {
  const configured = SITE.cities.map((c) => c.name);
  const known = new Set(configured.map((c) => c.toLowerCase()));
  const others = cities.filter((c) => !known.has(c.toLowerCase()));
  const city = [...configured, ...others].find((c) => c.toLowerCase() === q.city?.trim().toLowerCase()) ?? D.cap(q.city?.trim());
  const type = q.category && q.category !== 'residential' ? SITE.categories.find((c) => c.slug === q.category)?.name : undefined;
  const heading = `${type ?? 'Homes'}${q.box ? ' in this area' : city ? ` in ${city}` : ' from owners'}`;
  const n = items.length;
  const asked = pageNo > 1 || [q.q, q.city, q.category, q.bedrooms, q.max_rent, q.box].some((v) => v?.trim()); // else every home would show, so none is open
  const line = !n ? (asked ? 'Nothing fits all of that yet.' : 'Straight from their owners. No brokerage.') : map?.view && hasMore ? `The first ${n} homes, straight from their owners.` : hasMore || pageNo > 1 ? `Page ${pageNo}` : n === 1 ? '1 home, straight from its owner.' : `${n} homes, straight from their owners.`;
  const cards = items.map((i, x) => D.homeCard(D.liveCard(i, !!city), { level: 2, eager: x < 2 })).join('');
  const go = (change: Record<string, string>) => `/browse?${new URLSearchParams(Object.fromEntries(Object.entries({ ...q, ...change }).filter(([, v]) => v)))}`;
  const pager = pageNo > 1 || hasMore
    ? `<nav class="eml-row eml-under" aria-label="Pages">${pageNo > 1 ? D.button('Previous page', { href: go({ page: String(pageNo - 1) }), icon: 'left' }) : ''}${hasMore ? D.button('Next page', { href: go({ page: String(pageNo + 1) }) }) : ''}</nav>` : '';
  const sorts = n > 1 ? `<nav class="eml-pills" aria-label="Sort by">${Object.entries(SORT_NAMES).map(([k, name]) => D.button(k === 'az' && city ? 'Area, A to Z' : name, { href: go({ sort: k === 'new' ? '' : k, page: '' }), size: 'sm', attrs: (q.sort || 'new') === k ? 'aria-current="true"' : '' })).join('')}</nav>` : '';
  const onMap = !!map?.view;
  const views = map && (n || onMap) ? D.viewSwitch(go({ view: '', page: '' }), go({ view: 'map', page: '' }), onMap) : '';
  const seek = onMap ? `<button type="button" class="eml-btn eml-phone-only find" data-map-find aria-expanded="false">${D.icon('search')}<span>${esc([q.box ? 'This area' : (city ?? 'Any city'), type, q.bedrooms && `${q.bedrooms} BHK`, q.q].filter(Boolean).join(', '))}</span></button>` : '';
  const none = q.box
    ? D.empty(F.keyBoard(), 'Nothing is open here yet', 'Move the map or zoom out, and search that area.', D.button('Clear the search', { href: '/browse' }))
    : asked
    ? D.empty(F.keyBoard(), 'Try a wider search', 'Raise the rent a little, or look at every size. New homes appear here once we have read them.', D.button('Clear the search', { href: '/browse' }))
    : D.empty(F.keyBoard(), 'Nothing is open yet', 'New places appear here as soon as an owner lists one and we have read it.', `<div class="eml-row wide">${D.button('List your home', { href: '/app/', size: 'lg' })}${D.button('How it works for owners', { href: '/owners/', variant: 'plain', size: 'lg' })}</div>`);
  const rest = `${hasMore ? D.hint('The first 100 homes are here. Go closer and search that area to see the others.') : ''}${map?.unplaced ? `<p class="eml-hint">${map.unplaced === 1 ? '1 more home fits, but it is' : `${map.unplaced} more homes fit, but they are`} not on the map yet. ${D.link('See every home in the list', go({ view: '' }))}</p>` : ''}`;
  const nowhere = q.view && map && !onMap ? `<div class="eml-gap">${D.notice('These homes are not on the map yet', 'Their owners have not set a place. Here is the list.')}</div>` : '';
  return page({
    title: `${heading} · EaseMyLease`,
    description: 'Rental listings straight from owners, no brokerage.',
    canonical: `${baseUrl}/browse`,
    image: `${baseUrl}/icons/share.png`,
    current: 'homes',
    body: `<div class="eml-wrap">${onMap ? '<script>document.currentScript.parentNode.classList.add("eml-onmap")</script>' : ''}<div class="eml-intro"><h1 class="eml-title">${esc(heading)}</h1><p class="eml-lead" role="status">${esc(line)}</p></div>
${D.searchForm({ cities: [...configured, ...others], types: TYPES, values: { ...q, city } })}
<div class="eml-under">${onMap ? `<div class="eml-head" data-map-head>${seek}${views}${sorts}</div>${D.mapView(`${n ? D.homes(cards) : none}${rest}`, `/eml-map.js?v=${DESIGN}`)}`
    : n ? `${nowhere}<div class="eml-head">${views || D.unitKey()}${sorts}</div><section aria-label="Homes">${D.homes(cards)}</section>${pager}${views && `<div class="eml-under">${D.unitKey()}</div>`}` : none}</div></div>
${D.keptHomes()}`,
  });
}

const PREVIEW_NOTE: Record<string, string> = {
  draft: 'a draft', submitted: 'waiting for review', rejected: 'sent back for changes', paused: 'paused', rented: 'marked rented', archived: 'archived', published: 'live',
};

/** `canAsk`: tenants can ask for a visit, or for the home, in the app. */
function viewOf(l: Public, open: boolean, canAsk: boolean): D.HomeView {
  const { city, locality, society } = l.location;
  const amenities = l.amenities as { unit?: string[]; society?: string[] };
  const where = [locality, city].filter(Boolean).join(', ');
  return {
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
    phone: l.contact.phone, portals: (l.portalLinks as { platform: string; url: string }[]).map((p) => ({ name: D.PORTALS[p.platform] ?? 'another site', url: p.url })),
    open, state: open ? undefined : 'Not live',
    ask: canAsk && l.category === 'residential' ? `/app/#/rent/${l.slug}` : undefined,
  };
}

/** `previewStatus` is set only on the owner's private preview; `edited` when it shows a change that tenants do not see yet. */
export function listingPage(l: Public, baseUrl: string, previewStatus?: string, edited = false, canAsk = false, mapsKey?: string) {
  const open = !previewStatus || previewStatus === 'published';
  const { city, locality } = l.location;
  const url = `/l/${l.slug}`;
  // Same-site path written by the importer; anything else is ignored.
  const sitePage = /^\/[a-z0-9-]+\/$/.test(String(l.sitePage ?? '')) ? String(l.sitePage) : '';
  const notice = previewStatus
    ? D.notice('Private preview', `${edited ? 'This is the changed version of a' : 'This'} listing${edited ? ' that' : ''} is ${PREVIEW_NOTE[previewStatus] ?? previewStatus}. ${previewStatus !== 'published' ? 'Only you and the reviewer can see this page.' : edited ? 'Tenants see the earlier one until we have read it.' : 'Tenants see this same page.'}`, '', D.button('My homes', { href: '/app/', size: 'sm' }))
    : '';
  const home = viewOf(l, open, canAsk);
  const rent = (l.rental as Record<string, any>).expectedRent as number | undefined;
  return page({
    title: `${l.title} · EaseMyLease`,
    description: l.summary ?? '',
    canonical: `${baseUrl}${url}`,
    image: l.photos[0] ? new URL(l.photos[0].url, baseUrl).href : undefined,
    noindex: !!previewStatus,
    ...(previewStatus ? {} : {
      copy: `${url}.md`,
      jsonLd: homeLd(home, { url: `${baseUrl}${url}`, type: ['commercial', 'plot-land'].includes(l.category) ? 'Place' : undefined, address: { addressLocality: city ?? undefined, streetAddress: locality ?? undefined }, posted: l.publishedAt }),
    }),
    dock: open && home.phone && rent != null ? D.callBar(D.monthlyOf(l.rental), home.phone, !!home.ask) : '',
    body: D.homeBody({
      ...home,
      map: mapsKey && l.location.pin ? D.placeMap(l.location.pin, l.location.society || l.title, mapsKey) : undefined,
      after: sitePage ? `<p>${D.button('Society guide, charges and contacts', { href: sitePage })}</p>` : '',
      notice,
      saveAs: previewStatus ? undefined : { url, slug: l.slug, photo: l.photos[0]?.url ?? null, name: l.title, detail: [locality, city].filter(Boolean).join(', '), rent: rent ?? null },
    }),
  });
}

/** The same page in plain text, for AI apps. */
export const listingText = (l: Public, baseUrl: string, canAsk = false) => homeText(viewOf(l, true, canAsk), `${baseUrl}/l/${l.slug}`);
export { siteText };

export const messagePage = (title: string, body: string, action = D.button('See open homes', { href: '/browse', variant: 'primary', size: 'lg' }), art = F.door('shut')) =>
  page({ title: `${title} · EaseMyLease`, noindex: true, body: D.message(title, body, action, art) });

export const notFoundPage = () => messagePage('This home is not here', 'It may have been rented, or the link may be old.', undefined, F.plot());

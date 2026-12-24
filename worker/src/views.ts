// Server-rendered public pages (fast, indexable, no JavaScript needed). Only publicView() data reaches here.
import { ICON_LINKS, LOGO } from './brand';
import type { publicView } from './services/listings';
import { esc, inr } from './util';

type Public = ReturnType<typeof publicView>;
interface Card { slug: string; title: string; locality: string | null; city: string | null; bedrooms: number | null; rent: number | null; furnishing: string | null; cover: string | null }

const shell = (title: string, body: string, desc = '', baseUrl = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(baseUrl)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/app/eml.css">${ICON_LINKS}</head><body>
<header class="top"><a class="brand" href="/" aria-label="EaseMyLease home">${LOGO}</a><nav><a href="/browse">Browse</a><a href="/app/">List your property</a></nav></header>
${body}
<footer class="foot">Owner-run listings. EaseMyLease does not take brokerage or handle rent. <a href="/app/">Owner sign-in</a> · <a href="/privacy/">Privacy</a></footer></body></html>`;

export function browsePage(items: Card[], q: Record<string, string>, hasMore: boolean, page: number, baseUrl: string) {
  const f = (name: string, label: string, type = 'text') => `<label>${label}<input name="${name}" type="${type}" value="${esc(q[name] ?? '')}"></label>`;
  const cards = items.length
    ? items.map((i) => `<a class="lcard" href="/l/${esc(i.slug)}">${i.cover ? `<img loading="lazy" src="${esc(i.cover)}" alt="">` : '<div class="noimg"></div>'}
      <div class="lbody"><b>${inr(i.rent)}<small>/month</small></b><span>${esc([i.bedrooms != null ? `${i.bedrooms} BHK` : '', i.furnishing].filter(Boolean).join(' · '))}</span>
      <h3>${esc(i.title)}</h3><span class="muted">${esc([i.locality, i.city].filter(Boolean).join(', '))}</span></div></a>`).join('')
    : '<p class="muted empty">No live listings match yet. New listings appear here after review.</p>';
  const next = new URLSearchParams({ ...q, page: String(page + 1) }).toString();
  return shell('Rentals by owners · EaseMyLease', `<main class="wrap"><h1>Homes from owners</h1>
<form class="filters" method="get" action="/browse">${f('city', 'City')}${f('q', 'Society or area')}${f('bedrooms', 'BHK', 'number')}${f('max_rent', 'Max rent', 'number')}<button class="btn primary">Search</button></form>
<div class="grid">${cards}</div>${hasMore ? `<p><a class="btn" href="/browse?${esc(next)}">More</a></p>` : ''}</main>`, 'Rental listings straight from owners, no brokerage.', baseUrl + '/browse');
}

const yesNo = (v: unknown, yes: string, no: string) => (v === true ? yes : v === false ? no : null);
const list = (items: unknown[]) => `<ul class="chips">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const table = (rows: [string, unknown][]) => {
  const filled = rows.filter(([, v]) => v !== null && v !== undefined && v !== '');
  return filled.length ? `<dl>${filled.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '';
};
const PORTAL: Record<string, string> = { '99acres': '99acres', magicbricks: 'MagicBricks', nobroker: 'NoBroker', housing: 'Housing.com', facebook: 'Facebook' };
const PREVIEW_NOTE: Record<string, string> = {
  draft: 'a draft', submitted: 'waiting for review', rejected: 'sent back for changes', paused: 'paused', rented: 'marked rented', archived: 'archived', published: 'live',
};

/** `previewStatus` is set only on the owner's private preview. */
export function listingPage(l: Public, baseUrl: string, previewStatus?: string) {
  const r = l.rental as Record<string, any>;
  const u = l.unit as Record<string, any>;
  const project = (l.project ?? {}) as Record<string, any>;
  const sqft = (n: number | null | undefined) => (n ? `${Math.round(n).toLocaleString('en-IN')} sq ft` : null);
  const months = (n: number | null | undefined) => (n == null ? null : n === 0 ? 'None' : `${n} month${n === 1 ? '' : 's'}`);
  const key = table([
    ['Home', u.configuration],
    ['Carpet area', sqft(u.carpetAreaSqft)],
    ['Furnishing', u.furnishing],
    ['Floor', u.floor == null ? null : u.totalFloors ? `${u.floor} of ${u.totalFloors}` : u.floor],
    ['Deposit', r.securityDeposit != null ? inr(r.securityDeposit) : null],
    ['Maintenance', r.maintenanceIncluded ? 'Included in rent' : r.maintenanceMonthly != null ? `${inr(r.maintenanceMonthly)}/month` : null],
    ['Available from', r.availableFrom],
    ['Lease', months(r.leaseTermMonths)],
  ]);
  const home = table([
    ['Bathrooms', u.bathrooms],
    ['Balconies', u.balconies],
    ['Carpet area with balconies', sqft(u.carpetWithBalconiesSqft)],
    ['Super built-up area', sqft(u.superBuiltUpAreaSqft)],
    ['Flooring', u.flooring],
    ['View', u.view],
    ['Covered parking', u.parking?.covered],
    ['Power backup', u.powerBackup],
    ['Water', u.waterSupply],
  ]);
  const terms = table([
    ['Rent', yesNo(r.negotiable, 'Negotiable', 'Fixed')],
    ['Lock-in', months(r.lockInMonths)],
    ['Notice', months(r.noticeMonths)],
    ['Yearly increase', r.annualEscalationPercent != null ? `${r.annualEscalationPercent}%` : null],
    ['Preferred tenants', r.preferredTenants?.join(', ')],
    ['Pets', yesNo(r.petsAllowed, 'Allowed', 'Not allowed')],
    ['Non-veg cooking', yesNo(r.nonVegAllowed, 'Allowed', 'Not allowed')],
    ['Brokerage', r.brokerage],
  ]);
  const society = table([
    ['Developer', project.developer],
    ['RERA number', project.reraNumber],
    ['Towers', project.towers],
    ['Homes', project.totalUnits],
  ]);
  const unitAmenities = (l.amenities as any).unit ?? [];
  const societyAmenities = (l.amenities as any).society ?? [];
  const where = [l.location.society, l.location.locality, l.location.city].filter(Boolean).join(', ');
  const portals = (l.portalLinks as any[]).map((p) => `<a class="btn" rel="noopener" href="${esc(p.url)}">${esc(PORTAL[p.platform] ?? 'Another site')}</a>`).join('');
  const lead = l.photos.length >= 5 ? 5 : l.photos.length >= 3 ? 3 : 2;
  const img = (p: Public['photos'][number], eager = false) => `<img ${eager ? '' : 'loading="lazy" '}src="${esc(p.url)}" alt="${esc(p.alt ?? p.room ?? l.title)}">`;
  const more = l.photos.slice(lead);
  const nearby = (l.nearby as any[]).map((n): [string, string] => [n.name, [n.distanceKm != null ? `${n.distanceKm} km` : '', n.travelMinutes != null ? `${n.travelMinutes} min` : ''].filter(Boolean).join(', ')]);
  // Same-site path written by the importer; anything else is ignored.
  const sitePage = /^\/[a-z0-9-]+\/$/.test(String(l.sitePage ?? '')) ? String(l.sitePage) : '';
  const body = `<main class="wrap listing">
${previewStatus ? `<p class="notice">Private preview. This listing is ${esc(PREVIEW_NOTE[previewStatus] ?? previewStatus)}. ${previewStatus === 'published' ? 'Tenants see this same page.' : 'Only you and the admin can see this page.'} <a href="/app/">Back to my listings</a></p>` : ''}
<div class="gallery g${lead === 2 ? Math.max(1, l.photos.length) : lead}">${l.photos.slice(0, lead).map((p, i) => img(p, i === 0)).join('')}</div>
<div class="cols"><article>
<p class="eyebrow">${esc(where)}</p><h1>${esc(l.title)}</h1>
${l.summary ? `<p class="lead">${esc(l.summary)}</p>` : ''}
${l.description ? l.description.split(/\n{2,}/).map((p: string) => `<p>${esc(p)}</p>`).join('') : ''}
${l.highlights.length ? list(l.highlights) : ''}
${home ? `<h2>The home</h2>${home}` : ''}
${u.furnishingItems?.length ? `<h2>What is included</h2>${list(u.furnishingItems)}` : ''}
${unitAmenities.length ? `<h2>Fittings</h2>${list(unitAmenities)}` : ''}
${terms ? `<h2>Rent terms</h2>${terms}` : ''}
${more.length ? `<h2>More photos</h2><div class="more-photos">${more.map((p) => `<figure>${img(p)}${p.alt ? `<figcaption>${esc(p.alt)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
${(l.videos as any[]).length ? `<h2>Videos</h2>${(l.videos as any[]).map((v) => `<div class="video"><iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${esc(v.youtubeId)}" title="${esc(v.title ?? 'Walkthrough')}" allowfullscreen></iframe></div>`).join('')}` : ''}
${societyAmenities.length || society ? `<h2>${esc(l.location.society ?? 'The society')}</h2>${society}${societyAmenities.length ? list(societyAmenities) : ''}` : ''}
${nearby.length ? `<h2>Nearby</h2>${table(nearby)}` : ''}
${sitePage ? `<p><a class="btn" href="${esc(sitePage)}">Society guide, charges and contacts</a></p>` : ''}
</article><aside class="card"><div class="price">${inr(r.expectedRent)}<small>/month</small></div>
${key}
${l.contact.phone ? `<a class="btn primary wide" href="tel:${esc(l.contact.phone)}">Call ${esc(l.contact.name ?? 'owner')}</a>` : ''}
${portals ? `<p class="muted">Also listed on</p><div class="row">${portals}</div>` : ''}
${!l.contact.phone && !portals ? '<p class="muted">Contact details are shared by the owner on request.</p>' : ''}
</aside></div></main>`;
  return shell(`${l.title} · EaseMyLease`, body, l.summary ?? '', `${baseUrl}/l/${l.slug}`);
}

export const notFoundPage = () => shell('Not found · EaseMyLease', '<main class="wrap"><h1>Not found</h1><p><a href="/browse">Browse listings</a></p></main>');

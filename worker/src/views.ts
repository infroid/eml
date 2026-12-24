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
<footer class="foot">Owner-run listings. EaseMyLease does not take brokerage or handle rent. <a href="/app/">Owner sign-in</a></footer></body></html>`;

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

export function listingPage(l: Public, baseUrl: string) {
  const r = l.rental as Record<string, any>;
  const u = l.unit as Record<string, any>;
  const facts = [
    u.configuration && ['Home', u.configuration],
    u.carpetAreaSqft && ['Carpet area', `${u.carpetAreaSqft} sq ft`],
    u.furnishing && ['Furnishing', u.furnishing],
    u.floor != null && ['Floor', u.totalFloors ? `${u.floor} of ${u.totalFloors}` : u.floor],
    r.securityDeposit != null && ['Deposit', inr(r.securityDeposit)],
    r.availableFrom && ['Available from', r.availableFrom],
    r.leaseTermMonths && ['Lease', `${r.leaseTermMonths} months`],
  ].filter(Boolean) as [string, string][];
  const amen = [...((l.amenities as any).unit ?? []), ...((l.amenities as any).society ?? [])];
  const video = (l.videos as any[])[0];
  const where = [l.location.society, l.location.locality, l.location.city].filter(Boolean).join(', ');
  const portals = (l.portalLinks as any[]).map((p) => `<a class="btn" rel="noopener" href="${esc(p.url)}">${esc(p.platform)}</a>`).join('');
  const body = `<main class="wrap listing">
<div class="gallery g${l.photos.length >= 5 ? 5 : l.photos.length >= 3 ? 3 : Math.max(1, l.photos.length)}">${l.photos.slice(0, l.photos.length >= 5 ? 5 : l.photos.length >= 3 ? 3 : 2).map((p, i) => `<img ${i ? 'loading="lazy"' : ''} src="${esc(p.url)}" alt="${esc(p.alt ?? p.room ?? l.title)}">`).join('')}</div>
<div class="cols"><article>
<p class="eyebrow">${esc(where)}</p><h1>${esc(l.title)}</h1>
${l.summary ? `<p class="lead">${esc(l.summary)}</p>` : ''}
${l.description ? l.description.split(/\n{2,}/).map((p: string) => `<p>${esc(p)}</p>`).join('') : ''}
${l.highlights.length ? `<ul class="chips">${(l.highlights as string[]).map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
${video ? `<h2>Walkthrough</h2><div class="video"><iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${esc(video.youtubeId)}" title="${esc(video.title ?? 'Walkthrough')}" allowfullscreen></iframe></div>` : ''}
${amen.length ? `<h2>Amenities</h2><ul class="chips">${amen.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
</article><aside class="card"><div class="price">${inr(r.expectedRent)}<small>/month</small></div>
<dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${l.contact.phone ? `<a class="btn primary wide" href="tel:${esc(l.contact.phone)}">Call ${esc(l.contact.name ?? 'owner')}</a>` : ''}
${portals ? `<p class="muted">Also listed on</p><div class="row">${portals}</div>` : ''}
${!l.contact.phone && !portals ? '<p class="muted">Contact details are shared by the owner on request.</p>' : ''}
</aside></div></main>`;
  return shell(`${l.title} · EaseMyLease`, body, l.summary ?? '', `${baseUrl}/l/${l.slug}`);
}

export const notFoundPage = () => shell('Not found · EaseMyLease', '<main class="wrap"><h1>Not found</h1><p><a href="/browse">Browse listings</a></p></main>');

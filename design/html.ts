// HTML building blocks of the design system, shared by the static site (site/build.mjs, run by Node), the listing pages
// (worker/src/views.ts) and the small page script (design/page.ts). The owner app has the same parts as Preact components
// in web/src/ui.tsx. Only erasable TypeScript here: Node runs this file as it is.
import { ICONS } from './icons.ts';

export type Row = [string, unknown];
export interface Raw { html: string }
export interface Photo { src: string; alt: string }
export interface RoomPhoto extends Photo { room?: string | null }
export interface Card { url: string; photo: string | null; alt?: string | null; name: string; detail: string; rent: number | null; slug?: string; badge?: string; shape?: string; save?: boolean }

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const has = (v: unknown) => v !== null && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length);
export const inr = (n: number | null | undefined) => (n == null ? '' : '₹' + new Intl.NumberFormat('en-IN').format(n));
export const sqft = (n: number | null | undefined) => (n ? `${Math.round(n).toLocaleString('en-IN')} sq ft` : null);
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const months = (n: number | null | undefined) => (n == null ? null : n === 0 ? 'None' : plural(n, 'month'));
export const cap = (s: unknown) => (has(s) ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');
/** 2027-01-05 as 5 January 2027. */
export const longDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const readyFrom = (d: string | null | undefined, today = new Date().toISOString().slice(0, 10)) => (!d ? null : d <= today ? 'Now' : longDate(d));
const cx = (...a: unknown[]) => a.filter(Boolean).join(' ');
const text = (v: unknown) => (typeof v === 'object' && v !== null && 'html' in v ? (v as Raw).html : esc(v));

export const PORTALS: Record<string, string> = { '99acres': '99acres', magicbricks: 'MagicBricks', nobroker: 'NoBroker', housing: 'Housing.com', facebook: 'Facebook', 'facebook-marketplace': 'Facebook', 'facebook-groups': 'Facebook groups', mygate: 'MyGate' };
const TENANTS: Record<string, string> = { family: 'Families', 'bachelor-male': 'Bachelors (men)', 'bachelor-female': 'Bachelors (women)', 'company-lease': 'Company lease', any: 'Anyone' };
const POWER: Record<string, string> = { none: 'None', 'lifts-and-common': 'Lifts and common areas', partial: 'Inverter in the home, generator for the lifts', full: 'Full' };
const BROKERAGE: Record<string, string> = { none: 'None', 'one-month': 'One month of rent', 'fifteen-days': '15 days of rent', negotiable: 'To be discussed' };
const yesNo = (v: unknown, yes: string, no: string) => (v === true ? yes : v === false ? no : null);

// ---------- small parts ----------
export const icon = (name: string, size = 20) =>
  `<svg class="eml-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;

export interface ButtonOptions { href?: string; variant?: 'primary' | 'plain' | 'danger'; size?: 'sm' | 'lg'; icon?: string; wide?: boolean; attrs?: string }
export function button(label: string, o: ButtonOptions = {}) {
  const cls = cx('eml-btn', o.variant && `eml-btn-${o.variant}`, o.size && `eml-btn-${o.size}`, o.wide && 'eml-btn-wide');
  const inner = `${o.icon ? icon(o.icon) : ''}<span>${esc(label)}</span>`;
  const attrs = o.attrs ? ' ' + o.attrs : '';
  return o.href ? `<a class="${cls}" href="${esc(o.href)}"${attrs}>${inner}</a>` : `<button class="${cls}"${attrs || ' type="button"'}>${inner}</button>`;
}
export function facts(rows: Row[], cls = '') {
  const filled = rows.filter(([, v]) => has(v));
  return filled.length ? `<dl class="${cx('eml-facts', cls)}">${filled.map(([k, v]) => `<div><dt>${text(k)}</dt><dd>${text(v)}</dd></div>`).join('')}</dl>` : '';
}
export const items = (list: unknown[], long = false) => (list.length ? `<ul class="${cx('eml-items', long && 'long')}">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
export const hint = (s: string) => `<p class="eml-hint">${esc(s)}</p>`;
export const link = (label: string, href: string, attrs = '') => `<a class="eml-link" href="${esc(href)}"${attrs ? ' ' + attrs : ''}>${esc(label)}</a>`;
export const badge = (label: string, tone = '') => `<span class="${cx('eml-badge', tone)}">${esc(label)}</span>`;
export const empty = (title: string, body: string, action = '') =>
  `<div class="eml-empty"><h2 class="eml-heading">${esc(title)}</h2><p class="eml-copy eml-soft">${esc(body)}</p>${action}</div>`;
export const more = (title: string, inner: string, open = false) =>
  inner ? `<details class="eml-more"${open ? ' open' : ''}><summary>${esc(title)}${icon('down')}</summary><div>${inner}</div></details>` : '';
export const notice = (title: string, body: string, tone = '', action = '') =>
  `<div class="${cx('eml-notice', tone)}" role="status">${icon(tone === 'attention' ? 'clock' : 'info', 22)}<div><b>${esc(title)}</b><p>${esc(body)}</p></div>${action ? `<div class="act">${action}</div>` : ''}</div>`;
/** Dark closing panel. `mark` is the symbol from brand/. */
export const band = (mark: string, title: string, body: string, action: string) =>
  `<section class="eml-band">${mark}<h2 class="eml-heading">${esc(title)}</h2><p>${esc(body)}</p>${action}</section>`;

// ---------- homes ----------
const saveData = (h: Card) => esc(JSON.stringify({ slug: h.slug, url: h.url, name: h.name, detail: h.detail, photo: h.photo }));
/** Marks which home a card shows, so page.ts can match it with the live listings. A badge means it is not open. */
const which = (h: Card) => (h.slug ? ` data-${h.badge ? 'closed' : 'slug'}="${esc(h.slug)}"` : '');
const save = (h: Card) =>
  h.save === false ? '' : `<button type="button" class="eml-iconbtn eml-save" aria-pressed="false" aria-label="Save ${esc(h.name)}" data-save="${saveData(h)}" hidden>${icon('heart')}</button>`;
const photoBox = (h: Card, eager: boolean) => `<div class="eml-photo">${h.photo ? `<img src="${esc(h.photo)}" alt="${esc(h.alt)}" loading="${eager ? 'eager' : 'lazy'}">` : icon('home', 40)}</div>`;
const rentLine = (h: Card) => (h.rent == null ? 'Rent on request' : `${inr(h.rent)} a month`);

export function homeCard(h: Card, { level = 3, eager = false } = {}) {
  return `<article class="${cx('eml-home', h.shape)}"${which(h)}><a href="${esc(h.url)}">${photoBox(h, eager)}<h${level} class="eml-subheading">${esc(h.name)}</h${level}><p class="eml-soft">${esc(h.detail)}</p>${h.badge ? '' : `<p class="rent">${rentLine(h)}</p>`}</a>${h.badge ? badge(h.badge) : save(h)}</article>`;
}
export function photoHero(h: Card) {
  return `<article class="eml-hero"${which(h)}><a href="${esc(h.url)}">${photoBox(h, true)}<div class="info"><h2 class="eml-subheading">${esc(h.name)}</h2><p class="eml-soft">${esc(h.detail)}</p><p class="rent">${h.badge ? esc(h.badge) : rentLine(h)}</p></div></a>${h.badge ? '' : save(h)}</article>`;
}

// ---------- search ----------
export interface Search { city?: string; category?: string; bedrooms?: string; max_rent?: string; q?: string }
const RENTS = [15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000];
const BHK = ['1', '2', '3', '4', '5'];
type Option = [string, string];
function select(id: string, name: string, label: string, options: Option[], value = '') {
  const known = !value || options.some(([v]) => v.toLowerCase() === value.toLowerCase());
  const all = known ? options : [...options, [value, value] as Option]; // a value from a shared link stays selected
  return `<div class="eml-field"><label for="${id}">${label}</label><span class="eml-control"><select class="eml-input" id="${id}" name="${name}">${all
    .map(([v, l]) => `<option value="${esc(v)}"${v.toLowerCase() === value.toLowerCase() ? ' selected' : ''}>${esc(l)}</option>`)
    .join('')}</select><span class="eml-suffix">${icon('down', 18)}</span></span></div>`;
}
/** A plain GET form to /browse, so it works without JavaScript. */
export function searchForm(o: { cities: string[]; types: Option[]; values?: Search; bar?: boolean }) {
  const v = o.values ?? {};
  const rents: Option[] = [['', 'Any rent'], ...RENTS.map((n): Option => [String(n), `Up to ${inr(n)}`])];
  if (v.max_rent && !rents.some(([x]) => x === v.max_rent)) rents.push([v.max_rent, `Up to ${inr(Number(v.max_rent))}`]);
  const city = select('s-city', 'city', 'City', [['', 'Any city'], ...o.cities.map((c): Option => [c, c])], v.city);
  const type = select('s-type', 'category', 'Type', [['', 'Any type'], ...o.types], v.category);
  const size = select('s-size', 'bedrooms', 'Size', [['', 'Any size'], ...BHK.map((n): Option => [n, `${n} BHK`])], v.bedrooms);
  const rent = select('s-rent', 'max_rent', 'Rent', rents, v.max_rent);
  const go = button('Search', { variant: 'primary', size: 'lg', icon: 'search', attrs: 'type="submit"' });
  return o.bar
    ? `<form class="eml-search bar" role="search" action="/browse" method="get"><div class="eml-field area"><label for="s-q">Area or society</label><span class="eml-control"><input class="eml-input" id="s-q" name="q" type="search" value="${esc(v.q)}" placeholder="Hinjewadi" autocomplete="off"></span></div>${city}${type}${size}${rent}${go}</form>`
    : `<form class="eml-search" role="search" action="/browse" method="get"><div class="two">${city}${type}</div><div class="two">${size}${rent}</div>${go}</form>`;
}

// ---------- one home ----------
/** The rooms a photo can show, in the words tenants and owners read. */
export const ROOMS: Record<string, string> = { living: 'Living room', bedroom: 'Bedroom', kitchen: 'Kitchen', bathroom: 'Bathroom', balcony: 'Balcony', view: 'View', entry: 'Entry', other: 'Other' };
export const roomName = (room?: string | null) => (room && room !== 'other' ? (ROOMS[room] ?? cap(room)) : undefined);

/** The cover stays first; then one photo of each room, so the first eight show the whole home; then the rest in order. */
export function arrange(photos: RoomPhoto[]): Photo[] {
  const [cover, ...rest] = photos;
  if (!cover) return [];
  const first: RoomPhoto[] = [];
  for (const room of ['living', 'balcony', 'bedroom', 'kitchen', 'bathroom', 'view'])
    if (cover.room !== room) first.push(...rest.filter((p) => p.room === room).slice(0, 1));
  return [cover, ...first, ...rest.filter((p) => !first.includes(p))].map(({ src, alt }) => ({ src, alt }));
}
/** The first eight photos beside the main one; every photo opens in the viewer. */
export function gallery(photos: Photo[]) {
  if (!photos.length) return '';
  const n = photos.length;
  const extra = n - 8;
  return `<div class="eml-gallery${n === 1 ? ' one' : ''}" data-gallery="${esc(JSON.stringify(photos))}"><div class="eml-photo main"><img src="${esc(photos[0].src)}" alt="${esc(photos[0].alt)}" fetchpriority="high"><button type="button" class="count" data-open hidden>${icon('photo', 18)}<span>${esc(photos[0].alt)}, 1 of ${n}</span></button></div>${n > 1
    ? `<div class="thumbs">${photos.slice(0, 8).map((p, i) => `<a href="${esc(p.src)}" data-show="${i}"${i === 7 && extra > 0 ? ' data-open' : ''}${i === 0 ? ' aria-current="true"' : ''} aria-label="${i === 7 && extra > 0 ? `See all ${n} photos` : `Show photo: ${esc(p.alt)}`}"><img src="${esc(p.src)}" alt="" loading="lazy">${i === 7 && extra > 0 ? `<span>+${extra}</span>` : ''}</a>`).join('')}</div>`
    : ''}</div>${extra > 0 ? `<noscript><p class="eml-copy">More photos: ${photos.slice(8).map((p) => link(p.alt || 'Photo', p.src)).join(', ')}</p></noscript>` : ''}`;
}
/** A YouTube video that loads only when it is played. */
export const video = (v: { youtubeId: string; title?: string | null }) =>
  `<a class="eml-video" href="https://youtu.be/${esc(v.youtubeId)}" rel="noopener" data-video="${esc(v.youtubeId)}"><img src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/hqdefault.jpg" alt="" loading="lazy"><span class="play">${icon('play', 28)}</span><span class="cap">${esc(v.title ?? 'Video tour')}</span></a>`;

/** What both kinds of home page show: a property from this repository, or a listing made in the owner app. */
export interface HomeView {
  title: string; lead: string; about?: string; back: { label: string; href: string };
  photos: Photo[]; videos: { youtubeId: string; title?: string | null }[];
  unit: Record<string, any>; rental: Record<string, any>; project: Record<string, any>;
  /** Short names of what comes with the home. */ inside: string[];
  society: { name?: string | null; amenities: string[]; note?: string };
  nearby: { name: string; travelMinutes?: number | null; distanceKm?: number | null }[]; nearbyNote?: string;
  highlights?: string[]; folds?: string; after?: string; notice?: string;
  phone?: string | null; portals: { name: string; url: string }[];
  /** false: rented, paused or a preview of something not live. */ open: boolean; state?: string; saveAs?: Card;
}
export function homeBody(h: HomeView) {
  const u = h.unit, r = h.rental, p = h.project;
  const note = r.maintenanceIncluded ? 'a month, maintenance included' : has(r.maintenanceMonthly) ? `a month, and ${inr(r.maintenanceMonthly)} maintenance` : 'a month';
  const terms = facts([
    ['Deposit', inr(r.securityDeposit)],
    ['Ready', h.open ? readyFrom(r.availableFrom) : null],
    ['Lease', months(r.leaseTermMonths)],
    ['Lock-in', months(r.lockInMonths)],
    ['Notice', months(r.noticeMonths)],
    ['Suits', (r.preferredTenants ?? []).map((t: string) => TENANTS[t] ?? t).join(', ')],
    ['Pets', yesNo(r.petsAllowed, 'Welcome', 'Not allowed')],
    ['Rent can be discussed', yesNo(r.negotiable, 'Yes', 'No')],
  ]);
  const call = h.phone ? button('Call the owner', { href: `tel:${h.phone.replace(/[^\d+]/g, '')}`, variant: h.open ? 'primary' : undefined, size: 'lg', wide: true, icon: 'phone' }) : '';
  const also = h.portals.map((x) => link(x.name, x.url, 'rel="noopener"'));
  const portals = also.length ? `<p class="also eml-small eml-soft">${h.phone ? 'Also on' : 'Reach the owner on'} ${also.length > 1 ? `${also.slice(0, -1).join(', ')} and ${also.at(-1)}` : also[0]}</p>` : '';
  const saveBtn = h.saveAs ? `<button type="button" class="eml-btn eml-btn-lg eml-btn-wide" aria-pressed="false" data-save="${saveData(h.saveAs)}" hidden>${icon('heart')}<span>Save</span></button>` : '';
  const panel = `<aside class="eml-stick side"><div class="eml-rent" role="group" aria-label="Rent and contact">${h.state ? badge(h.state) : ''}<span class="eml-price">${r.expectedRent == null ? 'On request' : inr(r.expectedRent)}</span><p>${r.expectedRent == null ? 'Ask the owner about the rent' : note}</p>${terms}<div class="actions">${call}${h.open ? saveBtn : button('See open homes', { href: '/browse', size: 'lg', wide: true })}</div>${portals}${!h.phone && !also.length ? '<p class="also eml-small eml-soft">The owner has not added a way to reach them yet.</p>' : ''}</div></aside>`;
  const home = facts([
    ['Home', u.configuration],
    // One carpet figure only: the one with balconies when we have it.
    has(u.carpetWithBalconiesSqft) ? ['Carpet with balconies', sqft(u.carpetWithBalconiesSqft)] : ['Carpet area', sqft(u.carpetAreaSqft)],
    ['Super built-up area', sqft(u.superBuiltUpAreaSqft)],
    ['Bathrooms', u.bathrooms],
    ['Balconies', u.balconies],
    ['Floor', u.floor == null ? null : u.totalFloors ? `${u.floor} of ${u.totalFloors}` : u.floor],
    ['Furnishing', cap(u.furnishing)],
    ['Covered parking', u.parking?.covered],
    ['Non-veg cooking', yesNo(r.nonVegAllowed, 'Allowed', 'Not allowed')],
    ['Brokerage', BROKERAGE[r.brokerage] ?? r.brokerage],
  ]);
  const rest = facts([
    ['Tower', u.tower], ['Facing', cap(u.facing)], ['View', u.view], ['Flooring', u.flooring],
    ['Power backup', POWER[u.powerBackup] ?? u.powerBackup], ['Water', u.waterSupply],
    ['Yearly increase', r.annualEscalationPercent != null ? `${r.annualEscalationPercent}%` : null],
  ]);
  const society = facts([['Homes', p.totalUnits], ['Towers', p.towers], ['Land', has(p.landAreaAcres) ? `${p.landAreaAcres} acres` : null], ['Built by', p.developer], ['RERA number', p.reraNumber]]) + items(h.society.amenities) + (h.society.note ? hint(h.society.note) : '');
  const near = facts(h.nearby.map((n): Row => [n.name, [has(n.travelMinutes) ? `${n.travelMinutes} min` : '', has(n.distanceKm) ? `${n.distanceKm} km` : ''].filter(Boolean).join(', ')])) + (h.nearbyNote && h.nearby.length ? hint(h.nearbyNote) : '');
  const folds = more(h.society.name && h.society.name !== h.title ? h.society.name : 'The society', society, true) + more('How far things are', near) + (h.folds ?? '') + more('More about the home', rest);
  const part = (title: string, inner: string) => (inner ? `<section><h2 class="eml-heading">${esc(title)}</h2>${inner}</section>` : '');
  return `<section class="eml-wrap">${h.notice ?? ''}<a class="eml-link eml-back" href="${esc(h.back.href)}">${esc(h.back.label)}</a>
<div class="eml-split s75 eml-title"><h1 class="eml-display">${esc(h.title)}</h1><p class="eml-lead">${esc(h.lead)}</p></div>
${gallery(h.photos)}</section>
<div class="eml-wrap eml-section"><div class="eml-split s75 eml-home-page">${panel}
<div class="eml-stack parts">
${part('The home', (h.about ? `<div class="eml-stack tight eml-copy about">${h.about.split(/\n{2,}/).map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : '') + home)}
${part('What stays in it', items(h.inside))}
${part('Worth knowing first', items(h.highlights ?? [], true))}
${part(h.videos.length > 1 ? 'Videos' : 'Video tour', h.videos.map(video).join(''))}
${part('Good to know', folds ? `<div>${folds}</div>` : '')}
${h.after ?? ''}
</div></div></div>`;
}
/** Phones only: the rent and the call button stay in reach. */
export const callBar = (rent: number | null | undefined, phone: string) =>
  `<div class="eml-callbar eml-phone-only"><span><b>${inr(rent)}</b><span class="eml-small eml-soft">a month</span></span>${button('Call the owner', { href: `tel:${phone.replace(/[^\d+]/g, '')}`, variant: 'primary', icon: 'phone' })}</div>`;

// ---------- the page around it ----------
export interface PageOptions {
  title: string; description?: string; canonical?: string; image?: string; body: string; current?: 'homes' | 'list'; dock?: string;
  /** Path back to the site root: '/', or '../' on the static site so it also works from a sub-path. */ up?: string;
  logo: string; version: string; jsonLd?: unknown; noindex?: boolean; bare?: boolean;
}
export const FONTS = 'https://fonts.googleapis.com/css2?family=Wix+Madefor+Display:wght@400..600&family=Wix+Madefor+Text:wght@400..600&display=swap';
/** Keep in step with web/index.html. */
export const headLinks = (up = '/') =>
  `<meta name="theme-color" content="#fbfcfb" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#141a17" media="(prefers-color-scheme: dark)"><link rel="icon" href="${up}icons/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" href="${up}icons/favicon.svg" type="image/svg+xml" sizes="any"><link rel="apple-touch-icon" href="${up}icons/apple-touch-icon.png" sizes="180x180"><link rel="manifest" href="${up}icons/site.webmanifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${esc(FONTS)}">`;

export function page(o: PageOptions) {
  const up = o.up ?? '/';
  const meta = [
    o.description && `<meta name="description" content="${esc(o.description)}"><meta property="og:description" content="${esc(o.description)}">`,
    o.canonical && `<link rel="canonical" href="${esc(o.canonical)}"><meta property="og:url" content="${esc(o.canonical)}">`,
    o.image && `<meta property="og:image" content="${esc(o.image)}"><meta name="twitter:card" content="summary_large_image">`,
    o.noindex && '<meta name="robots" content="noindex">',
  ].filter(Boolean).join('');
  const nav = (id: string, href: string, label: string, cls = '') => `<a href="${href}"${cls}${o.current === id ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="EaseMyLease"><meta property="og:title" content="${esc(o.title)}">${meta}
${headLinks(up)}<link rel="stylesheet" href="${up}eml.css?v=${o.version}">${o.jsonLd ? `<script type="application/ld+json">${JSON.stringify(o.jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head><body><div class="eml eml-page"><a class="eml-skip" href="#main">Skip to content</a>
<header class="eml-top"><a class="brand" href="${up}" aria-label="EaseMyLease home">${o.logo}</a>${o.bare ? '' : `<nav aria-label="Main">${nav('homes', '/browse', 'Homes', ' class="wide-only"')}${nav('list', '/app/', 'List your home')}</nav>`}</header>
<main id="main">${o.body}</main>
<footer class="eml-foot"><p>Straight from owners. No brokerage.</p><nav aria-label="More"><a href="/browse">Homes</a><a href="${up}owners/">For owners</a><a href="${up}privacy/">Privacy</a></nav></footer>
${o.dock ?? ''}</div><script src="${up}eml.js?v=${o.version}" defer></script></body></html>
`;
}

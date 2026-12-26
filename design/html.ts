// HTML building blocks of the design system, shared by the static site (site/build.mjs, run by Node), the listing pages
// (worker/src/views.ts) and the small page script (design/page.ts). The owner app has the same parts as Preact components
// in web/src/ui.tsx. Only erasable TypeScript here: Node runs this file as it is.
import { MAX_COINS, MAX_TILES, RUPEES_PER_COIN, SPRITE, SQFT_PER_TILE, coins, coinsIn, deposit, months as lease, noCoins, oneCoin, oneTile, tiles, tilesIn, tower } from './draw.ts';
import { ICONS } from './icons.ts';

export type Row = [string, unknown];
export interface Raw { html: string }
export interface Photo { src: string; alt: string }
export interface RoomPhoto extends Photo { room?: string | null }
/** A home in a list. `place` is kept with a saved home, because the rest may change. `area` is carpet area; `rent` is what a tenant pays a month, maintenance included when that is known. */
export interface Card { url: string; photo: string | null; alt?: string | null; name: string; detail: string; place?: string; rent: number | null; area?: number | null; areaNote?: string; slug?: string; badge?: string; save?: boolean; pin?: Place | null }
/** Where a home stands on the map. `about`: somewhere within ABOUT_M of it. */
export interface Place { lat: number; lng: number; about: boolean }
export const ABOUT_M = 300;

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const has = (v: unknown) => v !== null && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length);
export const inr = (n: number | null | undefined) => (n == null ? '' : '₹' + new Intl.NumberFormat('en-IN').format(n));
export const sqft = (n: number | null | undefined) => (n ? `${Math.round(n).toLocaleString('en-IN')} sq ft` : null);
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const months = (n: number | null | undefined) => (n == null ? null : n === 0 ? 'None' : plural(n, 'month'));
export const cap = (s: unknown) => (has(s) ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');
/** 2027-01-05 as 5 January 2027. */
export const longDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const readyFrom = (d: string | null | undefined, today = new Date().toISOString().slice(0, 10)) => (!d ? null : d <= today ? 'Now' : longDate(d));
const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][n % 100] ?? 'th');
/** ₹ for one sq ft a month, whole rupees. */
export const perSqft = (rent: number | null | undefined, area: number | null | undefined) => (rent && area ? Math.round(rent / area) : null);
/** "₹39 a sq ft, semi-furnished, ready now": the short line under a home's name. */
export const cardLine = (place: unknown, rate: number | null, furnishing?: string | null, from?: string | null) => {
  const ready = readyFrom(from);
  const rest = [rate ? `${inr(rate)} a sq ft` : '', furnishing, ready && (ready === 'Now' ? 'ready now' : `ready ${ready}`)].filter(has).join(', ');
  return [place, rest && cap(rest)].filter(has).map((x) => `${x}.`).join(' ');
};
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

export interface ButtonOptions { href?: string; variant?: 'primary' | 'plain'; size?: 'sm' | 'lg'; icon?: string; wide?: boolean; attrs?: string }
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
/** Short things in columns, or whole sentences one under the other. */
export const items = (list: unknown[], long = false) => (list.length ? `<ul class="${long ? 'eml-list' : 'eml-items'}">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
export const hint = (s: string) => `<p class="eml-hint">${esc(s)}</p>`;
export const link = (label: string, href: string, attrs = '') => `<a class="eml-link" href="${esc(href)}"${attrs ? ' ' + attrs : ''}>${esc(label)}</a>`;
export const tag = (label: string, tone = '') => `<span class="${cx('eml-tag', tone)}">${esc(label)}</span>`;
/** Nothing to show: a drawing of what is missing, and the way on. */
export const empty = (art: string, title: string, body: string, action = '', level = 2) =>
  `<div class="eml-empty"><div class="art">${art}</div><div class="words"><h${level} class="eml-heading">${esc(title)}</h${level}><p class="eml-copy eml-soft">${esc(body)}</p>${action}</div></div>`;
/** A page with one message and a way on: not found, sign-in not ready. */
export const message = (title: string, body: string, action: string, art: string) =>
  `<div class="eml-wrap"><div class="eml-split eml-hello"><div class="eml-stack words"><h1 class="eml-title">${esc(title)}</h1><p class="eml-lead">${esc(body)}</p><div class="eml-row">${action}</div></div><div class="art">${art}</div></div></div>`;
export const more = (title: string, inner: string, open = false) =>
  inner ? `<details class="eml-more"${open ? ' open' : ''}><summary>${esc(title)}${icon('down')}</summary><div>${inner}</div></details>` : '';
export const notice = (title: string, body: string, tone = '', action = '') =>
  `<div class="${cx('eml-notice', tone)}" role="status">${icon('info', 24)}<div><b>${esc(title)}</b><p>${esc(body)}</p></div>${action ? `<div class="act">${action}</div>` : ''}</div>`;
/** A ruled cell: a drawing on its floor line, a name, a sentence. */
export const cell = (art: string, title: string, body: string) => `<li class="eml-cell wide-art"><div class="art">${art}</div><h3 class="eml-subheading">${esc(title)}</h3><p>${esc(body)}</p></li>`;
/** A ruled box with an offer and a drawing. */
export const offer = (art: string, title: string, body: string, action: string) =>
  `<section class="eml-offer"><div class="words"><h2 class="eml-heading">${esc(title)}</h2><p class="eml-lead">${esc(body)}</p><div class="eml-row wide">${action}</div></div><div class="art">${art}</div></section>`;
/** The address people give to their AI app. The button works once page.ts has run; the address can always be selected. */
export const address = (url: string) => `<div class="eml-address"><code>${esc(url).replace('://', '://<wbr>')}</code><button type="button" class="eml-btn" data-copy="${esc(url)}" hidden>${icon('copy')}<span aria-live="polite">Copy</span></button></div>`;
/** What the two units stand for. Goes near every list of homes. */
export const unitKey = () => `<p class="eml-mark-row eml-soft"><span>${oneTile()}One tile is ${SQFT_PER_TILE} sq ft</span><span>${oneCoin()}One coin is ${inr(RUPEES_PER_COIN)} a month</span></p>`;

// ---------- homes ----------
/** What one tile or one coin stands for, or where a very large drawing stops. */
export const tileKey = (area = 0) => (tilesIn(area) > MAX_TILES ? `The drawing stops at ${sqft(MAX_TILES * SQFT_PER_TILE)}.` : `One tile is ${SQFT_PER_TILE} sq ft.`);
export const coinKey = (rupees = 0) => (coinsIn(rupees) > MAX_COINS ? `The drawing stops at ${inr(MAX_COINS * RUPEES_PER_COIN)}.` : `One coin is ${inr(RUPEES_PER_COIN)}.`);
const saveData = (h: Card) => esc(JSON.stringify({ slug: h.slug, url: h.url, name: h.name, detail: h.place ?? h.detail, photo: h.photo }));
/** Marks which home a card shows, so page.ts can match it with the live listings. A badge means it is not open. */
const which = (h: Card) => (h.slug ? ` data-${h.badge ? 'closed' : 'slug'}="${esc(h.slug)}"` : '') + (h.pin ? ` data-pin="${esc(JSON.stringify({ ...h.pin, rent: h.rent }))}"` : '');
const save = (h: Card) =>
  h.save === false ? '' : `<button type="button" class="eml-iconbtn eml-save" aria-pressed="false" aria-label="Save ${esc(h.name)}" data-save="${saveData(h)}" hidden>${icon('heart')}</button>`;
const photoBox = (h: Card, eager = false) => `<div class="eml-photo">${h.photo ? `<img src="${esc(h.photo)}" alt="${esc(h.alt)}" loading="${eager ? 'eager' : 'lazy'}">` : icon('home', 40)}</div>`;

export function homeCard(h: Card, { level = 3, eager = false } = {}) {
  const draw = h.area || h.rent ? `<div class="draw">${h.area ? tiles(h.area) : '<span></span>'}${h.rent ? coins(h.rent) : ''}</div>` : '';
  const count = `<p class="count"><span>${h.area ? `${sqft(h.area)}${h.areaNote ? ` ${esc(h.areaNote)}` : ''}` : 'Size not given'}</span><span>${h.rent == null ? 'Rent on request' : `${inr(h.rent)} a month`}</span></p>`;
  const stops = [tilesIn(h.area ?? 0) > MAX_TILES ? sqft(MAX_TILES * SQFT_PER_TILE) : '', coinsIn(h.rent ?? 0) > MAX_COINS ? inr(MAX_COINS * RUPEES_PER_COIN) : ''].filter(Boolean).join(' and ');
  return `<article class="eml-home"${which(h)}><a href="${esc(h.url)}">${draw}<div class="text">${count}<h${level} class="eml-subheading">${esc(h.name)}</h${level}><p>${esc(h.detail)}</p>${stops ? `<p>The drawing stops at ${stops}.</p>` : ''}</div>${photoBox(h, eager)}</a>${h.badge ? tag(h.badge) : save(h)}</article>`;
}
/** A live listing as the Worker's search returns it. */
export interface LiveHome { slug: string; title: string; locality: string | null; city: string | null; monthly: number | null; area: number | null; areaKind: string | null; furnishing: string | null; availableFrom: string | null; cover: string | null; pin?: Place }
export function liveCard(l: LiveHome, inCity = false): Card {
  const carpet = l.areaKind !== 'super built-up';
  const place = [l.locality, inCity ? null : l.city].filter(Boolean).join(', ');
  return { url: `/l/${l.slug}`, slug: l.slug, pin: l.pin, photo: l.cover, alt: '', name: l.title, place, rent: l.monthly, area: l.area, areaNote: carpet ? undefined : 'super built-up', detail: cardLine(place, carpet ? perSqft(l.monthly, l.area) : null, l.furnishing, l.availableFrom) };
}
/** Homes in ruled cells: one is wide, two or more stand in two columns. */
export const homes = (cards: string, attrs = '') => `<div class="eml-homes"><div class="eml-cells"${attrs}>${cards}</div></div>`;
/** Homes kept in this browser. No rent: it may have changed since. */
export const keptHome = (h: Card) =>
  `<li><a href="${esc(h.url)}">${photoBox(h)}<span><b>${esc(h.name)}</b><span class="eml-soft eml-small">${esc(h.detail)}</span></span></a><button type="button" class="eml-iconbtn eml-save" aria-pressed="true" aria-label="Remove ${esc(h.name)} from saved homes" data-save="${saveData(h)}">${icon('heart')}</button></li>`;
export const keptHomes = () => '<section class="eml-wrap eml-section" data-saved-homes hidden><h2 class="eml-heading eml-gap">Homes you saved</h2><ul class="eml-kept"></ul></section>';

// ---------- search ----------
export interface Search { city?: string; category?: string; bedrooms?: string; max_rent?: string; q?: string; sort?: string; view?: string }
const RENTS = [15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000];
const BHK = ['1', '2', '3', '4', '5'];
/** The rent slider moves one coin at a time. Its last stop means any rent. */
export const SLIDER = { min: 10000, max: 100000, step: RUPEES_PER_COIN };
type Option = [string, string];
function select(id: string, name: string, label: string, options: Option[], value = '') {
  const known = !value || options.some(([v]) => v.toLowerCase() === value.toLowerCase());
  const all = known ? options : [...options, [value, value] as Option]; // a value from a shared link stays selected
  return `<label class="f" for="${id}"><span>${label}</span><select id="${id}" name="${name}">${all
    .map(([v, l]) => `<option value="${esc(v)}"${v.toLowerCase() === value.toLowerCase() ? ' selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>${icon('down', 20)}</label>`;
}
const slider = (value: number) => {
  const at = (value - SLIDER.min) / (SLIDER.max - SLIDER.min);
  return `<div class="f rent"><span class="top"><label for="s-rent">Rent up to</label><output for="s-rent">${inr(value)}</output></span><input type="range" id="s-rent" data-name="max_rent" min="${SLIDER.min}" max="${SLIDER.max}" step="${SLIDER.step}" value="${value}" style="--p:${at.toFixed(4)}"></div>`;
};
/** A plain GET form to /browse, so it works without JavaScript. `rent` shows the slider of the home page: page.ts gives it
    its name. Without the script its value cannot be read, so a plain list takes its place there. */
export function searchForm(o: { cities: string[]; types: Option[]; values?: Search; rent?: number }) {
  const v = o.values ?? {};
  const rents: Option[] = [['', 'Any rent'], ...RENTS.map((n): Option => [String(n), `Up to ${inr(n)}`])];
  if (v.max_rent && !rents.some(([x]) => x === v.max_rent)) rents.push([v.max_rent, `Up to ${inr(Number(v.max_rent))}`]);
  const city = select('s-city', 'city', 'City', [['', 'Any city'], ...o.cities.map((c): Option => [c, c])], v.city);
  const type = select('s-type', 'category', 'Type', [['', 'Any type'], ...o.types], v.category);
  const size = select('s-size', 'bedrooms', 'Size', [['', 'Any size'], ...BHK.map((n): Option => [n, `${n} BHK`])], v.bedrooms);
  const go = `<button class="go" type="submit">${icon('search', 22)}<span>Search</span></button>`;
  if (o.rent) return `<form class="eml-search" role="search" action="/browse" method="get">${city}${type}${size}${slider(o.rent)}<noscript>${select('s-rent-list', 'max_rent', 'Rent', rents)}</noscript>${go}</form>`;
  return `<form class="eml-search bar" role="search" action="/browse" method="get"><label class="f" for="s-q"><span>Area or society</span><input id="s-q" name="q" type="search" value="${esc(v.q)}" placeholder="Hinjewadi" autocomplete="off"></label>${city}${type}${size}${select('s-rent', 'max_rent', 'Rent', rents, v.max_rent)}${(['sort', 'view'] as const).map((k) => (v[k] ? `<input type="hidden" name="${k}" value="${esc(v[k])}">` : '')).join('')}${go}</form>`;
}
/** Two ways to see the same homes. Plain links, so the search stays in the address. */
export const viewSwitch = (list: string, map: string, onMap: boolean) =>
  `<nav class="eml-switch" aria-label="See the homes as">${([['List', list, 'list', !onMap], ['Map', map, 'map', onMap]] as const).map(([name, href, art, on]) => `<a href="${esc(href)}"${on ? ' aria-current="true"' : ''}>${icon(art, 22)}<span>${name}</span></a>`).join('')}</nav>`;
/** Homes beside a map (design/map.ts). `list` is all of it until the map has opened, without JavaScript, or when it cannot. */
export const mapView = (list: string, script: string) =>
  `<div class="eml-mapview" data-map-view><section class="list" aria-label="Homes" data-map-list>${list}</section><div class="box" data-map-box><div class="canvas" data-map-canvas></div><button type="button" class="eml-btn area" data-map-area hidden>${icon('search')}<span>Search this area</span></button><p class="says" role="status" data-map-says>Opening the map</p></div></div><script src="${esc(script)}" defer></script>`;

// ---------- one home ----------
/** Google's free map, on the page of one home. */
export function placeMap(p: Place, name: string, key: string) {
  const at = `${p.lat},${p.lng}`;
  const show = p.about ? `view?center=${at}&zoom=15` : `place?q=${at}&zoom=16`;
  return `<section><h2 class="eml-heading eml-gap">Where it is</h2><iframe class="eml-map" title="Map of ${esc(name)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="${esc(`https://www.google.com/maps/embed/v1/${show}&region=IN&key=${key}`)}"></iframe><p class="eml-hint">${p.about ? `The home is within about ${ABOUT_M} m of the middle of this map. ` : ''}${link('Open in Google Maps', `https://www.google.com/maps/search/?api=1&query=${at}`, 'rel="noopener"')}</p></section>`;
}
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
  return `<div class="eml-gallery" data-gallery="${esc(JSON.stringify(photos))}"><div class="eml-photo main"><img src="${esc(photos[0].src)}" alt="${esc(photos[0].alt)}" fetchpriority="high"><button type="button" class="count" data-open hidden>${icon('photo', 18)}<span>${esc(photos[0].alt)}, 1 of ${n}</span></button></div>${n > 1
    ? `<div class="thumbs">${photos.slice(0, 8).map((p, i) => `<a href="${esc(p.src)}" data-show="${i}"${i === 7 && extra > 0 ? ' data-open' : ''}${i === 0 ? ' aria-current="true"' : ''} aria-label="${i === 7 && extra > 0 ? `+${extra}, see all ${n} photos` : `Show photo: ${esc(p.alt)}`}"><img src="${esc(p.src)}" alt="" loading="lazy">${i === 7 && extra > 0 ? `<span>+${extra}</span>` : ''}</a>`).join('')}</div>`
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
  highlights?: string[]; folds?: string; map?: string; after?: string; notice?: string;
  phone?: string | null; /** Where a tenant asks for this home. */ ask?: string; portals: { name: string; url: string }[];
  /** false: rented, paused or a preview of something not live. */ open: boolean; state?: string; saveAs?: Card;
}
type Terms = Record<string, any>;
export const areaOf = (u: Terms): number | null => u.carpetWithBalconiesSqft ?? u.carpetAreaSqft ?? u.superBuiltUpAreaSqft ?? null;
export const areaKind = (u: Terms) => (has(u.carpetWithBalconiesSqft) ? 'Carpet area with balconies' : has(u.carpetAreaSqft) ? 'Carpet area' : 'Super built-up area');
/** The four figures that decide it, drawn and counted. A figure we do not have gets no cell. */
export function measures(u: Terms, r: Terms) {
  const area = areaOf(u), monthly = monthlyOf(r);
  const one = (art: string, n: string, small: string) => `<div class="eml-cell"><div class="art">${art}</div><p class="n">${esc(n)}</p><small>${esc(small)}</small></div>`;
  const extra = r.maintenanceIncluded ? 'Maintenance included' : has(r.maintenanceMonthly) ? `With ${inr(r.maintenanceMonthly)} maintenance` : 'Maintenance not stated';
  const stay = [r.lockInMonths === 0 ? 'No lock-in' : has(r.lockInMonths) ? `Lock-in of ${months(r.lockInMonths)}` : '', has(r.noticeMonths) ? `${months(r.noticeMonths)} notice` : ''].filter(Boolean).join(', ');
  const held = r.securityDeposit, times = r.expectedRent && held ? Math.round((held / r.expectedRent) * 10) / 10 : 0;
  const cells = [
    area ? one(tiles(area), sqft(area)!, `${areaKind(u)}. ${tileKey(area)}`) : '',
    monthly ? one(coins(monthly), `${inr(monthly)} a month`, `${extra}. ${coinKey(monthly)}`) : '',
    held === 0 ? one(noCoins(), 'No deposit', 'The owner asks for none') : held ? one(times ? deposit(held, r.expectedRent) : coins(held), `${inr(held)} deposit`, times === 1 ? 'One month of rent' : times ? `${times} months of rent` : coinKey(held)) : '',
    r.leaseTermMonths ? one(lease(r.leaseTermMonths, r.lockInMonths ?? r.leaseTermMonths), `${r.leaseTermMonths}-month lease`, stay || 'One tile is one month') : '',
  ].filter(Boolean);
  return cells.length ? `<div class="eml-cells eml-measures c${cells.length}">${cells.join('')}</div>` : '';
}
/** Places near the home. When every one has a time (or a distance), the line under it shows how far. */
function roads(list: HomeView['nearby']) {
  const measure = (['travelMinutes', 'distanceKm'] as const).find((k) => list.length > 1 && list.every((n) => has(n[k])));
  const most = measure ? Math.max(...list.map((n) => Number(n[measure]))) * 1.15 : 0;
  const far = (n: HomeView['nearby'][number]) => [has(n.travelMinutes) ? `${n.travelMinutes} min` : '', has(n.distanceKm) ? `${n.distanceKm} km` : ''].filter(Boolean).join(', ');
  return list.length ? `<dl class="${cx('eml-facts', measure && 'eml-road')}">${list.map((n) => `<div${measure ? ` style="--at:${((Number(n[measure]) / most) * 100).toFixed(1)}%"` : ''}><dt>${esc(n.name)}</dt><dd>${esc(far(n))}</dd></div>`).join('')}</dl>` : '';
}
/** The tower drawing starts at the ground floor. */
const onTower = (u: Terms) => u.floor >= 0 && has(u.floor) && u.totalFloors >= u.floor;
/** `text`: for a reader without the drawings, where size and floor stand elsewhere (text.ts). */
export const homeRows = (u: Terms, text = false): Row[] => [
  ['Home', u.configuration],
  ['Bathrooms', u.bathrooms],
  ['Balconies', u.balconies],
  ['Furnishing', cap(u.furnishing)],
  ['Floor', text || u.floor == null || onTower(u) ? null : u.floor < 0 ? 'Basement' : u.floor === 0 ? 'Ground' : u.floor],
  ['Super built-up area', text && areaKind(u) === 'Super built-up area' ? null : sqft(u.superBuiltUpAreaSqft)],
  ['Covered parking', u.parking?.covered],
  ['Tower', u.tower], ['Facing', cap(u.facing)], ['View', u.view], ['Flooring', u.flooring],
  ['Power backup', POWER[u.powerBackup] ?? u.powerBackup], ['Water', u.waterSupply],
];
export const termRows = (r: Terms, open: boolean): Row[] => [
  ['Ready', open ? readyFrom(r.availableFrom) : null],
  ['Lock-in', months(r.lockInMonths)],
  ['Notice', months(r.noticeMonths)],
  ['Suits', (r.preferredTenants ?? []).map((t: string) => TENANTS[t] ?? t).join(', ')],
  ['Pets', yesNo(r.petsAllowed, 'Welcome', 'Not allowed')],
  ['Non-veg cooking', yesNo(r.nonVegAllowed, 'Allowed', 'Not allowed')],
  ['Rent can be discussed', yesNo(r.negotiable, 'Yes', 'No')],
  ['Yearly increase', r.annualEscalationPercent != null ? `${r.annualEscalationPercent}%` : null],
  ['Brokerage', BROKERAGE[r.brokerage] ?? r.brokerage],
];
/** What to do next: one sentence about the money, then save or call. */
function act(h: HomeView) {
  const r = h.rental;
  const rate = perSqft(monthlyOf(r), h.unit.carpetWithBalconiesSqft ?? h.unit.carpetAreaSqft);
  const call = h.phone ? button('Call the owner', { href: `tel:${h.phone.replace(/[^\d+]/g, '')}`, variant: h.open && !h.ask ? 'primary' : undefined, size: 'lg', icon: 'phone' }) : '';
  const ask = h.ask ? button('Visit or rent this home', { href: h.ask, variant: 'primary', size: 'lg' }) : '';
  const saveBtn = h.saveAs ? `<button type="button" class="eml-btn eml-btn-lg" aria-pressed="false" data-save="${saveData(h.saveAs)}" hidden>${icon('heart')}<span>Save</span></button>` : '';
  const also = h.portals.map((x) => link(x.name, x.url, 'rel="noopener"'));
  const portals = also.length ? `${h.phone ? 'Also on' : 'Reach the owner on'} ${also.length > 1 ? `${also.slice(0, -1).join(', ')} and ${also.at(-1)}` : also[0]}.` : h.phone ? '' : 'The owner has not added a way to reach them yet.';
  const money = r.expectedRent == null ? 'Ask the owner about the rent.' : [rate && `That is ${inr(rate)} for each sq ft of carpet a month.`, r.brokerage === 'none' && 'No brokerage.'].filter(Boolean).join(' ');
  const line = h.open ? `${esc(money)} ${portals}` : `${h.state === 'Rented' ? 'This home is already let.' : 'This home is not open to tenants.'} ${h.phone ? '' : esc(money)}`;
  return `<div class="eml-act"><p class="eml-lead">${line.trim()}</p><div class="eml-row wide">${h.open ? saveBtn + call + ask : call + button('See open homes', { href: '/browse', size: 'lg' })}</div></div>`;
}
export function homeBody(h: HomeView) {
  const u = h.unit, r = h.rental, p = h.project;
  const counted = measures(u, r);
  const part = (title: string, inner: string) => (inner ? `<section><h2 class="eml-heading">${esc(title)}</h2>${inner}</section>` : '');
  const wrap = (inner: string) => (inner ? `<div class="eml-wrap eml-section">${inner}</div>` : '');
  const side = onTower(u) ? `<div class="side eml-tower">${tower(u.floor, u.totalFloors)}<p class="eml-subheading">${u.floor === 0 ? 'Ground floor' : ordinal(u.floor)} of ${plural(u.totalFloors, 'floor')}</p></div>` : '';
  const near = roads(h.nearby) + (h.nearbyNote && h.nearby.length ? hint(h.nearbyNote) : '');
  const society = facts([['Homes', p.totalUnits], ['Towers', p.towers], ['Land', has(p.landAreaAcres) ? `${p.landAreaAcres} acres` : null], ['Built by', p.developer], ['RERA number', p.reraNumber]]);
  const about = h.about ? `<div class="eml-stack tight eml-copy">${h.about.split(/\n{2,}/).map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : '';
  const seen = [h.videos.length ? `<section><h2 class="eml-heading eml-gap">${h.videos.length > 1 ? 'Videos' : 'Video tour'}</h2><div class="eml-stack">${h.videos.map(video).join('')}</div></section>` : '', h.map ?? ''].filter(Boolean).join('');
  const amenities = items(h.society.amenities) + (h.society.note ? hint(h.society.note) : '');
  return `<div class="eml-wrap">${h.notice ? `<div class="eml-under">${h.notice}</div>` : ''}<div class="eml-hometop${side ? '' : ' flat'}"><div class="head"><a class="eml-link eml-back" href="${esc(h.back.href)}">${esc(h.back.label)}</a><h1 class="eml-title">${esc(h.title)}</h1><p class="eml-lead">${esc(h.lead)}</p>${h.state ? tag(h.state, 'solid') : ''}</div>
${gallery(h.photos)}${side}</div></div>
${counted && `<div class="eml-band">${counted}</div>`}
<div class="eml-wrap">${act(h)}</div>
${about ? wrap(part('About it', about)) : ''}
${wrap(`<div class="eml-columns">${part('The home', facts(homeRows(u)))}${part('The terms', facts(termRows(r, h.open)))}${part(h.nearbyNote ? 'By car' : 'How far things are', near)}</div>`)}
${wrap(part('What stays in it', items(h.inside)))}
${wrap(part('Worth knowing first', items(h.highlights ?? [], true)))}
${wrap(seen && `<div class="eml-pair">${seen}</div>`)}
${society || amenities ? wrap(`<section><h2 class="eml-heading">${esc(h.society.name && h.society.name !== h.title ? h.society.name : 'The society')}</h2><div class="eml-society">${society}<div>${amenities}</div></div></section>`) : ''}
${h.folds ? wrap(`<section><h2 class="eml-heading eml-gap">Good to know</h2><div class="eml-folds">${h.folds}</div></section>`) : ''}
${h.after ? wrap(h.after) : ''}`;
}
/** What a tenant pays a month: the rent, and the maintenance when it is charged on top. */
export const monthlyOf = (r: Terms): number | null => (r.expectedRent == null ? null : r.expectedRent + (r.maintenanceIncluded ? 0 : (r.maintenanceMonthly ?? 0)));
/** Phones only: the rent and the call button stay in reach. `quiet` when the page has another filled button. */
export const callBar = (rent: number | null | undefined, phone: string, quiet = false) =>
  `<aside class="eml-callbar eml-phone-only" aria-label="Rent and phone"><span><b>${inr(rent)}</b><span class="eml-small eml-soft">a month</span></span>${button('Call the owner', { href: `tel:${phone.replace(/[^\d+]/g, '')}`, variant: quiet ? undefined : 'primary', icon: 'phone' })}</aside>`;

// ---------- the page around it ----------
export interface PageOptions {
  title: string; description?: string; canonical?: string; image?: string; body: string; current?: 'homes' | 'ai' | 'owners'; dock?: string;
  /** Path back to the site root: '/', or '../' on the static site so it also works from a sub-path. */ up?: string;
  logo: string; version: string; jsonLd?: unknown; noindex?: boolean; bare?: boolean;
  /** Where this page has a copy in plain text, for AI apps. */ copy?: string;
}
export const FONTS = 'https://fonts.googleapis.com/css2?family=Afacad+Flux:wght@300..700&display=swap';
/** Keep in step with web/index.html. */
export const headLinks = (up = '/') =>
  `<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#07262d" media="(prefers-color-scheme: dark)"><link rel="icon" href="${up}icons/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" href="${up}icons/favicon.svg" type="image/svg+xml" sizes="any"><link rel="apple-touch-icon" href="${up}icons/apple-touch-icon.png" sizes="180x180"><link rel="manifest" href="${up}icons/site.webmanifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${esc(FONTS)}">`;

export function page(o: PageOptions) {
  const up = o.up ?? '/';
  const meta = [
    o.description && `<meta name="description" content="${esc(o.description)}"><meta property="og:description" content="${esc(o.description)}">`,
    o.canonical && `<link rel="canonical" href="${esc(o.canonical)}"><meta property="og:url" content="${esc(o.canonical)}">`,
    o.image && `<meta property="og:image" content="${esc(o.image)}"><meta name="twitter:card" content="summary_large_image">`,
    o.noindex && '<meta name="robots" content="noindex">',
    o.copy && `<link rel="alternate" type="text/markdown" href="${esc(o.copy)}">`,
  ].filter(Boolean).join('');
  const nav = (id: string, href: string, label: string, cls = '') => `<a href="${href}"${cls}${o.current === id ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="EaseMyLease"><meta property="og:title" content="${esc(o.title)}">${meta}
${headLinks(up)}<link rel="stylesheet" href="${up}eml.css?v=${o.version}">${o.jsonLd ? `<script type="application/ld+json">${JSON.stringify(o.jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head><body><div class="eml eml-page">${SPRITE}<a class="eml-skip" href="#main">Skip to content</a>
<header class="eml-top"><a class="brand" href="${up}" aria-label="EaseMyLease home">${o.logo}</a>${o.bare ? '' : `<nav aria-label="Main">${nav('homes', '/browse', 'Homes', ' class="wide-only"')}${nav('ai', `${up}ai/`, 'Use your AI', ' class="wide-only"')}${nav('owners', `${up}owners/`, 'For owners', ' class="wide-only"')}${nav('list', '/app/', 'List your home')}</nav>`}</header>
<main id="main">${o.body}</main>
<footer class="eml-foot"><p>Straight from owners. No brokerage.</p><nav aria-label="More"><a href="/browse">Homes</a><a href="${up}ai/">Use your AI</a><a href="${up}owners/">For owners</a><a href="${up}privacy/">Privacy</a></nav></footer>
${o.dock ?? ''}</div><script src="${up}eml.js?v=${o.version}" defer></script></body></html>
`;
}

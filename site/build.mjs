// Builds the static EaseMyLease website into dist/.
//   dist/index.html                     home (tenants): pick city + type
//   dist/owners/index.html              owners page (WhatsApp group + benefits)
//   dist/privacy/index.html             privacy policy (required by Google sign-in)
//   dist/<city>/index.html              city page: category tiles + all listings
//   dist/<city>/<category>/index.html   filter page: search, filters, sort (client-side)
//   dist/<slug>/index.html              one page per property (+ media/)
//   dist/listings.json                  listings index the pages are built from
//   dist/sitemap.xml
// No runtime dependencies. Run: npm run build
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson } from '../scripts/lib.mjs';
import { inlineSvg } from '../scripts/brand.mjs';
import { icon } from './assets/icons.mjs';

const SITE = readJson(join(ROOT, 'site', 'site.config.json'));
const DIST = join(ROOT, 'dist');
const CSS = readFileSync(join(ROOT, 'site', 'assets', 'styles.css'), 'utf8');
const JS = readFileSync(join(ROOT, 'site', 'assets', 'app.js'), 'utf8');

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const has = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);
const inr = (n) => (has(n) ? '₹' + Number(n).toLocaleString('en-IN') : null);
const sqft = (n) => (has(n) ? `${Math.round(Number(n)).toLocaleString('en-IN')} sq ft` : null);
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const cap = (s) => (has(s) ? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ') : null);
const date = (d) =>
  has(d) ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;

const TENANTS = {
  family: 'Families',
  'bachelor-male': 'Bachelors (men)',
  'bachelor-female': 'Bachelors (women)',
  'company-lease': 'Company lease',
  any: 'Anyone',
};
const NEARBY = {
  work: 'Offices',
  school: 'Schools',
  hospital: 'Hospitals',
  shopping: 'Shopping',
  transit: 'Getting around',
  leisure: 'Leisure',
};

/** Tower elevation drawing. Highlights the unit's floor when known. Used as cover placeholder and in details. */
function towerSvg({ floors = 23, unitFloor = null, label = '' } = {}) {
  floors = Math.max(4, Math.min(floors || 23, 40));
  const w = 360, floorH = 14, top = 30, cols = 6;
  const h = top + floors * floorH + 40;
  const bx = 110, bw = 140;
  let rows = '';
  for (let i = 0; i < floors; i++) {
    const floorNo = floors - i; // top row = highest floor
    const y = top + i * floorH;
    const isUnit = unitFloor === floorNo;
    for (let c = 0; c < cols; c++) {
      const x = bx + 10 + c * ((bw - 20) / cols);
      rows += `<rect x="${x.toFixed(1)}" y="${y + 3}" width="${((bw - 20) / cols - 5).toFixed(1)}" height="${floorH - 6}" rx="1" class="${isUnit ? 'win win-on' : 'win'}"/>`;
    }
    if (isUnit) {
      rows += `<line x1="${bx + bw + 6}" y1="${y + floorH / 2}" x2="${bx + bw + 40}" y2="${y + floorH / 2}" class="lead"/>`;
      rows += `<text x="${bx + bw + 46}" y="${y + floorH / 2 + 4}" class="tl">${esc(label || ordinal(floorNo) + ' floor')}</text>`;
    }
  }
  return `<svg class="tower" viewBox="0 0 ${w} ${h}" role="img" aria-label="Tower elevation${unitFloor ? `, unit on floor ${unitFloor}` : ''}" preserveAspectRatio="xMidYMax meet">
<rect x="${bx}" y="${top - 8}" width="${bw}" height="${floors * floorH + 8}" class="shell"/>
${rows}
<rect x="${bx + bw / 2 - 14}" y="${top + floors * floorH}" width="28" height="0" class="shell"/>
<line x1="20" y1="${top + floors * floorH}" x2="${w - 20}" y2="${top + floors * floorH}" class="ground"/>
</svg>`;
}

// ---------- shared layout ----------
// depth = folder levels below the site root (0 = /, 1 = /owners/, 2 = /pune/residential/).
// All links are relative so the site also works from a sub-path (GitHub Pages mirror).
const upTo = (depth) => (depth ? '../'.repeat(depth) : './');
// Artwork comes straight from brand/ (see brand/README.md). Colour is set by .brand in styles.css.
const LOGO = inlineSvg('EaseMyLease.svg', 'logo');
const SYMBOL = inlineSvg('symbol.svg', 'symbol');
const ICONS = ['favicon.svg', 'favicon.ico', 'web/apple-touch-icon.png', 'web/icon-192.png', 'web/icon-512.png', 'web/site.webmanifest'];

function page({ title, description, body, accent, accentDark, canonical, ogImage, jsonLd, depth, nav, navCta, navCtaLabel = 'Book a visit', siteNav = false, current = '' }) {
  const up = upTo(depth);
  const siteLinks = siteNav
    ? `<nav class="site" aria-label="Site">
    <a href="${up}#find"${current === 'find' ? ' aria-current="page"' : ''}>Find a home</a>
    <a href="/browse">Live listings</a>
    <a class="owners-link" href="${up}owners/"${current === 'owners' ? ' aria-current="page"' : ''}>For owners</a>
    ${current === 'owners'
      ? `<a class="nav-cta" href="${esc(ownersLink())}" rel="noopener">${icon('whatsapp')}<span class="long">Join owners' group</span><span class="short">Join</span></a>`
      : `<a class="nav-cta" href="${esc(askLink())}" rel="noopener">${icon('whatsapp')}<span class="long">WhatsApp us</span><span class="short">Ask</span></a>`}
  </nav>`
    : nav
      ? `<nav aria-label="Sections">${nav.map(([h, t]) => `<a href="#${h}">${t}</a>`).join('')}${navCta ? `<a class="nav-cta" href="${esc(navCta)}" rel="noopener">${icon('whatsapp')}<span>${esc(navCtaLabel)}</span></a>` : ''}</nav>`
      : '';
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage || new URL('icons/icon-512.png', SITE.baseUrl).href)}">
<meta name="theme-color" content="${esc(accent)}">
<link rel="icon" href="${up}icons/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="${up}icons/favicon.svg" type="image/svg+xml" sizes="any">
<link rel="apple-touch-icon" href="${up}icons/apple-touch-icon.png" sizes="180x180">
<link rel="manifest" href="${up}icons/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>:root{--accent:${accent};--accent-dark:${accentDark}}${CSS}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <a class="brand" href="${up}" aria-label="${esc(SITE.name)} home">${LOGO}${SYMBOL}</a>
  ${siteLinks}
</header>
<main id="main">${body}</main>
<footer class="footer">
  <div class="foot-grid">
    <div><a class="brand" href="${up}" aria-label="${esc(SITE.name)} home">${LOGO}</a><p>${esc(SITE.tagline)}</p></div>
    <ul class="foot-links">${CITIES.map((c) => `<li><b>${esc(c.name)}</b>${c.categories.map((k) => `<a href="${up}${c.slug}/${k}/">${esc(CAT[k].name)}</a>`).join('')}</li>`).join('')}<li><b>Club</b><a href="${up}owners/">For owners</a><a href="/app/">List a property</a><a href="${esc(askLink())}" rel="noopener">WhatsApp us</a></li></ul>
  </div>
  <p class="fine">Listed by owners. Project facts come from public RERA and listing sources. Rents and availability can change; confirm before visiting. <a href="${up}privacy/">Privacy policy</a></p>
</footer>
<script>${JS}</script>
</body>
</html>`;
}

// ---------- cities, categories, community ----------
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const CAT = Object.fromEntries(SITE.categories.map((c) => [c.slug, c]));
const COMM = SITE.community ?? {};
const waTo = (text) => `https://wa.me/${String(SITE.contactWhatsapp ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
// WhatsApp groups and the community are for OWNERS only. They appear only on /owners/.
// Tenants get a direct WhatsApp enquiry instead (askLink).
/** Owners' invite link for one city+category group. Falls back to the owners' community link, then to a chat asking to be added. */
const groupLink = (city, cat) =>
  COMM.groups?.[`${city.slug}-${cat.slug}`] ?? COMM.communityUrl ?? waTo(`Hi, I own a property and would like to join the EaseMyLease ${city.name} ${cat.name} owners' group.`);
const ownersLink = () => COMM.ownersUrl ?? COMM.communityUrl ?? waTo('Hi, I own a property and would like to join the EaseMyLease owners group.');
/** Tenant enquiry: a WhatsApp chat with a prefilled "looking for" message. */
const askLink = (city, cat) =>
  waTo(city && cat ? `Hi, I'm looking for ${cat.name.toLowerCase()} to rent in ${city.name}. Anything available?` : "Hi, I'm looking for a place to rent. Can you help?");
let CITIES = []; // filled in the build step: config cities plus any city a property uses
const RESERVED = new Set(['owners', 'privacy', 'icons', 'listings.json', 'sitemap.xml']);

// ---------- property page ----------
function coverImage(p) {
  const imgs = p.media.images;
  return imgs.find((i) => i.cover) ?? imgs[0] ?? null;
}

const ROOMS = [
  ['living', 'Living'],
  ['kitchen', 'Kitchen'],
  ['bedroom', 'Bedrooms'],
  ['bathroom', 'Bathrooms'],
  ['balcony', 'Balcony & view'],
  ['other', 'More'],
];
const roomGroup = (r) => ({ view: 'balcony', dining: 'living', study: 'bedroom', exterior: 'balcony', society: 'balcony' })[r] ?? (ROOMS.some(([k]) => k === r) ? r : 'other');

function propertyPage({ slug, property: p, listings }) {
  const u = p.unit, r = p.rental, loc = p.location, c = p.contact, proj = p.project;
  const th = p.theme ?? {};
  const accent = th.accent ?? SITE.defaultAccent;
  const accentDark = th.accentDark ?? SITE.defaultAccentDark;
  const cover = coverImage(p);
  const canonical = new URL(`${slug}/`, SITE.baseUrl).href;
  const wa = c.whatsapp ?? (c.publishPhone ? c.phone : null);
  const waText = encodeURIComponent(p.status === 'rented' ? `Hi, I have a question about "${p.title}".` : `Hi, I saw your listing "${p.title}" and would like to arrange a visit.`);
  const waLink = wa ? `https://wa.me/${wa.replace(/\D/g, '')}?text=${waText}` : null;
  const showPhone = c.publishPhone && c.phone;
  const ctaLabel = p.status === 'rented' ? 'Contact the owner' : 'Book a visit';
  const rentLine = inr(r.expectedRent);
  const tg = p.tenantGuide ?? {};
  const imgs = p.media.images;
  const vids = p.media.videos;
  const mainVid = vids[0];
  const area = has(u.superBuiltUpAreaSqft)
    ? [u.superBuiltUpAreaSqft, has(u.carpetWithBalconiesSqft) ? `sq ft super · ${Math.round(u.carpetWithBalconiesSqft)} carpet` : 'sq ft super built-up']
    : has(u.carpetWithBalconiesSqft) ? [u.carpetWithBalconiesSqft, 'sq ft incl. balconies'] : [u.carpetAreaSqft, 'sq ft carpet'];
  const today = new Date().toISOString().slice(0, 10);
  const open = ['ready', 'listed', 'draft'].includes(p.status);
  const availWhen = open && has(r.availableFrom) ? (r.availableFrom <= today ? 'Available now' : `From ${date(r.availableFrom)}`) : p.status === 'rented' ? 'Rented' : null;
  const waBtn = (cls = 'btn btn-wa', label = 'WhatsApp') => (waLink ? `<a class="${cls}" href="${esc(waLink)}" rel="noopener">${icon('whatsapp')}<span>${label}</span></a>` : '');

  // ---- hero: background society video over the best photo, one line of text, one button ----
  const bgVid = vids.find((v) => v.kind === 'society') ?? null;
  const shortWhere = [proj.name, (loc.address.locality ?? loc.address.city ?? '').replace(/\s*\(.*\)$/, '').replace(/\s+Phase.*$/, '')].filter(has).join(', ');
  const hero = `
<section class="hero">
  ${cover ? `<img class="hero-img" src="media/${esc(cover.file)}" alt="${esc(cover.alt)}" fetchpriority="high">` : `<div class="hero-art">${towerSvg({ floors: u.totalFloors ?? 23, unitFloor: u.floor })}</div>`}
  ${bgVid ? `<div class="hero-video" data-id="${esc(bgVid.youtubeId)}" aria-hidden="true"></div>` : ''}
  <div class="hero-dots"></div>
  <div class="hero-shade"></div>
  <div class="hero-body wrap">
    <p class="pill">${availWhen ? `<span class="dot"></span>${esc(availWhen)} · ` : ''}${esc(shortWhere)}</p>
    <h1>${esc(u.configuration ?? p.title)} <span>${rentLine ? `${rentLine}<small>/month</small>` : 'Rent on request'}</span></h1>
    <div class="hero-actions">
      ${waBtn('btn btn-wa', ctaLabel)}
      ${imgs.length ? `<a class="btn btn-glass" href="#photos">${icon('photo')}<span>Photos</span></a>` : ''}
    </div>
  </div>
  ${bgVid ? `<button class="hero-pause" type="button" aria-label="Pause background video" hidden>${icon('pause')}</button>` : ''}
</section>`;

  // ---- key facts as icons ----
  const facts = [
    ['bed', u.bedrooms, 'Bedrooms'],
    ['bath', u.bathrooms, 'Bathrooms'],
    ['area', has(area[0]) ? Math.round(area[0]).toLocaleString('en-IN') : null, area[1]],
    ['floor', has(u.floor) ? `${ordinal(u.floor)}` : null, has(u.totalFloors) ? `floor of ${u.totalFloors}` : 'floor'],
    ['balcony', u.balconies, 'Balconies'],
    ['car', u.parking?.covered, 'Covered parking'],
  ].filter(([, v]) => has(v));
  const factStrip = `<section class="facts wrap" aria-label="Key facts"><ul>${facts.map(([i, v, l]) => `<li>${icon(i)}<b>${esc(v)}</b><span>${esc(l)}</span></li>`).join('')}</ul></section>`;

  // ---- photos, filterable by room ----
  const groups = ROOMS.map(([k, label]) => [k, label, imgs.filter((im) => roomGroup(im.room) === k).length]).filter(([, , n]) => n);
  const gallery = imgs.length
    ? `
<section class="gallery wrap" id="photos">
  <div class="head"><h2>Photos</h2>
    <div class="chips" role="group" aria-label="Filter photos by room">
      <button class="chip on" data-room="all" aria-pressed="true">All <i>${imgs.length}</i></button>
      ${groups.map(([k, label, n]) => `<button class="chip" data-room="${k}" aria-pressed="false">${label} <i>${n}</i></button>`).join('')}
    </div>
  </div>
  <div class="grid">${imgs
    .map((im, i) => `<button class="tile${i === 0 ? ' big' : ''}" data-index="${i}" data-room="${roomGroup(im.room)}" aria-label="Open photo: ${esc(im.alt)}"><img src="media/${esc(im.file)}" alt="${esc(im.alt)}" loading="${i < 5 ? 'eager' : 'lazy'}"><span>${esc(im.alt)}</span></button>`)
    .join('')}</div>
  <dialog class="lightbox" aria-label="Photo viewer">
    <figure><img alt=""><figcaption></figcaption></figure>
    <button class="lb-prev" aria-label="Previous photo">${icon('left')}</button>
    <button class="lb-next" aria-label="Next photo">${icon('right')}</button>
    <button class="lb-close" aria-label="Close">${icon('close')}</button>
  </dialog>
  <script type="application/json" id="gallery-data">${JSON.stringify(imgs.map((i) => ({ src: `media/${i.file}`, alt: i.alt }))).replace(/</g, '\\u003c')}</script>
</section>`
    : '';

  // ---- video ----
  const yt = (v, cls) => `<div class="yt ${cls}" data-id="${esc(v.youtubeId)}" data-title="${esc(v.title)}">
    <img src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/hqdefault.jpg" alt="" loading="lazy">
    <button class="yt-play" aria-label="Play video: ${esc(v.title)}">${icon('play')}</button>
    <p class="yt-cap">${esc(v.title)}</p>
  </div>`;
  const video = mainVid
    ? `
<section class="video" id="video">
  <div class="wrap">
    <h2>Video tour</h2>
    <div class="video-grid${vids.length > 1 ? ' two' : ''}">${yt(mainVid, 'yt-main')}${vids.slice(1).map((v) => yt(v, 'yt-side')).join('')}</div>
  </div>
</section>`
    : '';

  // ---- what's in the flat (icons) ----
  const tiles = (list) => `<ul class="tiles" style="--cols:${list.length <= 8 ? list.length : Math.min(8, Math.ceil(list.length / 2))}">${list.map((f) => `<li>${icon(f.icon)}<span>${esc(f.label)}</span></li>`).join('')}</ul>`;
  const flat = has(th.flatFeatures)
    ? `<section class="inflat wrap" id="flat"><h2>In the flat</h2>${tiles(th.flatFeatures)}</section>`
    : has(u.furnishingItems)
      ? `<section class="inflat wrap" id="flat"><h2>In the flat</h2>${tiles(u.furnishingItems.map((x) => ({ icon: 'check', label: x })))}</section>`
      : '';

  // ---- society ----
  const clubCharge = (tg.charges ?? []).find((x) => /gym|pool/i.test(x.name) && x.amount > 0);
  const bg = imgs.find((i) => i.room === 'view' || i.room === 'society');
  const society = `
<section class="society" id="society">
  ${bg ? `<img class="soc-bg" src="media/${esc(bg.file)}" alt="" loading="lazy">` : ''}
  <div class="wrap">
    <div class="soc-head">
      <h2>${esc(proj.name)}</h2>
      <ul class="soc-stats">${[
        has(proj.landAreaAcres) ? [proj.landAreaAcres, 'acres'] : null,
        has(proj.towers) ? [proj.towers, 'towers'] : null,
        has(proj.totalUnits) ? [proj.totalUnits, 'homes'] : null,
      ].filter(Boolean).map(([v, l]) => `<li><b>${esc(v)}</b>${esc(l)}</li>`).join('')}</ul>
    </div>
    ${has(th.societyFeatures) ? tiles(th.societyFeatures) : tiles(p.amenities.society.map((a) => ({ icon: 'check', label: a })))}
    ${clubCharge ? `<p class="fee">${icon('pool')}<span>${esc(clubCharge.name)}: <b>${inr(clubCharge.amount)}</b>${clubCharge.per ? ` / ${esc(clubCharge.per)}` : ''}${['society', 'owner'].includes(clubCharge.paidTo) ? `, paid to ${clubCharge.paidTo}` : ''}${clubCharge.note ? `<small>${esc(clubCharge.note)}</small>` : ''}</span></p>` : ''}
  </div>
</section>`;

  // ---- day-to-day living (society notices) ----
  const living = has(tg.living)
    ? `<section class="living wrap" id="living"><h2>Living here</h2><ul class="live-grid">${tg.living
        .map((c) => `<li><h3>${icon(c.icon)}<span>${esc(c.title)}</span></h3><ul>${c.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></li>`)
        .join('')}</ul>${has(tg.checkedOn) ? `<p class="c-note">From society notices, checked ${date(tg.checkedOn)}. Society rules change, so confirm with the society office.</p>` : ''}</section>`
    : '';

  // ---- rent terms as cards ----

  const terms = [
    ['rupee', rentLine, r.maintenanceIncluded ? 'rent, maintenance incl.' : 'rent / month'],
    ['tap', !r.maintenanceIncluded && has(r.maintenanceMonthly) ? inr(r.maintenanceMonthly) : null, 'maintenance / month, extra'],
    ['lock', has(r.securityDeposit) ? inr(r.securityDeposit) : null, 'deposit'],
    ['doc', has(r.leaseTermMonths) ? `${r.leaseTermMonths} mo` : null, 'agreement'],
    ['clock', has(r.lockInMonths) ? `${r.lockInMonths} mo` : null, 'lock-in'],
    ['bell', has(r.noticeMonths) ? `${r.noticeMonths} mo` : null, 'notice'],
    ['family', has(r.preferredTenants) ? r.preferredTenants.map((t) => TENANTS[t]).join(', ') : null, 'preferred'],
    ...(r.petsAllowed != null && r.petsAllowed === r.nonVegAllowed
      ? [['paw', r.petsAllowed ? 'Allowed' : 'No', 'pets & non-veg']]
      : [['paw', r.petsAllowed == null ? null : r.petsAllowed ? 'Allowed' : 'No', 'pets'], ['food', r.nonVegAllowed == null ? null : r.nonVegAllowed ? 'Allowed' : 'No', 'non-veg']]),
    ['nobroker', { none: '₹0', 'one-month': '1 month', 'fifteen-days': '15 days', negotiable: 'Negotiable' }[r.brokerage] ?? null, 'brokerage'],
  ].filter(([, v]) => has(v));
  const termsSec = `<section class="terms wrap" id="rent"><h2>Rent</h2><ul class="cards">${terms.map(([i, v, l]) => `<li>${icon(i)}<b>${esc(v)}</b><span>${esc(l)}</span></li>`).join('')}</ul></section>`;

  // ---- everything else, folded away ----
  const spec = (rows) => `<dl class="spec">${rows.filter(([, v]) => has(v)).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const fold = (id, ic, title, inner, open = false) => `<details class="fold" id="${id}"${open ? ' open' : ''}><summary>${icon(ic)}<span>${title}</span>${icon('right', 'ic chev')}</summary><div class="fold-body">${inner}</div></details>`;
  const CONTACT_GROUPS = { emergency: 'Emergency', security: 'Security desks', office: 'Society office', fire: 'Fire safety', builder: 'Builder', app: 'App support' };
  const telHref = (n) => `tel:${n.replace(/[^\d+]/g, '')}`;
  const contactList = (list) => `<ul class="contacts">${list
    .map((x) => `<li class="c-${esc(x.group)}"><div><b>${esc(x.label)}</b><small>${esc(CONTACT_GROUPS[x.group] ?? '')}${x.note ? ` · ${esc(x.note)}` : ''}</small></div>${has(x.phone) ? `<a class="btn c-call" href="${esc(telHref(x.phone))}" aria-label="Call ${esc(x.label)}">${icon('phone')}<span>${esc(x.phone)}</span></a>` : ''}${has(x.email) ? `<a class="c-mail" href="mailto:${esc(x.email)}">${esc(x.email)}</a>` : ''}</li>`)
    .join('')}</ul>${has(tg.checkedOn) ? `<p class="c-note">Numbers from society notices, checked ${date(tg.checkedOn)}.</p>` : ''}`;
  const more = `
<section class="more wrap">
  ${has(tg.contacts) ? fold('contacts', 'shield', 'Society and emergency contacts', contactList(tg.contacts), true) : ''}
  ${fold('details', 'doc', 'All flat details', spec([
    ['Tower', u.tower],
    ['Floor', has(u.floor) ? `${ordinal(u.floor)} of ${u.totalFloors ?? '?'}` : null],
    ['Super built-up area', sqft(u.superBuiltUpAreaSqft)],
    has(u.carpetWithBalconiesSqft) ? ['Carpet area incl. balconies', sqft(u.carpetWithBalconiesSqft)] : ['Carpet area', sqft(u.carpetAreaSqft)],
    ['Facing', cap(u.facing)],
    ['View', u.view],
    ['Flooring', u.flooring],
    ['Power backup', { none: 'None', 'lifts-and-common': 'Lifts and common areas', partial: 'Inverter in flat, generator for lifts', full: 'Full' }[u.powerBackup] ?? null],
    ['Water', u.waterSupply],
    ['Available', open ? (r.availableFrom <= today ? 'Now' : date(r.availableFrom)) : null],
    ['Rent increase', has(r.annualEscalationPercent) ? `${r.annualEscalationPercent}% on renewal` : null],
    ['Pets', r.petsAllowed == null ? null : r.petsAllowed ? 'Allowed' : 'Not allowed'],
    ['Non-veg', r.nonVegAllowed == null ? null : r.nonVegAllowed ? 'Allowed' : 'Not allowed'],
    ['Developer', proj.developer],
    ['RERA', proj.reraNumber],
  ]))}
  ${has(tg.requirements) ? fold('moving-in', 'check', 'Tenant checklist', `<ol class="steps">${tg.requirements.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`) : ''}
  ${has(tg.charges) ? fold('charges', 'rupee', 'Society charges', `<dl class="spec">${tg.charges
    .map((x) => `<div><dt>${esc(x.name)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</dt><dd>${x.amount === 0 ? (x.paidTo === 'owner' ? 'Paid by owner' : 'Free') : has(x.amount) ? `${inr(x.amount)}${x.per ? ` / ${esc(x.per)}` : ''}` : 'As per society'}</dd></div>`)
    .join('')}</dl>`) : ''}
  ${has(tg.notes) ? fold('notes', 'bell', 'Good to know', `<ul class="notes">${tg.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`) : ''}
</section>`;

  // ---- location ----
  const q = has(loc.geo.lat) && has(loc.geo.lng) ? `${loc.geo.lat},${loc.geo.lng}` : [loc.address.line?.startsWith(proj.name) ? null : proj.name, loc.address.line, loc.address.city].filter(has).join(', ');
  const near = Object.keys(NEARBY).flatMap((k) => loc.nearby.filter((n) => n.category === k).slice(0, k === 'work' ? 3 : 2));
  const location = `
<section class="location wrap" id="location">
  <h2>Location</h2>
  <div class="loc-grid">
    <div class="map">
      <iframe title="Map of ${esc(proj.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed"></iframe>
      ${loc.mapsUrl ? `<a class="map-link" href="${esc(loc.mapsUrl)}" rel="noopener">${icon('pin')}Open in Maps</a>` : ''}
    </div>
    <ul class="near">${near.map((n) => `<li>${icon(n.category)}<span>${esc(n.name.replace(/\s*\(.*\)$/, ''))}</span><b>${has(n.travelMinutes) ? `${n.travelMinutes} min` : ''}${has(n.distanceKm) ? `<small>${n.distanceKm} km</small>` : ''}</b></li>`).join('')}${near.some((n) => has(n.travelMinutes)) ? '<li class="near-note">Drive times from Google Maps</li>' : ''}</ul>
  </div>
</section>`;

  // ---- live portal listings (listings.json), shown under the call to action ----
  const PORTALS = { '99acres': '99acres', magicbricks: 'MagicBricks', nobroker: 'NoBroker', housing: 'Housing.com', 'facebook-marketplace': 'Facebook', 'facebook-groups': 'Facebook groups', mygate: 'MyGate' };
  const live = p.status === 'rented' ? [] : (listings?.platforms ?? []).filter((l) => l.status === 'live' && /^https:\/\//.test(l.url ?? ''));
  const portalLinks = live.length ? `<p class="portals">Also listed on ${live.map((l) => `<a href="${esc(l.url)}" rel="noopener" target="_blank">${esc(PORTALS[l.platform] ?? l.platform)}</a>`).join('')}</p>` : '';
  const listingsSec = live.length ? `<section class="listed wrap" id="listings"><h2>Listed on</h2><ul class="portal-cards">${live.map((l) => `<li><a href="${esc(l.url)}" rel="noopener" target="_blank"><b>${esc(PORTALS[l.platform] ?? l.platform)}</b><span>View listing</span><em>Open listing ${icon('right')}</em></a></li>`).join('')}</ul></section>` : '';

  // ---- call to action + sticky bar ----
  const enquire = `
<section class="enquire" id="enquire">
  <div class="wrap">
    <h2>${p.status === 'rented' ? 'Questions?' : 'See it this week'}</h2>
    <p>${p.status === 'rented' ? 'Message the owner about the flat or the society.' : 'Visits by appointment, weekends included.'}</p>
    <div class="cta">${waBtn('btn btn-light', 'WhatsApp')}${showPhone ? `<a class="btn btn-line" href="tel:${esc(c.phone)}">${icon('phone')}<span>Call</span></a>` : ''}</div>
    ${portalLinks}
  </div>
</section>
${waLink && rentLine && p.status !== 'rented' ? `<div class="dock"><p><b>${rentLine}</b>/mo</p>${waBtn('btn btn-wa', 'Book a visit')}</div>` : ''}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Apartment',
    name: p.title,
    description: p.summary ?? undefined,
    url: canonical,
    numberOfRooms: u.bedrooms ?? undefined,
    numberOfBathroomsTotal: u.bathrooms ?? undefined,
    floorSize: has(u.carpetWithBalconiesSqft ?? u.carpetAreaSqft) ? { '@type': 'QuantitativeValue', value: u.carpetWithBalconiesSqft ?? u.carpetAreaSqft, unitCode: 'FTK' } : undefined,
    address: { '@type': 'PostalAddress', streetAddress: loc.address.line ?? undefined, addressLocality: loc.address.city, addressRegion: loc.address.state, postalCode: loc.address.pincode ?? undefined, addressCountry: 'IN' },
    geo: has(loc.geo.lat) ? { '@type': 'GeoCoordinates', latitude: loc.geo.lat, longitude: loc.geo.lng } : undefined,
    image: imgs.map((i) => new URL(`${slug}/media/${i.file}`, SITE.baseUrl).href),
    amenityFeature: p.amenities.society.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })),
    offers: has(r.expectedRent) ? { '@type': 'Offer', price: r.expectedRent, priceCurrency: 'INR', availability: p.status === 'rented' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' } : undefined,
  };

  const nav = [imgs.length ? ['photos', 'Photos'] : null, mainVid ? ['video', 'Video'] : null, ['society', 'Society'], has(tg.living) ? ['living', 'Living'] : null, ['rent', 'Rent'], live.length ? ['listings', 'Listings'] : null, ['location', 'Location']].filter(Boolean);
  return page({
    title: `${p.title} | ${SITE.name}`,
    description: p.summary ?? p.title,
    accent, accentDark,
    canonical,
    ogImage: cover ? new URL(`${slug}/media/${cover.file}`, SITE.baseUrl).href : null,
    jsonLd,
    depth: 1,
    nav,
    navCta: waLink,
    navCtaLabel: ctaLabel,
    body: hero + factStrip + gallery + video + flat + society + living + termsSec + listingsSec + location + more + enquire,
  });
}

// ---------- listings index (also written to dist/listings.json) ----------
const FURN = { unfurnished: 'Unfurnished', 'semi-furnished': 'Semi-furnished', 'fully-furnished': 'Furnished' };
function cityOf(p) {
  const name = p.location.address.city;
  return { slug: slugify(name), name };
}
function toListing({ slug, property: p, listings }) {
  const u = p.unit, r = p.rental, cover = coverImage(p);
  const today = new Date().toISOString().slice(0, 10);
  const available = ['ready', 'listed'].includes(p.status); // drafts are still being filled in
  const area = u.superBuiltUpAreaSqft ?? u.carpetWithBalconiesSqft ?? u.carpetAreaSqft ?? null;
  return {
    slug,
    url: `${slug}/`,
    title: p.title,
    city: cityOf(p).name,
    citySlug: cityOf(p).slug,
    category: p.category ?? 'residential',
    propertyType: u.propertyType ?? null,
    project: p.project.name,
    locality: (p.location.address.locality ?? '').replace(/\s*\(.*\)$/, '') || null,
    configuration: u.configuration ?? null,
    bedrooms: u.bedrooms ?? null,
    bathrooms: u.bathrooms ?? null,
    furnishing: u.furnishing ?? null,
    areaSqft: has(area) ? Math.round(area) : null,
    areaKind: has(u.superBuiltUpAreaSqft) ? 'super built-up' : has(u.carpetWithBalconiesSqft) ? 'carpet incl. balconies' : has(u.carpetAreaSqft) ? 'carpet' : null,
    rent: r.expectedRent ?? null,
    deposit: r.securityDeposit ?? null,
    maintenanceIncluded: r.maintenanceIncluded ?? null,
    brokerage: r.brokerage ?? null,
    petsAllowed: r.petsAllowed ?? null,
    preferredTenants: r.preferredTenants ?? [],
    status: p.status,
    available,
    availableNow: available && has(r.availableFrom) && r.availableFrom <= today,
    availableFrom: r.availableFrom ?? null,
    cover: cover ? `${slug}/media/${cover.file}` : null,
    coverAlt: cover?.alt ?? null,
    photos: p.media.images.length,
    video: p.media.videos.length > 0,
    portals: (listings?.platforms ?? []).filter((l) => l.status === 'live').map((l) => l.platform),
    updated: p.lastUpdated,
  };
}

/** One listing card. `up` is the path back to the site root. */
function card(l, up, { eager = false } = {}) {
  const when = l.status === 'draft' ? 'Coming soon' : l.status === 'paused' ? 'Not available' : l.status === 'rented' ? 'Rented' : l.availableNow ? 'Available now' : has(l.availableFrom) ? `From ${date(l.availableFrom)}` : 'Available';
  const head = [l.configuration ?? cap(l.propertyType), FURN[l.furnishing]].filter(has).join(' · ') || l.title;
  const tags = [
    has(l.areaSqft) ? `${l.areaSqft.toLocaleString('en-IN')} sq ft` : null,
    l.brokerage === 'none' ? '₹0 brokerage' : null,
    l.maintenanceIncluded ? 'Maintenance incl.' : null,
    l.petsAllowed ? 'Pets OK' : null,
  ].filter(Boolean);
  const q = [l.title, l.project, l.locality, l.city, l.configuration, FURN[l.furnishing], CAT[l.category]?.name].filter(has).join(' ').toLowerCase();
  return `<li class="lcard${l.available ? '' : ' is-rented'}" data-rent="${l.rent ?? ''}" data-bhk="${l.bedrooms ?? ''}" data-furn="${esc(l.furnishing ?? '')}" data-avail="${l.available ? 1 : 0}" data-pets="${l.petsAllowed ? 1 : 0}" data-date="${esc(l.updated)}" data-q="${esc(q)}">
  <a href="${up}${esc(l.url)}">
    <div class="lc-media">${l.cover ? `<img src="${up}${esc(l.cover)}" alt="${esc(l.coverAlt ?? l.title)}" loading="${eager ? 'eager' : 'lazy'}">` : `<div class="lc-ph">${icon(CAT[l.category]?.icon ?? 'home')}</div>`}
      <span class="lc-badge${l.available ? '' : ' off'}">${l.available ? '<span class="dot"></span>' : ''}${esc(when)}</span>
      ${l.photos || l.video ? `<span class="lc-media-meta">${l.photos ? `${icon('photo')}${l.photos}` : ''}${l.video ? `${icon('play')}Video` : ''}</span>` : ''}
    </div>
    <div class="lc-body">
      <p class="lc-rent">${has(l.rent) ? `${inr(l.rent)}<span>/month</span>` : 'Rent on request'}</p>
      <h3>${esc(head)}</h3>
      <p class="lc-where">${icon('pin')}<span>${esc([l.project, l.locality].filter(has).join(', '))}</span></p>
      ${tags.length ? `<ul class="lc-tags">${tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    </div>
  </a>
</li>`;
}

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const countLabel = (n) => (n ? plural(n, 'listing') : 'Opening soon');

/** Category tiles for one city (links to the filter pages). */
function catTiles(city, all, up) {
  return city.categories
    .map((k) => {
      const c = CAT[k];
      const n = all.filter((l) => l.citySlug === city.slug && l.category === k && l.available).length;
      return `<a class="cat${n ? ' has' : ''}" href="${up}${city.slug}/${k}/">${icon(c.icon)}<b>${esc(c.name)}</b><span>${esc(c.blurb)}</span><em>${esc(countLabel(n))}</em></a>`;
    })
    .join('');
}

function joinBand({ title, text, href, label = 'Join on WhatsApp', chips = '', eyebrow = 'EaseMyLease owners', eyeIcon = 'users' }) {
  return `<section class="join">
  <div class="wrap join-in">
    <div class="join-copy"><p class="eyebrow">${icon(eyeIcon)}${esc(eyebrow)}</p><h2>${esc(title)}</h2><p>${esc(text)}</p></div>
    <div class="join-act"><a class="btn btn-light btn-lg" href="${esc(href)}" rel="noopener">${icon('whatsapp')}<span>${esc(label)}</span></a>${chips}</div>
  </div>
</section>`;
}

function groupChips(up) {
  return `<ul class="group-chips" aria-label="Owners' groups by city and type">${CITIES.flatMap((c) => c.categories.map((k) => `<li><a href="${esc(groupLink(c, CAT[k]))}" rel="noopener">${esc(c.name)} ${esc(CAT[k].name)}</a></li>`)).join('')}</ul>`;
}

// ---------- home (tenants) ----------
function homePage(all) {
  const up = './';
  const avail = all.filter((l) => l.available);
  const fresh = [...avail].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 6);
  const cityCss = CITIES.map((c) => `.finder:has(#city-${c.slug}:checked) .cats-${c.slug}{display:grid}`).join('');
  const finder = `
<form class="finder" id="find" aria-label="Find a home" onsubmit="return false">
  <style>${cityCss}</style>
  <fieldset class="seg"><legend>City</legend>
    ${CITIES.map((c, i) => `<label><input type="radio" name="city" id="city-${c.slug}" value="${c.slug}"${i === 0 ? ' checked' : ''}><span>${icon('pin')}${esc(c.name)}</span></label>`).join('')}
  </fieldset>
  <p class="finder-q">Looking for</p>
  ${CITIES.map((c) => `<div class="cats cats-${c.slug}">${catTiles(c, all, up)}</div>`).join('')}
</form>`;
  const hero = `
<section class="club-hero">
  <div class="club-dots" aria-hidden="true"></div>
  <div class="wrap club-in">
    <div class="club-copy">
      <p class="pill"><span class="dot"></span>Owner-run rental club · ${CITIES.map((c) => esc(c.name)).join(' · ')}</p>
      <h1>Rent from owners.<br><span>Not brokers.</span></h1>
      <p class="club-sub">${esc(SITE.intro)}</p>
      <ul class="club-stats">
        <li><b>₹0</b><span>platform fee, ever</span></li>
        <li><b>₹0</b><span>brokerage</span></li>
        <li><b>${avail.length}</b><span>${avail.length === 1 ? 'home' : 'homes'} open</span></li>
      </ul>
    </div>
    ${finder}
  </div>
</section>`;
  const freshSec = fresh.length
    ? `<section class="wrap fresh"><div class="head"><h2>Fresh in the club</h2>${new Set(fresh.map((l) => `${l.citySlug}/${l.category}`)).size === 1 ? `<a class="more-link" href="${up}${fresh[0].citySlug}/${fresh[0].category}/">All ${esc(fresh[0].city)} ${esc(CAT[fresh[0].category].name)} ${icon('right')}</a>` : `<a class="more-link" href="#find">Browse by city ${icon('right')}</a>`}</div><ul class="lgrid">${fresh.map((l, i) => card(l, up, { eager: i < 3 })).join('')}</ul></section>`
    : '';
  const promise = `
<section class="wrap promise" aria-label="Our promise">
  <ul>
    <li>${icon('users')}<b>Word of mouth</b><span>No ads. We grow by referrals.</span></li>
    <li>${icon('star')}<b>Quality listings</b><span>Real photos, video tour, checked details.</span></li>
    <li>${icon('nobroker')}<b>₹0 platform fee</b><span>For owners and tenants. Ever.</span></li>
  </ul>
</section>`;
  const how = `
<section class="wrap how"><h2>How the club works</h2>
  <ol class="steps-row">
    <li>${icon('search')}<b>Pick a place</b><span>Choose city and type, then filter.</span></li>
    <li>${icon('whatsapp')}<b>Message the owner</b><span>One tap on WhatsApp to book a visit.</span></li>
    <li>${icon('key')}<b>Deal direct</b><span>Visit, agree and move in. No broker.</span></li>
  </ol>
</section>`;
  const owners = `
<section class="wrap owner-teaser"><a href="${up}owners/">${icon('home')}<div><b>Own a home or shop?</b><span>List it with the club, free of brokers.</span></div><em>For owners ${icon('right')}</em></a></section>`;
  return page({
    title: `${SITE.name}: rent from owners, not brokers`,
    description: `${SITE.tagline} ${SITE.intro}`,
    accent: SITE.defaultAccent,
    accentDark: SITE.defaultAccentDark,
    canonical: SITE.baseUrl,
    ogImage: fresh[0]?.cover ? new URL(fresh[0].cover, SITE.baseUrl).href : null,
    depth: 0,
    siteNav: true,
    current: 'find',
    jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.baseUrl, slogan: SITE.tagline },
    body: hero + promise + freshSec + how + joinBand({ title: "Can't find it?", text: 'Tell us what you need. We will message you when a match comes up.', href: askLink(), label: 'WhatsApp us', eyebrow: 'Looking for a place', eyeIcon: 'search' }) + owners,
  });
}

// ---------- city page: /<city>/ ----------
function cityPage(city, all) {
  const up = upTo(1);
  const list = all.filter((l) => l.citySlug === city.slug).sort((a, b) => b.available - a.available || b.updated.localeCompare(a.updated));
  return page({
    title: `Rent in ${city.name} from owners | ${SITE.name}`,
    description: `${city.name} rentals straight from owners: ${city.categories.map((k) => CAT[k].name).join(', ')}. No brokerage.`,
    accent: SITE.defaultAccent,
    accentDark: SITE.defaultAccentDark,
    canonical: new URL(`${city.slug}/`, SITE.baseUrl).href,
    depth: 1,
    siteNav: true,
    body: `
<section class="band"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Home</a><span>/</span><b>${esc(city.name)}</b></nav>
  <h1>${esc(city.name)}</h1>
  <p class="band-sub">${plural(list.filter((l) => l.available).length, 'listing')} open · ₹0 brokerage</p>
</div></section>
<section class="wrap"><div class="cats cats-static">${catTiles(city, all, up)}</div></section>
${list.length ? `<section class="wrap"><h2>All in ${esc(city.name)}</h2><ul class="lgrid">${list.map((l) => card(l, up)).join('')}</ul></section>` : ''}
${joinBand({ title: `Looking in ${city.name}?`, text: 'Tell us what you need. We will message you when a match comes up.', href: askLink(city, { name: 'a place' }), label: 'WhatsApp us', eyebrow: 'Looking for a place', eyeIcon: 'search' })}`,
  });
}

// ---------- filter page: /<city>/<category>/ ----------
function filterPage(city, cat, all) {
  const up = upTo(2);
  const list = all.filter((l) => l.citySlug === city.slug && l.category === cat.slug);
  const open = list.filter((l) => l.available).length;
  const ask = askLink(city, cat);
  const name = `${city.name} ${cat.name}`;
  const rents = list.map((l) => l.rent).filter(has);
  // Max-rent options: a 1-1.5-2-3-5 ladder that covers this page's actual rent range, whatever its size.
  const ladder = [];
  for (let m = 1000; m <= 1e9 && ladder.length < 60; m *= 10) for (const f of [1, 1.5, 2, 2.5, 3, 4, 5, 7.5]) ladder.push(f * m);
  const lo = Math.min(...rents), hi = Math.max(...rents);
  const maxOpts = rents.length > 1 && lo < hi ? ladder.filter((s) => s >= lo && s < hi * 1.6).slice(0, 12) : [];
  const residential = ['residential', 'pg-coliving', 'holiday-home'].includes(cat.slug);
  const bhks = [...new Set(list.map((l) => l.bedrooms).filter(has).map((b) => Math.min(b, 4)))].sort();
  const furns = Object.keys(FURN).filter((f) => list.some((l) => l.furnishing === f));
  const switcher = `
  <div class="switch">
    <div class="switch-row" aria-label="City">${CITIES.filter((c) => c.categories.includes(cat.slug)).map((c) => `<a class="chip${c.slug === city.slug ? ' on' : ''}" href="${up}${c.slug}/${cat.slug}/"${c.slug === city.slug ? ' aria-current="page"' : ''}>${esc(c.name)}</a>`).join('')}</div>
    <div class="switch-row" aria-label="Type">${city.categories.map((k) => `<a class="chip${k === cat.slug ? ' on' : ''}" href="${up}${city.slug}/${k}/"${k === cat.slug ? ' aria-current="page"' : ''}>${icon(CAT[k].icon)}${esc(CAT[k].name)}</a>`).join('')}</div>
  </div>`;
  const chipGroup = (key, label, opts) => `<fieldset class="fgroup"><legend>${label}</legend><div class="fchips">${[['', 'Any'], ...opts].map(([v, t], i) => `<label><input type="radio" name="${key}" value="${esc(v)}"${i === 0 ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`;
  const toolbar = list.length
    ? `
<form class="toolbar wrap" role="search" aria-label="Search and filter ${esc(name)}" onsubmit="return false">
  <label class="search">${icon('search')}<span class="sr">Search</span><input type="search" name="q" placeholder="Search society, area, BHK" autocomplete="off"></label>
  <details class="filters" open>
    <summary>${icon('sliders')}<span>Filters</span><i class="fcount" hidden></i></summary>
    <div class="fpanel">
      ${residential && bhks.length ? chipGroup('bhk', 'Bedrooms', bhks.map((b) => [String(b), b >= 4 ? '4+ BHK' : `${b} BHK`])) : ''}
      ${furns.length ? chipGroup('furn', 'Furnishing', furns.map((f) => [f, FURN[f]])) : ''}
      ${maxOpts.length ? `<label class="fgroup fsel"><span>Max rent</span><select name="max"><option value="">Any</option>${maxOpts.map((m) => `<option value="${m}">${inr(m)}</option>`).join('')}</select></label>` : ''}
      <label class="fgroup fsel"><span>Sort</span><select name="sort"><option value="new">Newest</option><option value="low">Rent: low to high</option><option value="high">Rent: high to low</option></select></label>
      <label class="ftoggle"><input type="checkbox" name="avail" checked><span>Available only</span></label>
      ${residential && list.some((l) => l.petsAllowed) ? `<label class="ftoggle"><input type="checkbox" name="pets"><span>Pets OK</span></label>` : ''}
      <button class="clear" type="reset">Clear</button>
    </div>
  </details>
</form>`
    : '';
  const empty = `
<div class="empty-state">
  <div class="es-art">${icon(cat.icon)}</div>
  <h2>${esc(name)}: opening soon</h2>
  <p>No ${esc(cat.name.toLowerCase())} listings yet. Tell us what you need and we will message you when one comes up.</p>
  <div class="cta"><a class="btn btn-wa" href="${esc(ask)}" rel="noopener">${icon('whatsapp')}<span>Tell us what you need</span></a><a class="btn btn-ghost" href="${up}owners/">${icon('home')}<span>Own one? List it</span></a></div>
</div>`;
  const results = list.length
    ? `
<section class="wrap results" aria-label="Listings">
  <p class="rcount" aria-live="polite"><b>${open}</b> of ${list.length} shown</p>
  <ul class="lgrid" data-filter>${list.map((l, i) => card(l, up, { eager: i < 3 })).join('')}</ul>
  <div class="no-match" hidden><h3>No match</h3><p>Try fewer filters, or tell us what you need.</p><div class="cta"><button class="btn btn-ghost" type="button" data-clear>Clear filters</button><a class="btn btn-wa" href="${esc(ask)}" rel="noopener">${icon('whatsapp')}<span>WhatsApp us</span></a></div></div>
</section>`
    : `<section class="wrap">${empty}</section>`;
  return page({
    title: `${name} for rent from owners | ${SITE.name}`,
    description: `${name} listings straight from owners. ${cat.blurb}. No brokerage.`,
    accent: SITE.defaultAccent,
    accentDark: SITE.defaultAccentDark,
    canonical: new URL(`${city.slug}/${cat.slug}/`, SITE.baseUrl).href,
    ogImage: list[0]?.cover ? new URL(list[0].cover, SITE.baseUrl).href : null,
    depth: 2,
    siteNav: true,
    jsonLd: list.length ? { '@context': 'https://schema.org', '@type': 'ItemList', name, itemListElement: list.map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: new URL(l.url, SITE.baseUrl).href, name: l.title })) } : null,
    body: `
<section class="band"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Home</a><span>/</span><a href="${up}${city.slug}/">${esc(city.name)}</a><span>/</span><b>${esc(cat.name)}</b></nav>
  <div class="band-head"><h1>${esc(name)}</h1><a class="band-join" href="${esc(ask)}" rel="noopener">${icon('whatsapp')}<span>Ask on WhatsApp</span></a></div>
  <p class="band-sub">${esc(cat.blurb)} · ${list.length ? plural(open, 'listing') + ' open' : 'Opening soon'}</p>
  ${switcher}
</div></section>
${toolbar}${results}
${list.length ? joinBand({ title: 'Not quite right?', text: `Tell us what you need in ${city.name}. We will message you when a match comes up.`, href: ask, label: 'WhatsApp us', eyebrow: 'Looking for a place', eyeIcon: 'search' }) : ''}`,
  });
}

// ---------- owners page: /owners/ ----------
function ownersPage(all) {
  const up = upTo(1);
  const join = ownersLink();
  const live = all.filter((l) => l.available).slice(0, 3);
  const perks = [
    ['nobroker', '₹0, ever', 'No platform fee, no brokerage.'],
    ['camera', 'Your own page', 'Photos, video tour and map on easymylease.in.'],
    ['chart', 'Right rent', 'Asking rent backed by comparable listings.'],
    ['megaphone', 'Listed widely', '99acres, NoBroker, Housing.com and more.'],
    ['users', 'Owner network', 'Tips and leads from fellow owners.'],
    ['doc', 'Paperwork help', 'Leave and licence, police verification, society NOC.'],
  ];
  return page({
    title: `For owners: rent out without brokers | ${SITE.name}`,
    description: 'Join the EaseMyLease owners group. Your own listing page, fair rent research and tenants who come to you directly.',
    accent: SITE.defaultAccent,
    accentDark: SITE.defaultAccentDark,
    canonical: new URL('owners/', SITE.baseUrl).href,
    depth: 1,
    siteNav: true,
    current: 'owners',
    body: `
<section class="club-hero owners-hero">
  <div class="club-dots" aria-hidden="true"></div>
  <div class="wrap club-in one">
    <div class="club-copy">
      <p class="pill">${icon('key')}For owners</p>
      <h1>Let your home.<br><span>Keep the brokerage.</span></h1>
      <p class="club-sub">Join the owners' group. We help you price, list and meet tenants directly.</p>
      <div class="hero-actions"><a class="btn btn-light btn-lg" href="${esc(join)}" rel="noopener">${icon('whatsapp')}<span>Join owners' group</span></a></div>
    </div>
  </div>
</section>
<section class="wrap perks-sec"><h2>Why owners join</h2><ul class="perks">${perks.map(([i, t, d]) => `<li>${icon(i)}<b>${t}</b><span>${d}</span></li>`).join('')}</ul></section>
<section class="wrap how"><h2>How it works</h2>
  <ol class="steps-row four">
    <li>${icon('whatsapp')}<b>Join the group</b><span>Say hello with your city and property type.</span></li>
    <li>${icon('camera')}<b>Share details</b><span>Photos, a short video and your terms.</span></li>
    <li>${icon('megaphone')}<b>Go live</b><span>Your page on easymylease.in and the portals.</span></li>
    <li>${icon('handshake')}<b>Meet tenants</b><span>Direct, on WhatsApp. You choose.</span></li>
  </ol>
</section>
${live.length ? `<section class="wrap"><div class="head"><h2>Live in the club</h2></div><ul class="lgrid">${live.map((l) => card(l, up)).join('')}</ul></section>` : ''}
${joinBand({ title: "Owners' groups", text: 'Join the EaseMyLease owners community, or the group for your city and property type.', href: join, label: "Join owners' community", chips: groupChips(up) })}`,
  });
}

// ---------- privacy policy: /privacy/ ----------
// Google sign-in needs this page, linked from the home page. Keep it true to worker/src (auth.ts, services/, migrations/).
function privacyPage() {
  const mail = `<a href="mailto:${esc(SITE.contactEmail)}">${esc(SITE.contactEmail)}</a>`;
  const sections = [
    ['Browsing', ['You can browse listings without an account.', 'We do not run ads or advertising trackers.', 'Pages load fonts from Google Fonts and videos from YouTube, so Google receives your IP address when they load.']],
    ['Signing in with Google', ['We receive your name, e-mail address and basic Google profile. We store only your name and e-mail address, with your account role and sign-in times.', 'We use them only to sign you in, show who owns a listing and run your account.', 'We do not get your Google password, Gmail, contacts or files.', 'We do not sell Google data, use it for ads or share it, except with the hosting provider below or if the law requires it.']],
    ['Listing a property', ['We store the details and photos you add. Approved listings are public.', 'Your phone number is public only if you choose to publish it. Flat number and private notes are not shown publicly.', 'We keep a log of actions on listings, such as edits and approvals.']],
    ['Connecting an AI app', ['If you connect an app such as Claude, it can read or draft your listings within the access you approve. That app then handles the data under its own policy.']],
    ['Cookies', ['We use one cookie to keep you signed in, for up to 30 days, and a short-lived one while you sign in.']],
    ['Where data is kept', ['The site and its database run on Cloudflare, which processes data for us and may do so outside India.']],
    ['Your choices', [`To see, correct or delete your data, write to ${mail}. We keep account data until you ask us to delete it, unless the law requires us to keep it longer.`, 'You can also remove EaseMyLease from your Google Account under third-party connections.']],
    ['Contact', [`EaseMyLease, India. Questions or complaints: ${mail}. If this policy changes, we will update this page and its date.`]],
  ];
  return page({
    title: `Privacy policy | ${SITE.name}`,
    description: `What ${SITE.name} collects, why, and how to have it deleted.`,
    accent: SITE.defaultAccent,
    accentDark: SITE.defaultAccentDark,
    canonical: new URL('privacy/', SITE.baseUrl).href,
    depth: 1,
    siteNav: true,
    body: `
<article class="wrap legal"><h1>Privacy policy</h1><p>Updated 24 December 2026</p>
${sections.map(([h, items]) => `<h2>${h}</h2><ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul>`).join('\n')}
</article>`,
  });
}

// ---------- build ----------
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
const all = propertySlugs().map(loadProperty);

// Cities: those in site.config.json, plus any city a property uses (so a new city never breaks the build).
CITIES = SITE.cities.map((c) => ({ ...c }));
for (const c of CITIES) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug ?? '')) throw new Error(`site.config.json: city "${c.name}" needs a slug like "pune"`);
for (const { property: p } of all) {
  const c = cityOf(p);
  if (!c.slug) throw new Error(`${p.slug}: city "${c.name}" has no Latin letters for a URL; write it in English (e.g. "Pune")`);
  const k = p.category ?? 'residential';
  let city = CITIES.find((x) => x.slug === c.slug);
  if (!city) {
    city = { slug: c.slug, name: c.name, categories: ['residential'] };
    CITIES.push(city);
    console.warn(`! city "${c.name}" is not in site/site.config.json; added with defaults`);
  }
  if (!city.categories.includes(k)) city.categories.push(k);
}
const clash = all.find((p) => RESERVED.has(p.slug) || CITIES.some((c) => c.slug === p.slug));
if (clash) throw new Error(`property slug "${clash.slug}" clashes with a site page; rename the folder`);

for (const prop of all) {
  const out = join(DIST, prop.slug);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'index.html'), propertyPage(prop));
  const media = join(prop.dir, 'media', 'images');
  if (existsSync(media)) cpSync(media, join(out, 'media', 'images'), { recursive: true, filter: (s) => !s.endsWith('.gitkeep') });
  console.log(`built ${prop.slug}/`);
}

const index = all.map(toListing);
const urls = [''];
const write = (rel, html) => {
  mkdirSync(join(DIST, rel), { recursive: true });
  writeFileSync(join(DIST, rel, 'index.html'), html);
  urls.push(rel ? rel + '/' : '');
};
writeFileSync(join(DIST, 'index.html'), homePage(index));
write('owners', ownersPage(index));
write('privacy', privacyPage());
for (const city of CITIES) {
  write(city.slug, cityPage(city, index));
  for (const k of city.categories) write(`${city.slug}/${k}`, filterPage(city, CAT[k], index));
}
writeFileSync(
  join(DIST, 'listings.json'),
  JSON.stringify({ generated: new Date().toISOString(), baseUrl: SITE.baseUrl, cities: CITIES, categories: SITE.categories, listings: index }, null, 2),
);
mkdirSync(join(DIST, 'icons'), { recursive: true });
for (const f of ICONS) cpSync(join(ROOT, 'brand', f), join(DIST, 'icons', f.split('/').pop()));
writeFileSync(join(DIST, '.nojekyll'), '');
// Dynamic listings (owner app) have their own sitemap, served by the Worker.
writeFileSync(
  join(DIST, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /api/\nDisallow: /auth/\n\nSitemap: ${new URL('sitemap.xml', SITE.baseUrl).href}\nSitemap: ${new URL('sitemap-listings.xml', SITE.baseUrl).href}\n`,
);
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${new URL(u, SITE.baseUrl).href}</loc></url>`).join('\n')}\n${all
    .map((p) => `<url><loc>${new URL(`${p.slug}/`, SITE.baseUrl).href}</loc><lastmod>${p.property.lastUpdated}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`,
);
console.log(`built home, owners, privacy, ${CITIES.length} cities, ${urls.length - 3 - CITIES.length} category pages (${all.length} properties) -> dist/`);

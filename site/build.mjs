// Builds the static portfolio website into dist/.
//   dist/index.html            all properties
//   dist/<slug>/index.html     one page per property
//   dist/<slug>/media/...      copied images
// No runtime dependencies. Run: npm run build
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson } from '../scripts/lib.mjs';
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
const STATUS = {
  draft: 'Details coming soon',
  ready: 'Available',
  listed: 'Available',
  rented: 'Rented',
  paused: 'Not available right now',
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
function page({ title, description, body, accent, accentDark, canonical, ogImage, jsonLd, depth, nav, navCta, navCtaLabel = 'Book a visit' }) {
  const up = depth ? '../' : './';
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : ''}
<meta name="theme-color" content="${esc(accent)}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='${accent}'/><path d='M8 24V13l8-6 8 6v11h-5v-6h-6v6z' fill='white'/></svg>`)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>:root{--accent:${accent};--accent-dark:${accentDark}}${CSS}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <a class="brand" href="${up}">${esc(SITE.name)}</a>
  ${nav ? `<nav aria-label="Sections">${nav.map(([h, t]) => `<a href="#${h}">${t}</a>`).join('')}${navCta ? `<a class="nav-cta" href="${esc(navCta)}" rel="noopener">${icon('whatsapp')}${esc(navCtaLabel)}</a>` : ''}</nav>` : ''}
</header>
<main id="main">${body}</main>
<footer class="footer">
  <p>${esc(SITE.name)}. ${esc(SITE.tagline)}</p>
  <p class="fine">Project facts come from public RERA and listing sources and are checked by the owner. Rents and availability can change; confirm before visiting.</p>
</footer>
<script>${JS}</script>
</body>
</html>`;
}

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
  const waText = encodeURIComponent(`Hi, I saw your listing "${p.title}" and would like to arrange a visit.`);
  const waLink = wa ? `https://wa.me/${wa.replace(/\D/g, '')}?text=${waText}` : null;
  const showPhone = c.publishPhone && c.phone;
  const ctaLabel = p.status === 'rented' ? 'Ask about availability' : 'Book a visit';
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
  const fold = (id, ic, title, inner) => `<details class="fold" id="${id}"><summary>${icon(ic)}<span>${title}</span>${icon('right', 'ic chev')}</summary><div class="fold-body">${inner}</div></details>`;
  const more = `
<section class="more wrap">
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
  const PORTALS = { '99acres': '99acres', magicbricks: 'MagicBricks', nobroker: 'NoBroker', housing: 'Housing.com', 'facebook-marketplace': 'Facebook' };
  const live = p.status === 'rented' ? [] : (listings?.platforms ?? []).filter((l) => l.status === 'live' && /^https:\/\//.test(l.url ?? ''));
  const portalLinks = live.length ? `<p class="portals">Also listed on ${live.map((l) => `<a href="${esc(l.url)}" rel="noopener" target="_blank">${esc(PORTALS[l.platform] ?? l.platform)}</a>`).join('')}</p>` : '';
  const listingsSec = live.length ? `<section class="listed wrap" id="listings"><h2>Listed on</h2><ul class="portal-cards">${live.map((l) => `<li><a href="${esc(l.url)}" rel="noopener" target="_blank"><b>${esc(PORTALS[l.platform] ?? l.platform)}</b><span>${has(l.rentListed) ? `${inr(l.rentListed)}/month` : 'View listing'}</span><em>Open listing ${icon('right')}</em></a></li>`).join('')}</ul></section>` : '';

  // ---- call to action + sticky bar ----
  const enquire = `
<section class="enquire" id="enquire">
  <div class="wrap">
    <h2>${p.status === 'rented' ? 'Rented' : 'See it this week'}</h2>
    <p>${p.status === 'rented' ? 'Message us to hear when it frees up.' : 'Visits by appointment, weekends included.'}</p>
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

  const nav = [imgs.length ? ['photos', 'Photos'] : null, mainVid ? ['video', 'Video'] : null, ['society', 'Society'], ['rent', 'Rent'], live.length ? ['listings', 'Listings'] : null, ['location', 'Location']].filter(Boolean);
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
    body: hero + factStrip + gallery + video + flat + society + termsSec + listingsSec + location + more + enquire,
  });
}

// ---------- index ----------
function indexPage(all) {
  const order = { listed: 0, ready: 1, draft: 2, paused: 3, rented: 4 };
  const sorted = [...all].sort((a, b) => order[a.property.status] - order[b.property.status]);
  const items = sorted
    .map(({ slug, property: p }) => {
      const cover = coverImage(p);
      const u = p.unit;
      const bits = [u.configuration, has(u.superBuiltUpAreaSqft) ? `${sqft(u.superBuiltUpAreaSqft)} super` + (has(u.carpetWithBalconiesSqft) ? ` · ${Math.round(u.carpetWithBalconiesSqft)} carpet` : '') : has(u.carpetWithBalconiesSqft) ? `${sqft(u.carpetWithBalconiesSqft)} incl. balconies` : sqft(u.carpetAreaSqft), cap(u.furnishing)].filter(has);
      const accent = p.theme?.accent ?? SITE.defaultAccent;
      return `<li class="home" style="--accent:${esc(accent)}">
  <a href="${esc(slug)}/">
    <div class="home-media">${cover ? `<img src="${esc(slug)}/media/${esc(cover.file)}" alt="${esc(cover.alt)}" loading="lazy">` : `<div class="hero-art">${towerSvg({ floors: u.totalFloors ?? 23, unitFloor: u.floor })}</div>`}</div>
    <div class="home-copy">
      <p class="status status-${esc(p.status)}">${esc(STATUS[p.status])}</p>
      <h2>${esc(p.title)}</h2>
      <p class="where">${esc([p.location.address.locality, p.location.address.city].filter(has).join(', '))}</p>
      ${bits.length ? `<p class="bits">${bits.map(esc).join(', ')}</p>` : ''}
      <p class="home-rent">${inr(p.rental.expectedRent) ? `${inr(p.rental.expectedRent)} <span>per month</span>` : 'Rent on request'}</p>
    </div>
  </a>
</li>`;
    })
    .join('');
  return page({
    title: `${SITE.name}: homes for rent from the owner`,
    description: SITE.tagline,
    accent: SITE.defaultAccent,
    accentDark: SITE.defaultAccentDark,
    canonical: SITE.baseUrl,
    depth: 0,
    body: `<section class="intro wrap"><h1>${esc(SITE.tagline)}</h1><p class="lede">${esc(SITE.intro)}</p></section>
<section class="wrap"><ul class="homes">${items || '<li class="empty">No homes listed yet.</li>'}</ul></section>`,
  });
}

// ---------- build ----------
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
const all = propertySlugs().map(loadProperty);
for (const prop of all) {
  const out = join(DIST, prop.slug);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'index.html'), propertyPage(prop));
  const media = join(prop.dir, 'media', 'images');
  if (existsSync(media)) cpSync(media, join(out, 'media', 'images'), { recursive: true, filter: (s) => !s.endsWith('.gitkeep') });
  console.log(`built ${prop.slug}/`);
}
writeFileSync(join(DIST, 'index.html'), indexPage(all));
writeFileSync(join(DIST, '.nojekyll'), '');
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${SITE.baseUrl}</loc></url>\n${all
    .map((p) => `<url><loc>${new URL(`${p.slug}/`, SITE.baseUrl).href}</loc><lastmod>${p.property.lastUpdated}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`,
);
console.log(`built index (${all.length} properties) -> dist/`);

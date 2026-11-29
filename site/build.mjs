// Builds the static portfolio website into dist/.
//   dist/index.html            all properties
//   dist/<slug>/index.html     one page per property
//   dist/<slug>/media/...      copied images
// No runtime dependencies. Run: npm run build
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson } from '../scripts/lib.mjs';

const SITE = readJson(join(ROOT, 'site', 'site.config.json'));
const DIST = join(ROOT, 'dist');
const CSS = readFileSync(join(ROOT, 'site', 'assets', 'styles.css'), 'utf8');
const JS = readFileSync(join(ROOT, 'site', 'assets', 'app.js'), 'utf8');

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const has = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);
const inr = (n) => (has(n) ? '₹' + Number(n).toLocaleString('en-IN') : null);
const sqft = (n) => (has(n) ? `${Number(n).toLocaleString('en-IN')} sq ft` : null);
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const cap = (s) => (has(s) ? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ') : null);
const date = (d) =>
  has(d) ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
const paragraphs = (t) => (t ?? '').split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join('');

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
function page({ title, description, body, accent, accentDark, secondary, ink, canonical, ogImage, jsonLd, depth, nav }) {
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
<link href="https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,400..700&display=swap" rel="stylesheet">
<style>:root{--accent:${accent};--accent-dark:${accentDark};--secondary:${secondary ?? SITE.defaultSecondary};--ink:${ink ?? SITE.defaultInk}}${CSS}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <a class="brand" href="${up}">${esc(SITE.name)}</a>
  ${nav ? `<nav aria-label="Sections">${nav.map(([h, t]) => `<a href="#${h}">${t}</a>`).join('')}<a class="nav-cta" href="#enquire">Book a visit</a></nav>` : ''}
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

/** Running-track lanes: the Sportsville motif. A stadium bend drawn as lane lines. */
function trackSvg(cls = 'track') {
  const lanes = 6;
  let paths = '';
  for (let i = 0; i <= lanes; i++) {
    const y = 18 + i * 14;
    paths += `<path d="M0 ${y} H${1040 - i * 6} C${1240 - i * 4} ${y} ${1320 - i * 2} ${y + 60} ${1440} ${y + 70 + i * 4}" />`;
  }
  return `<svg class="${cls}" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true"><rect class="track-bed" x="0" y="10" width="1440" height="200"/>${paths}</svg>`;
}

function propertyPage({ slug, property: p }) {
  const u = p.unit, r = p.rental, loc = p.location, c = p.contact, proj = p.project;
  const th = p.theme ?? {};
  const accent = th.accent ?? SITE.defaultAccent;
  const accentDark = th.accentDark ?? SITE.defaultAccentDark;
  const motif = th.motif ?? 'none';
  const cover = coverImage(p);
  const canonical = new URL(`${slug}/`, SITE.baseUrl).href;
  const wa = c.whatsapp ?? (c.publishPhone ? c.phone : null);
  const waText = encodeURIComponent(`Hi, I saw your listing "${p.title}" and would like to arrange a visit.`);
  const waLink = wa ? `https://wa.me/${wa.replace(/\D/g, '')}?text=${waText}` : null;
  const available = ['ready', 'listed', 'draft'].includes(p.status) && has(r.expectedRent);
  const rentLine = inr(r.expectedRent);
  const floorText = has(u.floor) ? `${ordinal(u.floor)}${has(u.totalFloors) ? ` of ${u.totalFloors}` : ''}` : null;
  const tg = p.tenantGuide ?? {};
  const mainVid = p.media.videos[0];
  const today = new Date().toISOString().slice(0, 10);
  const availWhen = ['ready', 'listed', 'draft'].includes(p.status) && has(r.availableFrom) ? (r.availableFrom <= today ? 'Available now' : `Available from ${date(r.availableFrom)}`) : null;

  // ---- hero ----
  const hero = `
<section class="hero">
  <div class="hero-photo">
    ${cover ? `<img src="media/${esc(cover.file)}" alt="${esc(cover.alt)}" fetchpriority="high">` : `<div class="hero-art">${towerSvg({ floors: u.totalFloors ?? 23, unitFloor: u.floor })}</div>`}
  </div>
  <div class="hero-panel">
    <p class="where">${esc(proj.name)}, ${esc(loc.address.locality ?? loc.address.city)}</p>
    <h1>${esc(p.title.replace(/ at .*/, ''))}</h1>
    ${th.tagline ? `<p class="tagline">${esc(th.tagline)}</p>` : ''}
    <div class="price">
      ${rentLine ? `<p class="rent"><span class="amount">${rentLine}</span> a month</p>` : `<p class="rent">Rent on request</p>`}
      <p class="price-note">${[
        r.maintenanceIncluded ? 'Maintenance included' : null,
        has(r.securityDeposit) ? `${inr(r.securityDeposit)} deposit` : null,
        r.brokerage === 'none' ? 'No brokerage' : null,
      ].filter(has).map(esc).join('. ')}${r.maintenanceIncluded || has(r.securityDeposit) ? '.' : ''}</p>
    </div>
    <div class="hero-actions">
      ${waLink ? `<a class="btn btn-primary" href="${esc(waLink)}" rel="noopener">Message on WhatsApp</a>` : ''}
      ${mainVid ? `<a class="btn btn-quiet" href="#video">Watch the walkthrough</a>` : ''}
    </div>
    ${availWhen ? `<p class="avail"><span class="dot" aria-hidden="true"></span>${availWhen} for ${has(r.preferredTenants) ? r.preferredTenants.map((t) => TENANTS[t].toLowerCase()).join(', ') : 'tenants'}</p>` : ''}
  </div>
  ${motif === 'track' ? trackSvg('track hero-track') : ''}
</section>`;

  // ---- scoreboard ----
  const score = [
    [u.configuration, 'Home'],
    [has(u.carpetAreaSqft) ? Math.round(u.carpetAreaSqft).toLocaleString('en-IN') : null, 'sq ft carpet'],
    [has(u.bathrooms) ? String(u.bathrooms) : null, 'Bathrooms'],
    [floorText, 'Floor'],
    [has(u.parking?.covered) ? String(u.parking.covered) : null, 'Covered parking'],
    [{ unfurnished: 'None', 'semi-furnished': 'Semi', 'fully-furnished': 'Full' }[u.furnishing] ?? null, 'Furnishing'],
  ].filter(([v]) => has(v));
  const scoreboard = `<section class="scoreboard" aria-label="Key facts"><dl class="wrap">${score.map(([v, l]) => `<div><dd>${esc(v)}</dd><dt>${esc(l)}</dt></div>`).join('')}</dl></section>`;

  // ---- about ----
  const about = `
<section class="about wrap" id="about">
  <div class="about-text">
    <h2>The home</h2>
    ${paragraphs(p.description)}
  </div>
  ${has(p.highlights) ? `<ul class="highlights" aria-label="Highlights">${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
</section>`;

  // ---- gallery ----
  const imgs = p.media.images;
  const gallery = `
<section class="gallery wrap" id="photos">
  <div class="sec-head"><h2>Photos</h2><p>${imgs.length} photos taken in the flat. Tap any photo to enlarge.</p></div>
  ${imgs.length
    ? `<div class="mosaic">${imgs
        .map((im, i) => `<button class="tile${i === 0 ? ' tile-lead' : ''}" data-index="${i}" aria-label="Open photo: ${esc(im.alt)}"><img src="media/${esc(im.file)}" alt="${esc(im.alt)}" loading="lazy"><span class="tile-cap">${esc(im.alt)}</span></button>`)
        .join('')}</div>
      <dialog class="lightbox" aria-label="Photo viewer">
        <figure><img alt=""><figcaption></figcaption></figure>
        <button class="lb-prev" aria-label="Previous photo">‹</button>
        <button class="lb-next" aria-label="Next photo">›</button>
        <button class="lb-close" aria-label="Close">×</button>
      </dialog>
      <script type="application/json" id="gallery-data">${JSON.stringify(imgs.map((i) => ({ src: `media/${i.file}`, alt: i.alt }))).replace(/</g, '\\u003c')}</script>`
    : `<p class="empty">Photos are being taken. Message us and we'll send them on WhatsApp.</p>`}
</section>`;

  // ---- video ----
  const vids = p.media.videos;
  const moreVids = vids.slice(1);
  const ytBlock = (v, cls = '') => `<div class="yt ${cls}" data-id="${esc(v.youtubeId)}" data-title="${esc(v.title)}">
      <img src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/hqdefault.jpg" alt="" loading="lazy">
      <button class="yt-play" aria-label="Play video: ${esc(v.title)}"><svg viewBox="0 0 68 48" aria-hidden="true"><path d="M66.5 7.7A8.5 8.5 0 0 0 60.5 1.7C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4A8.5 8.5 0 0 0 1.5 7.7C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z"/><path d="M45 24 27 14v20z" fill="#fff"/></svg></button>
    </div>`;
  const video = mainVid
    ? `
<section class="video" id="video">
  <div class="wrap video-grid">
    <div class="video-copy">
      <h2>Walk through the flat</h2>
      <p>${esc(mainVid.title)}. Every room, the kitchen storage, the bathrooms and the balcony view, filmed in the flat.</p>
      <p><a href="https://youtu.be/${esc(mainVid.youtubeId)}" rel="noopener">Open on YouTube</a></p>
      ${moreVids.map((v) => `<div class="more-vid"><h3>${esc(v.title)}</h3>${ytBlock(v, 'yt-small')}</div>`).join('')}
    </div>
    ${ytBlock(mainVid, 'yt-main')}
  </div>
</section>`
    : '';

  // ---- details ----
  const detailRows = [
    ['Configuration', u.configuration],
    ['Bedrooms', u.bedrooms],
    ['Bathrooms', u.bathrooms],
    ['Balconies', u.balconies],
    ['Carpet area', sqft(u.carpetAreaSqft)],
    ['Tower', u.tower],
    ['Floor', floorText],
    ['Facing', cap(u.facing)],
    ['View', u.view],
    ['Furnishing', cap(u.furnishing)],
    ['Flooring', u.flooring],
    ['Car parking', [has(u.parking?.covered) ? `${u.parking.covered} covered` : null, has(u.parking?.open) ? `${u.parking.open} open` : null].filter(has).join(', ') || null],
    ['Power backup', { none: 'None', 'lifts-and-common': 'Lifts and common areas', partial: 'Inverter in the flat, generator for lifts', full: 'Full' }[u.powerBackup] ?? null],
    ['Water', u.waterSupply],
    ['Ready since', date(u.possessionDate)],
  ].filter(([, v]) => has(v));
  const leaseRows = [
    ['Monthly rent', rentLine ?? 'On request'],
    ['Security deposit', inr(r.securityDeposit)],
    ['Maintenance', r.maintenanceIncluded === true ? 'Included in rent' : inr(r.maintenanceMonthly) ? `${inr(r.maintenanceMonthly)} per month, paid by tenant` : null],
    ['Available from', r.availableFrom && r.availableFrom <= new Date().toISOString().slice(0, 10) ? 'Now' : date(r.availableFrom)],
    ['Agreement', has(r.leaseTermMonths) ? `${r.leaseTermMonths}-month leave and licence, registered` : null],
    ['Lock-in', has(r.lockInMonths) ? `${r.lockInMonths} months` : null],
    ['Notice period', has(r.noticeMonths) ? `${r.noticeMonths} month${r.noticeMonths === 1 ? '' : 's'}` : null],
    ['Increase on renewal', has(r.annualEscalationPercent) ? `${r.annualEscalationPercent}%` : null],
    ['Preferred tenants', has(r.preferredTenants) ? r.preferredTenants.map((t) => TENANTS[t]).join(', ') : null],
    ['Pets', r.petsAllowed == null ? null : r.petsAllowed ? 'Allowed' : 'Not allowed'],
    ['Non-veg food', r.nonVegAllowed == null ? null : r.nonVegAllowed ? 'Allowed' : 'Not allowed'],
    ['Brokerage', { none: 'None, listed by the owner', 'one-month': 'One month rent', 'fifteen-days': '15 days rent', negotiable: 'Negotiable' }[r.brokerage] ?? null],
  ].filter(([, v]) => has(v));
  const table = (rows) => `<dl class="spec">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const details = `
<section class="details wrap" id="details">
  <div class="details-grid">
    <div>
      <h2>Inside the flat</h2>
      ${table(detailRows)}
    </div>
    <div>
      <h2>Rent and lease</h2>
      ${table(leaseRows)}
      ${has(u.floor) ? `<figure class="tower-fig">${towerSvg({ floors: u.totalFloors ?? 23, unitFloor: u.floor })}<figcaption>${esc(u.tower ?? '')}${has(u.floor) ? `, ${ordinal(u.floor)} floor` : ''}</figcaption></figure>` : ''}
    </div>
  </div>
  <div class="included">
    ${has(u.furnishingItems) ? `<div><h3>Already in the flat</h3><ul class="ticks">${u.furnishingItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}
    ${has(p.amenities.unit) ? `<div><h3>Fittings and finishes</h3><ul class="ticks">${p.amenities.unit.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}
  </div>
</section>`;

  // ---- society ----
  const projectRows = [
    ['Developer', proj.developer],
    ['RERA', proj.reraNumber],
    ['Towers', has(proj.towers) ? `${proj.towers}, ${proj.floorsPerTower ?? ''}`.replace(/, $/, '') : null],
    ['Land', has(proj.landAreaAcres) ? `${proj.landAreaAcres} acres` : null],
    ['Homes', proj.totalUnits],
  ].filter(([, v]) => has(v));
  const clubCharge = (tg.charges ?? []).find((x) => /gym|pool/i.test(x.name));
  const society = `
<section class="society" id="society">
  ${motif === 'track' ? trackSvg('track band-track') : ''}
  <div class="wrap society-inner">
    <div class="society-head">
      <h2>Life at ${esc(proj.name)}</h2>
      ${proj.intro ? `<p>${esc(proj.intro)}</p>` : ''}
      ${clubCharge && has(clubCharge.amount) && clubCharge.amount > 0 ? `<p class="club-fee"><strong>${inr(clubCharge.amount)}</strong>${clubCharge.per ? ` per ${esc(clubCharge.per)}` : ''} for ${esc(clubCharge.name.toLowerCase())}${clubCharge.paidTo === 'society' ? ', paid to the society' : ''}.</p>` : ''}
      ${table(projectRows)}
    </div>
    <ul class="amenities">${p.amenities.society.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
  </div>
</section>`;

  // ---- moving in ----
  const moving = has(tg.requirements) || has(tg.charges) || has(tg.notes)
    ? `
<section class="moving wrap" id="moving-in">
  <div class="sec-head"><h2>Moving in</h2><p>What the society asks of every tenant${tg.checkedOn ? `, as of ${date(tg.checkedOn)}` : ''}. We help with the paperwork.</p></div>
  <div class="moving-grid">
    ${has(tg.requirements) ? `<div class="steps"><h3>Paperwork and registration</h3><ol>${tg.requirements.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
    <div>
      ${has(tg.charges) ? `<h3>Society charges</h3><dl class="charges">${tg.charges
        .map((x) => `<div><dt>${esc(x.name)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</dt><dd>${x.amount === 0 ? (x.paidTo === 'owner' ? 'Paid by owner' : 'Free') : has(x.amount) ? `${inr(x.amount)}${x.per ? `<small>per ${esc(x.per)}</small>` : ''}` : 'As per society'}</dd></div>`)
        .join('')}</dl>` : ''}
      ${has(tg.notes) ? `<h3>Good to know</h3><ul class="notes">${tg.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    </div>
  </div>
</section>`
    : '';

  // ---- location ----
  const q = has(loc.geo.lat) && has(loc.geo.lng) ? `${loc.geo.lat},${loc.geo.lng}` : [loc.address.line?.startsWith(proj.name) ? null : proj.name, loc.address.line, loc.address.city].filter(has).join(', ');
  const byCat = Object.keys(NEARBY).map((k) => [k, loc.nearby.filter((n) => n.category === k)]).filter(([, list]) => list.length);
  const location = `
<section class="location wrap" id="location">
  <div class="sec-head"><h2>Where it is</h2><p>${esc([loc.address.line, loc.address.city, loc.address.pincode].filter(has).join(', '))}</p></div>
  <div class="loc-grid">
    <div class="map">
      <iframe title="Map of ${esc(proj.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed"></iframe>
      ${loc.mapsUrl ? `<a class="map-link" href="${esc(loc.mapsUrl)}" rel="noopener">Open in Google Maps</a>` : ''}
    </div>
    <div class="nearby">
      ${byCat.map(([k, list]) => `<div class="near-group"><h3>${NEARBY[k]}</h3><ul>${list.map((n) => `<li><span>${esc(n.name)}</span><span class="dist">${has(n.distanceKm) ? `${n.distanceKm} km` : has(n.travelMinutes) ? `${n.travelMinutes} min` : ''}</span></li>`).join('')}</ul></div>`).join('')}
    </div>
  </div>
</section>`;

  // ---- enquire ----
  const showPhone = c.publishPhone && c.phone;
  const enquire = `
<section class="enquire" id="enquire">
  <div class="wrap enquire-inner">
    <div>
      <h2>${p.status === 'rented' ? 'This home is rented' : 'Come and see it'}</h2>
      <p>${p.status === 'rented'
        ? 'Message us to hear when it becomes available again.'
        : `Message ${esc(c.name ?? 'the owner')} on WhatsApp with your move-in date and who will live here. Visits are by appointment with one day's notice, weekends included.`}</p>
    </div>
    <div class="enquire-actions">
      ${waLink ? `<a class="btn btn-primary" href="${esc(waLink)}" rel="noopener">Message on WhatsApp</a>` : ''}
      ${showPhone ? `<a class="btn btn-line" href="tel:${esc(c.phone)}">Call ${esc(c.phone.replace(/^\+91/, '+91 '))}</a>` : ''}
    </div>
  </div>
</section>`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Apartment',
    name: p.title,
    description: p.summary ?? undefined,
    url: canonical,
    numberOfRooms: u.bedrooms ?? undefined,
    numberOfBathroomsTotal: u.bathrooms ?? undefined,
    floorSize: has(u.carpetAreaSqft) ? { '@type': 'QuantitativeValue', value: u.carpetAreaSqft, unitCode: 'FTK' } : undefined,
    address: { '@type': 'PostalAddress', streetAddress: loc.address.line ?? undefined, addressLocality: loc.address.city, addressRegion: loc.address.state, postalCode: loc.address.pincode ?? undefined, addressCountry: 'IN' },
    geo: has(loc.geo.lat) ? { '@type': 'GeoCoordinates', latitude: loc.geo.lat, longitude: loc.geo.lng } : undefined,
    image: imgs.map((i) => new URL(`${slug}/media/${i.file}`, SITE.baseUrl).href),
    amenityFeature: p.amenities.society.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })),
    offers: has(r.expectedRent) ? { '@type': 'Offer', price: r.expectedRent, priceCurrency: 'INR', availability: p.status === 'rented' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' } : undefined,
  };

  const nav = [['photos', 'Photos'], mainVid ? ['video', 'Video'] : null, ['details', 'Details'], ['society', 'Society'], has(tg.requirements) ? ['moving-in', 'Moving in'] : null, ['location', 'Location']].filter(Boolean);
  return page({
    title: `${p.title} | ${SITE.name}`,
    description: p.summary ?? p.title,
    accent, accentDark, secondary: th.secondary, ink: th.ink,
    canonical,
    ogImage: cover ? new URL(`${slug}/media/${cover.file}`, SITE.baseUrl).href : null,
    jsonLd,
    depth: 1,
    nav,
    body: hero + scoreboard + about + gallery + video + details + society + moving + location + enquire,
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
      const bits = [u.configuration, sqft(u.carpetAreaSqft), cap(u.furnishing)].filter(has);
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

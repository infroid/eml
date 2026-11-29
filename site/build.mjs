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
function page({ title, description, body, accent, accentDark, canonical, ogImage, jsonLd, depth }) {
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
  ${depth ? `<nav aria-label="Sections"><a href="#photos">Photos</a><a href="#video">Video</a><a href="#details">Details</a><a href="#location">Location</a><a class="nav-cta" href="#enquire">Book a visit</a></nav>` : ''}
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

function propertyPage({ slug, property: p, research }) {
  const u = p.unit, r = p.rental, loc = p.location, c = p.contact;
  const accent = p.theme?.accent ?? SITE.defaultAccent;
  const accentDark = p.theme?.accentDark ?? SITE.defaultAccentDark;
  const cover = coverImage(p);
  const canonical = new URL(`${slug}/`, SITE.baseUrl).href;
  const wa = c.whatsapp ?? c.phone;
  const waText = encodeURIComponent(`Hi, I saw your listing "${p.title}" and would like to arrange a visit.`);
  const waLink = wa ? `https://wa.me/${wa.replace(/\D/g, '')}?text=${waText}` : null;
  const available = ['ready', 'listed'].includes(p.status);

  const facts = [
    [u.configuration, 'Configuration'],
    [sqft(u.carpetAreaSqft), 'Carpet area'],
    [has(u.bathrooms) ? `${u.bathrooms}` : null, u.bathrooms === 1 ? 'Bathroom' : 'Bathrooms'],
    [has(u.floor) ? `${ordinal(u.floor)}${has(u.totalFloors) ? ` of ${u.totalFloors}` : ''}` : null, 'Floor'],
    [cap(u.furnishing), 'Furnishing'],
    [has(u.parking?.covered) ? `${u.parking.covered} covered` : null, 'Car parking'],
    [has(u.facing) ? cap(u.facing) : null, 'Facing'],
  ].filter(([v]) => has(v));

  const rentLine = inr(r.expectedRent);
  const hero = `
<section class="hero ${cover ? 'has-photo' : 'no-photo'}">
  <div class="hero-media">
    ${cover
      ? `<img src="media/${esc(cover.file)}" alt="${esc(cover.alt)}" fetchpriority="high">`
      : `<div class="hero-art">${towerSvg({ floors: u.totalFloors ?? 23, unitFloor: u.floor })}</div>`}
  </div>
  <div class="hero-copy">
    <p class="where">${esc([loc.address.locality, loc.address.city].filter(has).join(', '))}</p>
    <h1>${esc(p.title)}</h1>
    ${p.summary ? `<p class="lede">${esc(p.summary)}</p>` : ''}
  </div>
  <aside class="rent-card" aria-label="Rent and availability">
    <p class="status status-${esc(p.status)}">${esc(STATUS[p.status])}</p>
    ${rentLine
      ? `<p class="rent"><span class="amount">${rentLine}</span><span class="per">per month</span></p>`
      : `<p class="rent rent-tbc">Rent on request</p>`}
    <dl class="terms">
      ${has(r.securityDeposit) ? `<div><dt>Deposit</dt><dd>${inr(r.securityDeposit)}</dd></div>` : ''}
      ${has(r.maintenanceIncluded) ? `<div><dt>Maintenance</dt><dd>${r.maintenanceIncluded ? 'Included' : has(r.maintenanceMonthly) ? `${inr(r.maintenanceMonthly)}/mo extra` : 'Extra'}</dd></div>` : ''}
      ${has(r.availableFrom) ? `<div><dt>Move in</dt><dd>${date(r.availableFrom)}</dd></div>` : ''}
      ${r.brokerage === 'none' ? `<div><dt>Brokerage</dt><dd>None</dd></div>` : ''}
    </dl>
    ${waLink && available ? `<a class="btn btn-primary" href="${esc(waLink)}" rel="noopener">Message on WhatsApp</a>` : `<a class="btn btn-primary" href="#enquire">Book a visit</a>`}
  </aside>
</section>`;

  const factsStrip = facts.length
    ? `<section class="facts" aria-label="Key facts"><dl>${facts.map(([v, l]) => `<div><dd>${esc(v)}</dd><dt>${esc(l)}</dt></div>`).join('')}</dl></section>`
    : '';

  const about = `
<section class="about wrap" id="about">
  <div class="about-text">
    <h2>About this home</h2>
    ${paragraphs(p.description)}
  </div>
  ${has(p.highlights) ? `<ul class="highlights">${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
</section>`;

  const imgs = p.media.images;
  const gallery = `
<section class="gallery wrap" id="photos">
  <h2>Photos</h2>
  ${imgs.length
    ? `<div class="mosaic">${imgs
        .map((im, i) => `<button class="tile${i === 0 ? ' tile-lead' : ''}" data-index="${i}" aria-label="Open photo: ${esc(im.alt)}"><img src="media/${esc(im.file)}" alt="${esc(im.alt)}" loading="lazy"></button>`)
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

  const vids = p.media.videos;
  const video = `
<section class="video wrap" id="video">
  <h2>Walkthrough</h2>
  ${vids.length
    ? vids
        .map(
          (v) => `<div class="yt" data-id="${esc(v.youtubeId)}" data-title="${esc(v.title)}">
      <img src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/hqdefault.jpg" alt="" loading="lazy">
      <button class="yt-play" aria-label="Play video: ${esc(v.title)}"><svg viewBox="0 0 68 48" aria-hidden="true"><path d="M66.5 7.7A8.5 8.5 0 0 0 60.5 1.7C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4A8.5 8.5 0 0 0 1.5 7.7C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z"/><path d="M45 24 27 14v20z" fill="#fff"/></svg></button>
      <p class="yt-title">${esc(v.title)}</p>
    </div>`,
        )
        .join('')
    : `<p class="empty">A video walkthrough is coming soon.</p>`}
</section>`;

  const detailRows = [
    ['Configuration', u.configuration],
    ['Bedrooms', u.bedrooms],
    ['Bathrooms', u.bathrooms],
    ['Balconies', u.balconies],
    ['Carpet area', sqft(u.carpetAreaSqft)],
    ['Built-up area', sqft(u.builtUpAreaSqft)],
    ['Tower', u.tower],
    ['Floor', has(u.floor) ? `${ordinal(u.floor)}${has(u.totalFloors) ? ` of ${u.totalFloors}` : ''}` : null],
    ['Facing', cap(u.facing)],
    ['View', u.view],
    ['Furnishing', cap(u.furnishing)],
    ['Flooring', u.flooring],
    ['Car parking', [has(u.parking?.covered) ? `${u.parking.covered} covered` : null, has(u.parking?.open) ? `${u.parking.open} open` : null].filter(has).join(', ') || null],
    ['Two-wheeler parking', u.parking?.twoWheeler == null ? null : u.parking.twoWheeler ? 'Yes' : 'No'],
    ['Power backup', { none: 'None', 'lifts-and-common': 'Lifts and common areas', partial: 'Partial', full: 'Full' }[u.powerBackup] ?? null],
    ['Water', u.waterSupply],
    ['Piped gas', u.gasPipeline == null ? null : u.gasPipeline ? 'Yes' : 'No'],
  ].filter(([, v]) => has(v));

  const leaseRows = [
    ['Monthly rent', rentLine ?? 'On request'],
    ['Security deposit', inr(r.securityDeposit)],
    ['Maintenance', r.maintenanceIncluded === true ? 'Included in rent' : inr(r.maintenanceMonthly) ? `${inr(r.maintenanceMonthly)} per month, paid by tenant` : null],
    ['Available from', date(r.availableFrom)],
    ['Agreement', has(r.leaseTermMonths) ? `${r.leaseTermMonths}-month leave and licence` : null],
    ['Lock-in', has(r.lockInMonths) ? `${r.lockInMonths} months` : null],
    ['Notice period', has(r.noticeMonths) ? `${r.noticeMonths} month${r.noticeMonths === 1 ? '' : 's'}` : null],
    ['Yearly increase', has(r.annualEscalationPercent) ? `${r.annualEscalationPercent}% on renewal` : null],
    ['Preferred tenants', has(r.preferredTenants) ? r.preferredTenants.map((t) => TENANTS[t]).join(', ') : null],
    ['Pets', r.petsAllowed == null ? null : r.petsAllowed ? 'Allowed' : 'Not allowed'],
    ['Non-veg food', r.nonVegAllowed == null ? null : r.nonVegAllowed ? 'Allowed' : 'Not allowed'],
    ['Brokerage', { none: 'None, owner listed', 'one-month': 'One month rent', 'fifteen-days': '15 days rent', negotiable: 'Negotiable' }[r.brokerage] ?? null],
  ].filter(([, v]) => has(v));

  const table = (rows) => `<dl class="spec">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

  const details = `
<section class="details wrap" id="details">
  <div class="details-grid">
    <div>
      <h2>The home</h2>
      ${detailRows.length ? table(detailRows) : `<p class="empty">Size, floor and furnishing details are being confirmed.</p>`}
      ${has(u.furnishingItems) ? `<h3>What's included</h3><ul class="ticks">${u.furnishingItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
      ${has(p.amenities.unit) ? `<h3>Inside the flat</h3><ul class="ticks">${p.amenities.unit.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
    </div>
    <div>
      <h2>Lease terms</h2>
      ${table(leaseRows)}
      ${has(u.floor) || has(u.totalFloors) ? `<figure class="tower-fig">${towerSvg({ floors: u.totalFloors ?? 23, unitFloor: u.floor })}<figcaption>${has(u.tower) ? `Tower ${esc(u.tower)}, ` : ''}${has(u.floor) ? `${ordinal(u.floor)} floor` : ''}</figcaption></figure>` : ''}
    </div>
  </div>
</section>`;

  const proj = p.project;
  const projectRows = [
    ['Society', proj.name],
    ['Developer', proj.developer],
    ['RERA number', proj.reraNumber],
    ['Towers', proj.towers],
    ['Height', proj.floorsPerTower],
    ['Land', has(proj.landAreaAcres) ? `${proj.landAreaAcres} acres` : null],
    ['Homes', proj.totalUnits],
    ['Possession', proj.possession],
  ].filter(([, v]) => has(v));

  const society = `
<section class="society" id="society">
  <div class="wrap">
    <h2>Life at ${esc(proj.name)}</h2>
    <div class="society-grid">
      <ul class="amenities">${p.amenities.society.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      ${table(projectRows)}
    </div>
  </div>
</section>`;

  const q = has(loc.geo.lat) && has(loc.geo.lng) ? `${loc.geo.lat},${loc.geo.lng}` : [loc.address.line?.startsWith(proj.name) ? null : proj.name, loc.address.line, loc.address.city].filter(has).join(', ');
  const byCat = Object.keys(NEARBY)
    .map((k) => [k, loc.nearby.filter((n) => n.category === k)])
    .filter(([, list]) => list.length);
  const location = `
<section class="location wrap" id="location">
  <h2>Location</h2>
  <p class="addr">${esc([loc.address.line, loc.address.city, loc.address.pincode].filter(has).join(', '))}</p>
  <div class="loc-grid">
    <div class="map">
      <iframe title="Map of ${esc(proj.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed"></iframe>
      ${loc.mapsUrl ? `<a class="map-link" href="${esc(loc.mapsUrl)}" rel="noopener">Open in Google Maps</a>` : ''}
    </div>
    <div class="nearby">
      ${byCat
        .map(
          ([k, list]) => `<div class="near-group"><h3>${NEARBY[k]}</h3><ul>${list
            .map((n) => `<li><span>${esc(n.name)}</span><span class="dist">${has(n.distanceKm) ? `${n.distanceKm} km` : has(n.travelMinutes) ? `${n.travelMinutes} min` : ''}</span></li>`)
            .join('')}</ul></div>`,
        )
        .join('')}
    </div>
  </div>
</section>`;

  const showPhone = c.publishPhone && c.phone;
  const enquire = `
<section class="enquire" id="enquire">
  <div class="wrap enquire-inner">
    <div>
      <h2>${available ? 'See it in person' : STATUS[p.status]}</h2>
      <p>${available
        ? `Message ${esc(c.name ?? 'the owner')} on WhatsApp with your move-in date and who will live here. We usually reply the same day and can show the flat on weekends.`
        : p.status === 'rented'
          ? 'This home is currently rented. Message us to hear when it becomes available.'
          : 'Full details and photos are on the way. Message us and we will share them as soon as they are ready.'}</p>
    </div>
    <div class="enquire-actions">
      ${waLink ? `<a class="btn btn-light" href="${esc(waLink)}" rel="noopener">Message on WhatsApp</a>` : ''}
      ${showPhone ? `<a class="btn btn-ghost" href="tel:${esc(c.phone)}">Call ${esc(c.phone)}</a>` : ''}
      ${c.email ? `<a class="btn btn-ghost" href="mailto:${esc(c.email)}?subject=${encodeURIComponent(p.title)}">Email</a>` : ''}
      ${!waLink && !showPhone && !c.email ? `<p class="empty">Contact details will be added here shortly.</p>` : ''}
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
    address: {
      '@type': 'PostalAddress',
      streetAddress: loc.address.line ?? undefined,
      addressLocality: loc.address.city,
      addressRegion: loc.address.state,
      postalCode: loc.address.pincode ?? undefined,
      addressCountry: 'IN',
    },
    geo: has(loc.geo.lat) ? { '@type': 'GeoCoordinates', latitude: loc.geo.lat, longitude: loc.geo.lng } : undefined,
    image: imgs.map((i) => new URL(`${slug}/media/${i.file}`, SITE.baseUrl).href),
    amenityFeature: p.amenities.society.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })),
    offers: has(r.expectedRent)
      ? { '@type': 'Offer', price: r.expectedRent, priceCurrency: 'INR', availability: available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', availabilityStarts: r.availableFrom ?? undefined }
      : undefined,
  };

  return page({
    title: `${p.title} | ${SITE.name}`,
    description: p.summary ?? p.title,
    accent,
    accentDark,
    canonical,
    ogImage: cover ? new URL(`${slug}/media/${cover.file}`, SITE.baseUrl).href : null,
    jsonLd,
    depth: 1,
    body: hero + factsStrip + about + gallery + video + details + society + location + enquire,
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

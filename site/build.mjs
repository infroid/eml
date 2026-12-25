// Builds the static EaseMyLease website into dist/.
//   dist/index.html                     home (tenants): search, homes
//   dist/owners/index.html              for owners (the only page with WhatsApp)
//   dist/privacy/index.html             privacy policy (required by Google sign-in)
//   dist/<city>/index.html              homes in one city
//   dist/<city>/<category>/index.html   homes of one type in one city
//   dist/<slug>/index.html              one page per property (+ media/)
//   dist/listings.json                  listings index the pages are built from
//   dist/eml.css, dist/eml.js           the design system, shared with the listing pages (worker/src/views.ts)
//   dist/sitemap.xml
// The look lives in design/ (see design/README.md); this file only maps data to it. Run: npm run build
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson } from '../scripts/lib.mjs';
import { inlineSvg } from '../scripts/brand.mjs';
import { css, js, version } from '../scripts/design.mjs';
import * as D from '../design/html.ts';

const { esc, has, inr } = D;
const SITE = readJson(join(ROOT, 'site', 'site.config.json'));
const DIST = join(ROOT, 'dist');
const LOGO = inlineSvg('EaseMyLease.svg', 'eml-logo');
const MARK = inlineSvg('symbol.svg', 'eml-mark');
const ICONS = ['favicon.svg', 'favicon.ico', 'web/apple-touch-icon.png', 'web/icon-192.png', 'web/icon-512.png', 'web/share.png', 'web/site.webmanifest'];

// ---------- helpers ----------
const abs = (path) => new URL(path, SITE.baseUrl).href;
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][n % 100] ?? 'th');
/** "Hinjewadi Phase 3 (Maan)" reads better without the bracket. */
const plain = (s) => (has(s) ? String(s).replace(/\s*\(.*\)$/, '') : null);
/** Kept short enough to read on a phone: "Shown, checked 29 November 2026". */
const checked = (what, d) => (has(d) ? `${what}, checked ${D.longDate(d)}.` : `${what}.`);

// depth = folder levels below the site root (0 = /, 1 = /owners/, 2 = /pune/residential/).
// Links between static pages are relative so the site also works from a sub-path (GitHub Pages mirror).
const upTo = (depth) => (depth ? '../'.repeat(depth) : './');
const page = ({ path, depth, image, ...o }) => D.page({ logo: LOGO, version, up: upTo(depth), canonical: abs(path), image: abs(image ?? 'icons/share.png'), ...o });

// ---------- cities and categories ----------
const CAT = Object.fromEntries(SITE.categories.map((c) => [c.slug, c]));
const TYPES = SITE.categories.map((c) => [c.slug, c.name]);
let CITIES = []; // filled in the build step: config cities plus any city a property uses
const RESERVED = new Set(['owners', 'privacy', 'icons', 'app', 'browse', 'l', 'listings.json', 'sitemap.xml', 'eml.css', 'eml.js']);
const cityOf = (p) => ({ slug: slugify(p.location.address.city), name: p.location.address.city });
const search = (values, bar) => D.searchForm({ cities: CITIES.map((c) => c.name), types: TYPES, values, bar });

// WhatsApp appears only on /owners/ (docs/decisions.md): the owners' community, never a tenant enquiry.
const COMM = SITE.community ?? {};
const ownersGroup = () => COMM.ownersUrl ?? COMM.communityUrl ?? `https://wa.me/${String(SITE.contactWhatsapp ?? '').replace(/\D/g, '')}?text=${encodeURIComponent('Hi, I own a property and would like to join the EaseMyLease owners group.')}`;

// ---------- listings index (also written to dist/listings.json) ----------
const coverImage = (p) => p.media.images.find((i) => i.cover) ?? p.media.images[0] ?? null;
const nameOf = (p) => (has(p.unit.configuration) && has(p.project.name) ? `${p.unit.configuration} at ${p.project.name}` : p.title);

function toListing({ slug, property: p, listings }) {
  const u = p.unit, r = p.rental, cover = coverImage(p);
  const today = new Date().toISOString().slice(0, 10);
  const available = ['ready', 'listed'].includes(p.status); // drafts are still being filled in
  const area = u.carpetWithBalconiesSqft ?? u.carpetAreaSqft ?? u.superBuiltUpAreaSqft ?? null;
  return {
    slug,
    url: `${slug}/`,
    title: p.title,
    name: nameOf(p),
    city: cityOf(p).name,
    citySlug: cityOf(p).slug,
    category: p.category ?? 'residential',
    propertyType: u.propertyType ?? null,
    project: p.project.name,
    locality: plain(p.location.address.locality),
    configuration: u.configuration ?? null,
    bedrooms: u.bedrooms ?? null,
    bathrooms: u.bathrooms ?? null,
    furnishing: u.furnishing ?? null,
    areaSqft: has(area) ? Math.round(area) : null,
    areaKind: has(u.carpetWithBalconiesSqft) ? 'carpet with balconies' : has(u.carpetAreaSqft) ? 'carpet' : has(u.superBuiltUpAreaSqft) ? 'super built-up' : null,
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
const STATE = { draft: 'Coming soon', paused: 'Paused', rented: 'Rented' };
const toCard = (l, up) => ({
  url: up + l.url, slug: l.slug, photo: l.cover ? up + l.cover : null, alt: l.coverAlt, name: l.name, rent: l.rent,
  detail: [l.locality ?? l.city, D.sqft(l.areaSqft)].filter(has).join(', '),
  badge: l.available ? undefined : (STATE[l.status] ?? 'Not available'),
});
const newestFirst = (a, b) => b.available - a.available || b.updated.localeCompare(a.updated);

// ---------- property page ----------
const labels = (a) => (a?.length ? a.map((f) => f.label) : null); // an empty list means: use the full one
const PLACE = { work: 3, school: 2, hospital: 2, shopping: 2, transit: 2, leisure: 2 }; // how many of each kind to show

function propertyPage({ slug, property: p, listings }) {
  const u = p.unit, r = p.rental, loc = p.location, c = p.contact, proj = p.project;
  const tg = p.tenantGuide ?? {}, th = p.theme ?? {};
  const cover = coverImage(p);
  const listing = toListing({ slug, property: p, listings });
  const city = cityOf(p);
  const open = listing.available;
  const imgs = [...p.media.images].sort((a, b) => (b === cover) - (a === cover));
  const sourceDate = (field) => p.sources?.filter((s) => s.fields?.includes(field)).map((s) => s.accessed).sort().at(-1);
  const lead = [
    [plain(loc.address.locality), city.name].filter(has).join(', '),
    [has(u.floor) ? `${ordinal(u.floor)} floor` : null, has(u.furnishing) ? u.furnishing.replace('-', '\u2011') : null, has(u.balconies) ? D.plural(u.balconies, 'balcony', 'balconies') : null].filter(has).join(', '),
  ].filter(has).map((s) => s.charAt(0).toUpperCase() + s.slice(1) + '.').join(' ');

  // Live portal listings (listings.json). A rented home links nowhere.
  const live = open ? (listings?.platforms ?? []).filter((l) => l.status === 'live' && /^https:\/\//.test(l.url ?? '')) : [];

  // Society guide, folded: costs, papers, day-to-day living, numbers. All from society notices, with the date checked.
  const fromSociety = checked('From the society’s notices', tg.checkedOn) + ' They can change.';
  const charge = (x) => (x.amount === 0 ? (x.paidTo === 'owner' ? 'Included in the rent' : 'Free') : has(x.amount) ? `${inr(x.amount)}${x.per ? ` a ${x.per.replace(' per ', ', each ')}` : ''}` : 'Set by the society');
  const small = (s) => (has(s) ? `<small>${esc(s)}</small>` : '');
  const tel = (n) => D.link(n, `tel:${n.replace(/[^\d+]/g, '')}`);
  const near = Object.entries(PLACE).flatMap(([k, n]) => (loc.nearby ?? []).filter((x) => x.category === k).slice(0, n)).map((n) => ({ ...n, name: plain(n.name) }));
  const folds = [
    D.more('Costs besides the rent', has(tg.charges) ? D.facts(tg.charges.map((x) => [{ html: esc(x.name) + small(x.note) }, charge(x)])) + D.hint(fromSociety) : ''),
    D.more('Papers you will need', D.items(tg.requirements ?? [], true)),
    D.more('Living here', (tg.living ?? []).map((g) => `<h3 class="eml-subheading">${esc(g.title)}</h3><ul class="eml-list">${g.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')),
    D.more('Numbers to keep', has(tg.contacts) ? D.facts(tg.contacts.map((x) => [{ html: esc(x.label) + small(x.note) }, { html: [has(x.phone) ? tel(x.phone) : '', has(x.email) ? D.link(x.email, `mailto:${x.email}`) : ''].filter(Boolean).join('<br>') }]), 'contacts') + D.hint(checked('From the society’s notices', tg.checkedOn)) : '', !open),
    D.more('Before you move in', D.items(tg.notes ?? [], true)),
  ].join('');

  const q = has(loc.geo.lat) && has(loc.geo.lng) ? `${loc.geo.lat},${loc.geo.lng}` : [proj.name, loc.address.line, city.name].filter(has).join(', ');
  const map = `<section><h2 class="eml-heading">Where it is</h2><iframe class="eml-map" title="Map of ${esc(proj.name ?? p.title)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&amp;z=14&amp;output=embed"></iframe>${loc.mapsUrl ? `<p class="eml-hint">${D.link('Open in Google Maps', loc.mapsUrl, 'rel="noopener"')}</p>` : ''}</section>`;
  const phone = c.publishPhone && c.phone ? c.phone : null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Apartment',
    name: p.title,
    description: p.summary ?? undefined,
    url: abs(`${slug}/`),
    numberOfRooms: u.bedrooms ?? undefined,
    numberOfBathroomsTotal: u.bathrooms ?? undefined,
    floorSize: has(u.carpetWithBalconiesSqft ?? u.carpetAreaSqft) ? { '@type': 'QuantitativeValue', value: u.carpetWithBalconiesSqft ?? u.carpetAreaSqft, unitCode: 'FTK' } : undefined,
    address: { '@type': 'PostalAddress', streetAddress: loc.address.line ?? undefined, addressLocality: loc.address.city, addressRegion: loc.address.state, postalCode: loc.address.pincode ?? undefined, addressCountry: 'IN' },
    geo: has(loc.geo.lat) ? { '@type': 'GeoCoordinates', latitude: loc.geo.lat, longitude: loc.geo.lng } : undefined,
    image: imgs.map((i) => abs(`${slug}/media/${i.file}`)),
    amenityFeature: p.amenities.society.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })),
    offers: has(r.expectedRent) ? { '@type': 'Offer', price: r.expectedRent, priceCurrency: 'INR', availability: open ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' } : undefined,
  };

  return page({
    title: `${p.title} | ${SITE.name}`,
    description: p.summary ?? p.title,
    path: `${slug}/`,
    image: cover ? `${slug}/media/${cover.file}` : undefined,
    jsonLd,
    depth: 1,
    dock: open && phone && has(r.expectedRent) ? D.callBar(r.expectedRent, phone) : '',
    body: D.homeBody({
      title: nameOf(p), lead,
      back: { label: `All homes in ${city.name}`, href: `../${city.slug}/` },
      photos: D.arrange(imgs.map((i) => ({ src: `media/${i.file}`, alt: i.alt, room: i.room }))),
      videos: p.media.videos,
      unit: u, rental: r, project: proj,
      inside: labels(th.flatFeatures) ?? u.furnishingItems ?? [],
      society: { name: proj.name, amenities: labels(th.societyFeatures) ?? p.amenities.society },
      nearby: near, nearbyNote: near.some((n) => has(n.travelMinutes)) ? checked('Driving times from Google Maps', sourceDate('location.nearby')) : undefined,
      folds, after: map,
      phone, portals: live.map((l) => ({ name: D.PORTALS[l.platform] ?? l.platform, url: l.url })),
      open, state: open ? undefined : (STATE[p.status] ?? 'Not available'),
      saveAs: open ? toCard(listing, '../') : undefined,
    }),
  });
}

// ---------- home (tenants) ----------
// Homes from this repository are in the page; homes listed in the owner app are added by design/page.ts.
const NONE = ['No home is open right now', 'New homes appear here as soon as an owner lists one.'];
const listYours = (up) => D.button('List your home', { href: '/app/', size: 'lg' }) + ` ${D.button('How it works for owners', { href: `${up}owners/`, variant: 'plain', size: 'lg' })}`;

function homePage(all) {
  const up = './';
  const open = all.filter((l) => l.available);
  const first = open[0] ?? all[0];
  const rest = open.slice(1, 5);
  const shapes = ['', '', 'wide', 'tall'];
  return page({
    title: `${SITE.name}: rent from owners, not brokers`,
    description: `${SITE.tagline} ${SITE.intro}`,
    path: '',
    depth: 0,
    current: 'homes',
    jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.baseUrl, slogan: SITE.tagline, logo: abs('icons/icon-512.png') },
    body: `
<section class="eml-wrap"><div class="eml-split eml-start"><div class="eml-stack wide"><div class="eml-stack tight"><h1 class="eml-display">Find a home, talk to its owner</h1><p class="eml-lead">Every home here is listed by the person who owns it. No brokerage for you, none for them.</p></div>${search({ city: CITIES[0]?.name })}</div>
${first ? D.photoHero(toCard(first, up)) : ''}</div></section>
<section class="eml-wrap eml-section"><div class="eml-head" data-live-show${rest.length ? '' : ' hidden'}><h2 class="eml-heading">${open.length ? 'More homes' : 'Homes open now'}</h2>${D.link('See all homes', '/browse')}</div>
<div class="eml-stagger" data-live="" data-max="4">${rest.map((l, i) => D.homeCard({ ...toCard(l, up), shape: shapes[i] })).join('')}</div>
${open.length ? '' : `<div data-live-hide>${D.empty(...NONE, D.button('List your home', { href: '/app/' }))}</div>`}</section>
<section class="eml-wrap eml-section" data-saved-homes hidden><h2 class="eml-heading">Homes you saved</h2><div class="eml-homes"></div></section>
<section class="eml-wrap eml-section">${D.band(MARK, 'Have a home to let?', 'List it yourself, free. We read every listing by hand before it goes live, and tenants come straight to you.', D.button('List your home', { href: '/app/', size: 'lg' }))}</section>`,
  });
}

// ---------- city pages: /<city>/ and /<city>/<category>/ ----------
function cityPage(city, all, cat = null) {
  const depth = cat ? 2 : 1;
  const up = upTo(depth);
  const list = all.filter((l) => l.citySlug === city.slug && (!cat || l.category === cat.slug));
  const open = list.filter((l) => l.available), closed = list.filter((l) => !l.available);
  const residential = !cat || cat.slug === 'residential';
  const heading = residential ? `Homes in ${city.name}` : `${cat.name} in ${city.name}`;
  const path = cat ? `${city.slug}/${cat.slug}/` : `${city.slug}/`;
  const pill = (label, href, on) => D.button(label, { href, size: 'sm', attrs: on ? 'aria-current="page"' : '' });
  const query = new URLSearchParams({ city: city.name, ...(cat ? { category: cat.slug } : {}) });
  return page({
    title: `${heading} for rent from owners | ${SITE.name}`,
    description: cat ? `${cat.name} in ${city.name}, straight from owners. ${cat.blurb}. No brokerage.` : `${city.name} rentals straight from owners. No brokerage.`,
    path,
    image: open[0]?.cover,
    depth,
    current: 'homes',
    jsonLd: list.length ? { '@context': 'https://schema.org', '@type': 'ItemList', name: heading, itemListElement: list.map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(l.url), name: l.title })) } : null,
    body: `<div class="eml-wrap"><div class="eml-intro"><h1 class="eml-display">${esc(heading)}</h1><p class="eml-lead">${esc(cat ? `${cat.blurb}, straight from owners.` : 'Straight from their owners. No brokerage.')}</p>
<nav class="eml-pills" aria-label="Type of home">${pill('All', `${up}${city.slug}/`, !cat)}${city.categories.map((k) => pill(CAT[k].name, `${up}${city.slug}/${k}/`, k === cat?.slug)).join('')}</nav></div>
${search({ city: city.name, category: cat?.slug }, true)}
<div class="eml-under"><section class="eml-homes" aria-label="Open now" data-live="${esc(query)}">${open.map((l, i) => D.homeCard(toCard(l, up), { level: 2, eager: i < 3 })).join('')}</section>
${open.length ? '' : `<div data-live-hide>${D.empty(`Nothing open here yet`, `New places in ${city.name} appear here as soon as an owner lists one.`, `<div class="eml-row">${listYours(up)}</div>`)}</div>`}</div>
${closed.length ? `<section class="eml-section"><h2 class="eml-heading">${closed.every((l) => l.status === 'rented') ? 'Already rented' : 'Not open right now'}</h2><div class="eml-homes">${closed.map((l) => D.homeCard(toCard(l, up))).join('')}</div></section>` : ''}</div>`,
  });
}

// ---------- owners page: /owners/ ----------
function ownersPage(all) {
  const up = upTo(1);
  const pic = [...all].sort(newestFirst).find((l) => l.cover);
  const point = ([i, t, d]) => `<li>${D.icon(i, 22)}<span><b>${esc(t)}</b>${esc(d)}</span></li>`;
  return page({
    title: `For owners: rent out without brokers | ${SITE.name}`,
    description: 'List your home yourself, free. Your own page, fair rent research and tenants who come to you directly.',
    path: 'owners/',
    depth: 1,
    body: `
<section class="eml-wrap"><div class="eml-split eml-start"><div class="eml-stack wide"><div class="eml-stack tight"><h1 class="eml-display">Let your home, keep the brokerage</h1><p class="eml-lead">A few details and three photos. Tenants come straight to you.</p></div>
<ul class="eml-points">${[
      ['check', 'Free, both ways', 'You pay nothing, ever. Neither does your tenant.'],
      ['check', 'Read by a person', 'Every listing is checked by hand before it goes live.'],
      ['check', 'Private stays private', 'Your flat number is never shown. Your phone number only if you say so.'],
    ].map(point).join('')}</ul>
<div class="eml-row">${D.button('List your home', { href: '/app/', variant: 'primary', size: 'lg' })}</div></div>
${pic ? `<div class="eml-photo eml-portrait"><img src="${esc(up + pic.cover)}" alt="${esc(pic.coverAlt)}"></div>` : ''}</div></section>
<section class="eml-wrap eml-section"><div class="eml-split s75"><div><h2 class="eml-heading">What you get</h2></div><ul class="eml-points">${[
      ['home', 'Your own page', 'Photos, a video tour, a map and your terms on easymylease.in.'],
      ['list', 'A fair rent', 'We compare your rent with similar homes before you set it.'],
      ['share', 'More places', 'Link your page with 99acres, NoBroker, Housing.com and others.'],
      ['shield', 'Help with papers', 'Leave and licence agreement, police verification and society NOC.'],
    ].map(point).join('')}</ul></div></section>
<section class="eml-wrap eml-section">${D.band(MARK, 'Talk to other owners', 'Join the owners’ group on WhatsApp for tips, leads and help with pricing.', D.button('Join on WhatsApp', { href: ownersGroup(), size: 'lg', attrs: 'rel="noopener"' }))}</section>`,
  });
}

// ---------- privacy policy: /privacy/ ----------
// Google sign-in needs this page, linked from the home page. Keep it true to worker/src (auth.ts, services/, migrations/)
// and design/page.ts.
function privacyPage() {
  const mail = D.link(SITE.contactEmail, `mailto:${SITE.contactEmail}`);
  const sections = [
    ['Browsing', ['You can browse listings without an account.', 'We do not run ads or advertising trackers.', 'Homes you save are kept in your browser only. We do not see them.', 'Pages load fonts from Google Fonts, maps from Google Maps and videos from YouTube, so Google receives your IP address when they load.']],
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
    path: 'privacy/',
    depth: 1,
    body: `<article class="eml-wrap"><div class="eml-legal"><div class="eml-intro"><h1 class="eml-display">Privacy policy</h1><p class="eml-lead">Updated 25 December 2026</p></div>
${sections.map(([h, items]) => `<h2 class="eml-heading">${h}</h2><ul class="eml-list">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`).join('\n')}</div></article>`,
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

const index = all.map(toListing).sort(newestFirst);
const urls = [];
const write = (rel, html) => {
  mkdirSync(join(DIST, rel), { recursive: true });
  writeFileSync(join(DIST, rel, 'index.html'), html);
  urls.push(rel ? rel + '/' : '');
};
write('', homePage(index));
write('owners', ownersPage(index));
write('privacy', privacyPage());
for (const city of CITIES) {
  write(city.slug, cityPage(city, index));
  for (const k of city.categories) write(`${city.slug}/${k}`, cityPage(city, index, CAT[k]));
}
writeFileSync(
  join(DIST, 'listings.json'),
  JSON.stringify({ generated: new Date().toISOString(), baseUrl: SITE.baseUrl, cities: CITIES, categories: SITE.categories, listings: index }, null, 2),
);
writeFileSync(join(DIST, 'eml.css'), css);
writeFileSync(join(DIST, 'eml.js'), js);
// Pages link these two with ?v=<content hash>, so they can be kept for a year.
writeFileSync(join(DIST, '_headers'), ['/eml.css', '/eml.js'].map((f) => `${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join(''));
mkdirSync(join(DIST, 'icons'), { recursive: true });
for (const f of ICONS) cpSync(join(ROOT, 'brand', f), join(DIST, 'icons', f.split('/').pop()));
writeFileSync(join(DIST, '.nojekyll'), '');
// Dynamic listings (owner app) have their own sitemap, served by the Worker.
writeFileSync(
  join(DIST, 'robots.txt'),
  `User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /api/\nDisallow: /auth/\n\nSitemap: ${abs('sitemap.xml')}\nSitemap: ${abs('sitemap-listings.xml')}\n`,
);
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${abs(u)}</loc></url>`).join('\n')}\n${all
    .map((p) => `<url><loc>${abs(`${p.slug}/`)}</loc><lastmod>${p.property.lastUpdated}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`,
);
console.log(`built home, owners, privacy, ${CITIES.length} cities, ${urls.length - 3 - CITIES.length} category pages (${all.length} properties) -> dist/`);

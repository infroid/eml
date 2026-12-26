// Builds the static EaseMyLease website into dist/.
//   dist/index.html                     home (tenants): search, homes
//   dist/owners/index.html              for owners (the only page with WhatsApp)
//   dist/privacy/index.html             privacy policy (required by Google sign-in)
//   dist/<city>/index.html              homes in one city
//   dist/<city>/<category>/index.html   homes of one type in one city
//   dist/<slug>/index.html              one page per property (+ media/)
//   dist/listings.json                  listings index the pages are built from
//   dist/eml.css, dist/eml.js           the design system, shared with the listing pages (worker/src/views.ts)
//   dist/404.html                       shown for any address that does not exist
//   dist/sitemap.xml
// The look lives in design/ (see design/README.md); this file only maps data to it. Run: npm run build
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, propertySlugs, loadProperty, readJson } from '../scripts/lib.mjs';
import { inlineSvg } from '../scripts/brand.mjs';
import { css, js, mapJs, version } from '../scripts/design.mjs';
import * as F from '../design/draw.ts';
import * as D from '../design/html.ts';

const { esc, has, inr } = D;
const SITE = readJson(join(ROOT, 'site', 'site.config.json'));
const DIST = join(ROOT, 'dist');
const LOGO = inlineSvg('EaseMyLease.svg', 'eml-logo');
const ICONS = ['favicon.svg', 'favicon.ico', 'web/apple-touch-icon.png', 'web/icon-192.png', 'web/icon-512.png', 'web/share.png', 'web/site.webmanifest'];

// ---------- helpers ----------
const abs = (path) => new URL(path, SITE.baseUrl).href;
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** "Hinjewadi Phase 3 (Maan)" reads better without the bracket. */
const plain = (s) => (has(s) ? String(s).replace(/\s*\(.*\)$/, '') : null);
/** Kept short enough to read on a phone: "Shown, checked 29 November 2026". */
const checked = (what, d) => (has(d) ? `${what}, checked ${D.longDate(d)}.` : `${what}.`);

// depth = folder levels below the site root (0 = /, 1 = /owners/, 2 = /pune/residential/).
// Links between static pages are relative so the site also works from a sub-path (GitHub Pages mirror).
const upTo = (depth) => (depth ? '../'.repeat(depth) : './');
// Search and the owner app need the Worker. A build without it (the mirror) sends people to the main site for those.
const toMainSite = (html) => (process.env.STATIC_ONLY === '1' ? html.replace(/(href|action)="\/(?=browse|app\/)/g, `$1="${abs('')}`) : html);
const page = ({ path, depth, image, ...o }) => toMainSite(D.page({ logo: LOGO, version, up: upTo(depth), canonical: abs(path), image: abs(image ?? 'icons/share.png'), ...o }));

// ---------- cities and categories ----------
const CAT = Object.fromEntries(SITE.categories.map((c) => [c.slug, c]));
const TYPES = SITE.categories.map((c) => [c.slug, c.name]);
let CITIES = []; // filled in the build step: config cities plus any city a property uses
const RESERVED = new Set(['owners', 'privacy', 'icons', 'app', 'browse', 'l', 'listings.json', 'sitemap.xml', 'eml.css', 'eml.js', 'eml-map.js']);
const cityOf = (p) => ({ slug: slugify(p.location.address.city), name: p.location.address.city });
const search = (values, rent) => D.searchForm({ cities: CITIES.map((c) => c.name), types: TYPES, values, rent });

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
    monthly: D.monthlyOf(r),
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
const isCarpet = (l) => l.areaKind !== 'super built-up';
const toCard = (l, up) => {
  const place = l.locality ?? l.city;
  return {
    url: up + l.url, slug: l.slug, photo: l.cover ? up + l.cover : null, alt: l.coverAlt, name: l.name, place,
    rent: l.monthly, area: l.areaSqft, areaNote: isCarpet(l) ? undefined : l.areaKind,
    detail: D.cardLine(place, isCarpet(l) ? D.perSqft(l.monthly, l.areaSqft) : null, l.furnishing, l.available ? l.availableFrom : null),
    badge: l.available ? undefined : (STATE[l.status] ?? 'Not available'),
  };
};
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
    [has(u.furnishing) ? u.furnishing.replace('-', '\u2011') : null, has(u.balconies) ? D.plural(u.balconies, 'balcony', 'balconies') : null].filter(has).join(', '),
  ].filter(has).map((s) => D.cap(s) + '.').join(' ');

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
  const map = `<section><h2 class="eml-heading eml-gap">Where it is</h2><iframe class="eml-map" title="Map of ${esc(proj.name ?? p.title)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&amp;z=14&amp;output=embed"></iframe>${loc.mapsUrl ? `<p class="eml-hint">${D.link('Open in Google Maps', loc.mapsUrl, 'rel="noopener"')}</p>` : ''}</section>`;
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
    dock: open && phone && has(r.expectedRent) ? D.callBar(D.monthlyOf(r), phone) : '',
    body: D.homeBody({
      title: nameOf(p), lead,
      back: { label: `All homes in ${city.name}`, href: `../${city.slug}/` },
      photos: D.arrange(imgs.map((i) => ({ src: `media/${i.file}`, alt: i.alt, room: i.room }))),
      videos: p.media.videos,
      unit: u, rental: r, project: proj,
      inside: labels(th.flatFeatures) ?? u.furnishingItems ?? [],
      society: { name: proj.name, amenities: labels(th.societyFeatures) ?? p.amenities.society },
      nearby: near, nearbyNote: near.some((n) => has(n.travelMinutes)) ? checked('Driving times from Google Maps', sourceDate('location.nearby')) : undefined,
      folds, map,
      phone, portals: live.map((l) => ({ name: D.PORTALS[l.platform] ?? l.platform, url: l.url })),
      open, state: open ? undefined : (STATE[p.status] ?? 'Not available'),
      saveAs: open ? toCard(listing, '../') : undefined,
    }),
  });
}

// ---------- home (tenants) ----------
// Homes from this repository are in the page; homes listed in the owner app are added by design/page.ts.
const listYours = (up) => `<div class="eml-row wide">${D.button('List your home', { href: '/app/', size: 'lg' })}${D.button('How it works for owners', { href: `${up}owners/`, variant: 'plain', size: 'lg' })}</div>`;

/** The page's question, answered by a real home: its rent and carpet area set the rate, and the page names it. */
function rentQuestion(all) {
  const home = [...all.filter((l) => l.available), ...all.filter((l) => l.status === 'rented')].find((l) => l.monthly && l.areaSqft && isCarpet(l));
  const title = '<h1 class="eml-display">How much home does your rent buy?</h1>';
  if (!home) return `<div class="eml-wrap"><div class="eml-intro">${title}<p class="eml-lead">Every home here is listed by the person who owns it.</p></div>${search({ city: CITIES[0]?.name }, 35000)}</div>`;
  const { monthly: rent, areaSqft: area } = home;
  const most = F.tilesIn((D.SLIDER.max * area) / rent);
  const says = `${inr(rent)} a month ${home.available ? 'buys' : 'bought'} ${D.sqft(area)} in ${home.locality ?? home.city}, straight from the owner.`;
  return `<div class="eml-wrap" data-ask="${esc(JSON.stringify({ rent, area, says }))}"><section class="eml-ask">${title}<div class="words"><p class="eml-lead" data-says>${esc(says)}</p>${D.unitKey()}</div>
<div class="art">${F.rentScene(most, F.coinsIn(D.SLIDER.max), F.tilesIn(area), F.coinsIn(rent))}<p class="read" aria-hidden="true"></p></div></section>
${search({ city: home.city }, rent)}</div>`;
}

function homePage(all) {
  const up = './';
  const open = all.filter((l) => l.available).slice(0, 4);
  const last = open.length ? null : all.find((l) => l.status === 'rented');
  const none = `<div data-live-hide class="eml-empty"><div class="art">${F.keyBoard()}</div><div class="words"><h3 class="eml-heading">No home is open today</h3><p class="eml-copy eml-soft">The next one appears here as soon as its owner lists it and we have read it.</p></div></div>`;
  const cards = open.map((l) => D.homeCard(toCard(l, up))).join('') + (last ? D.homeCard(toCard(last, up)).replace('<article ', '<article data-live-hide ') : '') + (open.length ? '' : none);
  const title = open.length || !last ? 'Homes open now' : `<span data-live-hide>The last home let here</span><span data-live-show hidden>Homes open now</span>`;
  return page({
    title: `${SITE.name}: rent from owners, not brokers`,
    description: `${SITE.tagline} ${SITE.intro}`,
    path: '',
    depth: 0,
    current: 'homes',
    jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.baseUrl, slogan: SITE.tagline, logo: abs('icons/icon-512.png') },
    body: `${rentQuestion(all)}
<section class="eml-wrap eml-section"><div class="eml-head"><h2 class="eml-heading">${title}</h2><span data-live-show${open.length ? '' : ' hidden'}>${D.link('See all homes', '/browse')}</span></div>
${D.homes(cards, ' data-live="" data-max="4"')}</section>
${D.keptHomes()}
<section class="eml-wrap eml-section" aria-labelledby="why"><h2 class="eml-heading eml-gap" id="why">Three things you can count on</h2><ul class="eml-cells c3">${[
      [F.keys(), 'The owner, not a broker', 'You talk to the person who owns the home. There is no brokerage, for you or for them.'],
      [F.stamp(), 'Read by a person', 'We check every listing by hand before it goes live.'],
      [F.days(), 'Still open', 'Once a home is let, its owner takes it off the list with one tap.'],
    ].map((x) => D.cell(...x)).join('')}</ul></section>
<div class="eml-wrap eml-section">${D.offer(F.cutaway(), 'Have a home to let?', 'List it yourself, free. Tenants come straight to you.', D.button('List your home', { href: '/app/', variant: 'primary', size: 'lg' }) + D.button('How it works', { href: `${up}owners/`, variant: 'plain', size: 'lg' }))}</div>`,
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
    body: `<div class="eml-wrap"><div class="eml-intro"><h1 class="eml-title">${esc(heading)}</h1><p class="eml-lead">${esc(cat ? `${cat.blurb}, straight from owners.` : 'Straight from their owners. No brokerage.')}</p>
<nav class="eml-pills" aria-label="Type of home">${pill('All', `${up}${city.slug}/`, !cat)}${city.categories.map((k) => pill(CAT[k].name, `${up}${city.slug}/${k}/`, k === cat?.slug)).join('')}</nav></div>
${search({ city: city.name, category: cat?.slug })}
<section class="eml-under" aria-label="Open now"><div data-live-show${open.length ? '' : ' hidden'} class="eml-gap">${D.unitKey()}</div>
<div data-live-show${open.length ? '' : ' hidden'}>${D.homes(open.map((l, i) => D.homeCard(toCard(l, up), { level: 2, eager: i < 2 })).join(''), ` data-live="${esc(query)}"`)}</div>
${open.length ? '' : `<div data-live-hide>${D.empty(F.keyBoard(), 'Nothing is open here yet', `New places in ${city.name} appear here as soon as an owner lists one and we have read it.`, listYours(up))}</div>`}</section>
${closed.length ? `<section class="eml-section" data-closed-homes><div class="eml-head"><h2 class="eml-heading">${closed.every((l) => l.status === 'rented') ? 'Already let' : 'Not open right now'}</h2>${open.length ? '' : D.unitKey()}</div>${D.homes(closed.map((l) => D.homeCard(toCard(l, up))).join(''))}</section>` : ''}</div>`,
  });
}

// ---------- owners page: /owners/ ----------
function ownersPage() {
  const tick = ([t, d]) => `<li>${D.icon('check', 24)}<span><b>${esc(t)}</b>${esc(d)}</span></li>`;
  return page({
    title: `For owners: rent out without brokers | ${SITE.name}`,
    description: 'List your home yourself, free. Your own page, fair rent research and tenants who come to you directly.',
    path: 'owners/',
    depth: 1,
    current: 'owners',
    body: `
<section class="eml-wrap"><div class="eml-split eml-hello"><div class="eml-stack words"><h1 class="eml-title">Let your home, keep the brokerage</h1><p class="eml-lead">You list it, tenants call you. It is free for you and for them.</p>
<div class="eml-row">${D.button('List your home', { href: '/app/', variant: 'primary', size: 'lg' })}</div></div>
<div class="art">${F.cutaway()}</div></div></section>
<section class="eml-wrap eml-section"><h2 class="eml-heading eml-gap">From your phone to an open door</h2><ol class="eml-cells c4">${[
      [`${F.tiles(600)}${F.coins(25000)}`, 'Count the home', 'The size, the rent, the deposit and the day it is free.'],
      [F.frames(), 'Add three photos', 'Or more. Lead with the brightest room.'],
      [F.stamp(), 'We read it', 'A person checks every listing before it goes live.'],
      [F.door('open'), 'The door opens', 'Tenants reach you directly. Nobody stands in between.'],
    ].map((x) => D.cell(...x)).join('')}</ol></section>
<section class="eml-wrap eml-section"><h2 class="eml-heading eml-gap">What you get</h2><ul class="eml-ticks">${[
      ['Free, both ways', 'You pay nothing, ever. Neither does your tenant.'],
      ['Your own page', 'Photos, a video tour, a map and your terms on easymylease.in.'],
      ['A fair rent', 'We compare your rent with similar homes before you set it.'],
      ['Private stays private', 'Your flat number is never shown. Your phone number only if you say so.'],
      ['More places', 'Link your page with 99acres, NoBroker, Housing.com and others.'],
      ['Help with papers', 'Leave and licence agreement, police verification and society NOC.'],
    ].map(tick).join('')}</ul></section>
<section class="eml-wrap eml-section"><div class="eml-still"><div><h2 class="eml-heading">Talk to other owners</h2><p>Join the owners’ group on WhatsApp for tips, leads and help with pricing.</p></div>${D.button('Join on WhatsApp', { href: ownersGroup(), size: 'lg', attrs: 'rel="noopener"' })}</div></section>`,
  });
}

// ---------- privacy policy: /privacy/ ----------
// Google sign-in needs this page, linked from the home page. Keep it true to worker/src (auth.ts, services/, migrations/)
// and design/page.ts.
function privacyPage() {
  const mail = D.link(SITE.contactEmail, `mailto:${SITE.contactEmail}`);
  const sections = [
    ['Browsing', ['You can browse listings without an account.', 'We do not run ads or advertising trackers.', 'Homes you save are kept in your browser only. We do not see them.', 'Pages load fonts from Google Fonts, maps from Google Maps and videos from YouTube, so Google receives your IP address when they load.', `The maps are Google’s: ${D.link('their terms', 'https://maps.google.com/help/terms_maps/', 'rel="noopener"')} and ${D.link('privacy policy', 'https://policies.google.com/privacy', 'rel="noopener"')} apply when you use one. The map in search loads only when you open it. We count how many times a day it is opened, not by whom.`]],
    ['Signing in with Google', ['We receive your name, e-mail address and basic Google profile. We store only your name and e-mail address, with your account role and sign-in times.', 'We use them only to sign you in, show who owns a listing or takes part in an agreement, and run your account.', 'We do not get your Google password, Gmail, contacts or files.', 'We do not sell Google data, use it for ads or share it, except with the hosting provider below or if the law requires it.']],
    ['Listing a property', ['We store the details and photos you add. Approved listings are public.', 'Your phone number is public only if you choose to publish it. Flat number and private notes are not shown publicly.', 'If you put your home on the map, its pin is public once the listing is approved. You can have it shown as an area of about 300 metres instead: then only you and the person who reviews it see the exact place.', '“Go to where I am now” asks your browser for your location only when you press it. It moves the map; nothing is kept unless you put the pin there.', 'We keep a log of actions on listings and accounts, such as edits, approvals, a new role or a block.']],
    ['Asking for a home and making an agreement', [
      'If you ask to visit or rent a home, or let one, we ask for what the state’s registration form needs: name, age, gender, mobile number, PAN and address. Tenants also give their work, police station and the name, age and relation of one family member. Please tell that person.',
      'We never ask for your Aadhaar number. You type it yourself on the state’s own website when you sign.',
      'You type your own details, and we keep them only after you tick the box. You can change or delete them under My details at any time.',
      'The owner sees your name and mobile number when you ask to visit, and your age and work once you send a request. The owner and the tenants of one agreement read each other’s name, age, gender, address and mobile number in the draft, with most of the PAN hidden.',
      'The person who registers the agreement, a partner broker or the owner, sees all of it, the PAN too, until it is registered or handed back. Our admin pages and AI apps cannot open it.',
      'If somebody adds your email address as a tenant, only that address is kept with the request until you say yes or no.',
      'The registered agreement, its papers and the payments the owner writes down can be opened by the owner and the tenants who said yes. We note who opened a paper and when.',
      'A request that comes to nothing is deleted after 30 days. A registered agreement stays for its owner and tenants. The owner can delete its papers, and to have the rest deleted you can write to us.',
    ]],
    ['Connecting an AI app', ['If you connect an app such as Claude, it can read or draft your listings within the access you approve. That app then handles the data under its own policy.']],
    ['Cookies', ['We use one cookie to keep you signed in, for up to 30 days, and a short-lived one while you sign in.']],
    ['Where data is kept', ['The site and its database run on Cloudflare, which processes data for us and may do so outside India.', 'Your details for agreements, the terms and the papers are encrypted with a key of our own before they are stored.']],
    ['Your choices', [`To see, correct or delete your data, write to ${mail}. We keep account data until you ask us to delete it, unless the law requires us to keep it longer.`, 'You can also remove EaseMyLease from your Google Account under third-party connections.']],
    ['Contact', [`EaseMyLease, India. Questions or complaints: ${mail}. If this policy changes, we will update this page and its date.`]],
  ];
  return page({
    title: `Privacy policy | ${SITE.name}`,
    description: `What ${SITE.name} collects, why, and how to have it deleted.`,
    path: 'privacy/',
    depth: 1,
    body: `<article class="eml-wrap"><div class="eml-legal"><div class="eml-intro"><h1 class="eml-title">Privacy policy</h1><p class="eml-lead">Updated 26 December 2026</p></div>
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
write('owners', ownersPage());
write('privacy', privacyPage());
for (const city of CITIES) {
  write(city.slug, cityPage(city, index));
  for (const k of city.categories) write(`${city.slug}/${k}`, cityPage(city, index, CAT[k]));
}
writeFileSync(
  join(DIST, 'listings.json'),
  JSON.stringify({ generated: new Date().toISOString(), baseUrl: SITE.baseUrl, cities: CITIES, categories: SITE.categories, listings: index }, null, 2),
);
// The host shows this for any address it does not know, at any depth, so its links start at the root.
const root = process.env.STATIC_ONLY === '1' ? abs('') : '/';
writeFileSync(join(DIST, '404.html'), toMainSite(D.page({ logo: LOGO, version, up: root, noindex: true, title: 'This page is not here · EaseMyLease', body: D.message('This page is not here', 'The link may be old, or an address was mistyped.', D.button('See open homes', { href: '/browse', variant: 'primary', size: 'lg' }), F.door('shut')) })));
writeFileSync(join(DIST, 'eml.css'), css);
writeFileSync(join(DIST, 'eml.js'), js);
writeFileSync(join(DIST, 'eml-map.js'), mapJs);
// Pages link these with ?v=<content hash>, so they can be kept for a year.
writeFileSync(join(DIST, '_headers'), ['/eml.css', '/eml.js', '/eml-map.js'].map((f) => `${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join(''));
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

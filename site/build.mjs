// Builds the static EaseMyLease website into dist/.
//   dist/index.html                     home (tenants): search, homes
//   dist/owners/index.html              for owners (the only page with WhatsApp)
//   dist/ai/index.html                  how to connect your own AI app
//   dist/privacy/index.html             privacy policy (required by Google sign-in)
//   dist/<city>/index.html              homes in one city
//   dist/<city>/<category>/index.html   homes of one type in one city
//   dist/<slug>/index.html              one page per property (+ media/, and index.md: the same in plain text)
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
import { homeLd, homeText } from '../design/text.ts';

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
const toMainSite = (html) => (process.env.STATIC_ONLY === '1' ? html.replace(/(href|action)="\/(?=browse|app\/|llms\.txt)/g, `$1="${abs('')}`) : html);
const page = ({ path, depth, image, ...o }) => toMainSite(D.page({ logo: LOGO, version, up: upTo(depth), canonical: abs(path), image: abs(image ?? 'icons/share.png'), ...o }));

// ---------- cities and categories ----------
const CAT = Object.fromEntries(SITE.categories.map((c) => [c.slug, c]));
const TYPES = SITE.categories.map((c) => [c.slug, c.name]);
let CITIES = []; // filled in the build step: config cities plus any city a property uses
const RESERVED = new Set(['owners', 'ai', 'privacy', 'icons', 'app', 'browse', 'l', 'listings.json', 'sitemap.xml', 'eml.css', 'eml.js', 'eml-map.js']);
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

  const url = abs(`${slug}/`);
  const home = {
    title: nameOf(p), lead,
    back: { label: `All homes in ${city.name}`, href: `../${city.slug}/` },
    photos: D.arrange(imgs.map((i) => ({ src: `media/${i.file}`, alt: i.alt, room: i.room }))),
    videos: p.media.videos,
    unit: u, rental: r, project: proj,
    inside: labels(th.flatFeatures) ?? u.furnishingItems ?? [],
    society: { name: proj.name, amenities: labels(th.societyFeatures) ?? p.amenities.society },
    nearby: near, nearbyNote: near.some((n) => has(n.travelMinutes)) ? checked('Driving times from Google Maps', sourceDate('location.nearby')) : undefined,
    phone, portals: live.map((l) => ({ name: D.PORTALS[l.platform] ?? l.platform, url: l.url })),
    open, state: open ? undefined : (STATE[p.status] ?? 'Not available'),
  };
  const address = { streetAddress: loc.address.line ?? undefined, addressLocality: loc.address.city, addressRegion: loc.address.state, postalCode: loc.address.pincode ?? undefined };
  const html = page({
    title: `${p.title} | ${SITE.name}`,
    description: p.summary ?? p.title,
    path: `${slug}/`,
    image: cover ? `${slug}/media/${cover.file}` : undefined,
    jsonLd: homeLd(home, { url, summary: p.summary, type: 'Apartment', address, geo: has(loc.geo.lat) ? loc.geo : undefined }),
    copy: 'index.md',
    depth: 1,
    dock: open && phone && has(r.expectedRent) ? D.callBar(D.monthlyOf(r), phone) : '',
    body: D.homeBody({ ...home, folds, map, saveAs: open ? toCard(listing, '../') : undefined }),
  });
  return { html, text: homeText(home, url) };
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

// ---------- your own AI ----------
const MCP = abs('mcp');
const ASKS = [
  ['Find', 'Find a 2 BHK in Pune under ₹30,000. Which one is the most space for the money?'],
  ['List', 'Draft a listing for my flat in Baner, and check what similar homes ask.'],
  ['Keep it true', 'My flat in Wakad is let. Take it off the list.'],
];
const askAi = (up) => `<section class="eml-ai" aria-labelledby="ai"><div class="say"><h2 class="eml-heading" id="ai">Or ask your own AI</h2><p class="eml-lead">Give Claude, or another AI app that takes MCP servers, this address. Searching needs no account.</p>${D.address(MCP)}<div class="eml-row">${D.link('How to connect it', `${up}ai/`)}</div></div>
<ul class="asks">${ASKS.map(([t, q]) => `<li><h3 class="eml-subheading">${esc(t)}</h3><p>“${esc(q)}”</p></li>`).join('')}</ul></section>`;

function aiPage() {
  const step = ([t, d]) => `<li class="eml-cell"><h3 class="eml-subheading">${esc(t)}</h3><p>${d}</p></li>`;
  const can = (title, list) => `<section><h2 class="eml-heading">${esc(title)}</h2>${D.items(list, true)}</section>`;
  const out = (label, href) => D.link(label, href, 'rel="noopener"');
  return page({
    title: `Use your own AI | ${SITE.name}`,
    description: 'Connect Claude or another AI app to EaseMyLease. It searches homes without an account, and drafts and updates your own listing once you sign in.',
    path: 'ai/',
    depth: 1,
    current: 'ai',
    body: `
<section class="eml-wrap"><div class="eml-split eml-hello"><div class="eml-stack words"><h1 class="eml-title">Use your own AI</h1><p class="eml-lead">Let Claude, or another AI app that takes MCP servers, look for a home or write your listing. This is the address it needs.</p>
${D.address(MCP)}</div>
<div class="art">${F.keys()}</div></div></section>
<section class="eml-wrap eml-section"><h2 class="eml-heading eml-gap">Connect Claude</h2><ol class="eml-cells c3">${[
      ['Open your connectors', `In Claude, open ${out('Customize, then Connectors', 'https://claude.ai/customize/connectors')}. The free plan has room for one connector of your own.`],
      ['Add the address', 'Press Add custom connector, paste the address and press Add. If Claude asks about signing in, pick “Sign in when needed”.'],
      ['Ask', 'Searching works at once. The first time you list or change a home, Claude shows a Connect button and you sign in with Google.'],
    ].map(step).join('')}</ol>
<div class="eml-under"><div class="eml-folds">${[
      D.more('Claude at work', '<p>On a Team or Enterprise plan, an owner of the organization adds the address under Organization settings, then Connectors. After that each person connects it for themselves.</p>'),
      D.more('ChatGPT', `<p>ChatGPT takes an address like this on the web, on some paid plans: open Plugins, press the plus, then Add custom MCP server. On its Pro plan it can search here but not list a home. OpenAI changes this often, so look at ${out('their guide', 'https://help.openai.com/articles/12584461')} first.</p>`),
      D.more('Claude Code', `<p>Run <code>claude mcp add --transport http easymylease ${esc(MCP)}</code></p>`),
    ].join('')}</div></div></section>
<div class="eml-wrap eml-section"><div class="eml-columns">${[
      can('Without an account', ['Search the homes that are open', 'Open a home: size, rent, terms and photos', 'Check what similar homes ask']),
      can('Once you sign in', ['Draft a home and change it', 'Send it for review', 'Pause it, open it again or mark it as let', 'Write down the steps for moving in', 'Remove it']),
      can('Never', ['Put a home on the site: a person reads each one first', 'Call or write to anybody', 'See another owner’s private phone or flat number', 'Open agreements, papers or personal details']),
    ].join('')}</div></div>
<div class="eml-wrap eml-section"><div class="eml-still"><div><h2 class="eml-heading">Photos are quicker by hand</h2><p>Let your AI write the words, then add the photos from your phone in My homes.</p></div>${D.button('My homes', { href: '/app/', size: 'lg' })}</div></div>`,
  });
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
<div class="eml-wrap eml-section">${askAi(up)}</div>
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
    ['Signing in with Google', ['We receive your name, e-mail address and basic Google profile. We store only your name and e-mail address, with your account role and sign-in times.', 'We use them only to sign you in, show who owns a listing or takes part in an agreement, and run your account.', 'We do not get your Google password, Gmail, contacts or files.', 'We do not sell Google data, use it for ads or share it, except with the hosting and message providers named below or if the law requires it.']],
    ['Listing a property', ['We store the details and photos you add. Approved listings are public.', 'Your phone number is public only if you choose to publish it. Flat number and private notes are not shown publicly.', 'If you put your home on the map, its pin is public once the listing is approved. You can have it shown as an area of about 300 metres instead: then only you and the person who reviews it see the exact place.', '“Go to where I am now” asks your browser for your location only when you press it. It moves the map; nothing is kept unless you put the pin there.', 'We keep a log of actions on listings and accounts, such as edits, approvals, a new role or a block.']],
    ['Asking for a home and making an agreement', [
      'If you ask to visit or rent a home, or let one, we ask for what the agreement and its registration need: name, age, gender, mobile number, PAN and address, and an email address if you like. Tenants also give their work, police station and the name, age and relation of one family member. Please tell that person.',
      'We never ask for your Aadhaar number. Where the state wants it, you type it yourself on the state’s own website when you sign.',
      'Some people are named by others. The owner types the details of a joint owner or of the person who signs for them, and the names and addresses of the witnesses. The tenants name who else will live there. Ask these people first. They stand in the agreement, and everybody in it can read them.',
      'You type your own details, and we keep them only after you tick the box. You can change or delete them under My details at any time.',
      'The owner sees your name and mobile number when you ask to visit, and your age and work once you send a request. The owner and the tenants of one agreement read each other’s name, age, gender, address, mobile number and email address in the draft, with most of the PAN hidden.',
      'The person who registers the agreement, a partner broker or the owner, sees all of it, the PAN too, until it is registered or handed back. Our admin pages and AI apps cannot open it.',
      'The person who does the police verification, a partner broker or the owner, sees what the police ask for, until their report is here: the details of the owner and the tenants without the PAN, and not the rent or the deposit. Tenants say yes to that person first.',
      'If somebody adds your email address as a tenant, only that address is kept with the request until you say yes or no.',
      'The registered agreement, its papers and the payments you and the other side write down can be opened by the owner and the tenants who said yes. We note who opened a paper and when.',
      'A payment that was written down stays readable for both sides, with the name of who wrote it and who agreed. A mistake is struck out, not deleted.',
      'Once it is registered, the owner and the tenants see the same list of steps for moving in, later the one for moving out, and who has done which.',
      'When somebody leaves, the owner and the tenants see the last days that were named and why, what each side wrote about the home on the first and the last day, the photos and bills they added, and what was kept back or returned. Nobody else can open these. Please keep people and private things out of the photos.',
      'A stay that has ended stays readable for both sides. The owner’s mobile number is hidden from the tenants then, or 90 days after the last day.',
      'One step can be an email from the owner to the society’s office. We fill in the flat, the dates, the tenants’ names and the registration number. The owner reads it and sends it from their own mail app; we do not send it. The tenants see where it goes and what it says about them.',
      'A request that comes to nothing is deleted after 30 days, unless a payment was written down in it. A registered agreement stays for its owner and tenants. If the owner removes one of its papers, the file is deleted, and a line stays that says who removed it, when and why. To have the rest deleted you can write to us.',
    ]],
    ['Messages', [
      'We may email you when something in a request, an agreement or a listing of yours waits for you. It is a short line, the title of the home and a link: no other person’s name, no phone number and no amount. You can switch these emails off in the app.',
      'We write on WhatsApp only after you tick the box for it yourself, to the mobile number in your details. Untick the box or delete your details, and it stops.',
      'If somebody adds your email address as a tenant, you may get one email about it.',
      'Emails go out through Resend and WhatsApp messages through Meta. They receive your address or number and the message, may handle them outside India, and only for this. We do not send advertising.',
      'We note which kind of message went out and whether it failed, without your address or number, for 90 days.',
    ]],
    ['Using an AI app', [
      'An AI app can search the open homes without an account. We do not store what it looks for.',
      'If you sign in from an app such as Claude, it can read, draft and change your own listings and their steps for moving in and out, within the access you approve. It cannot open an agreement. That app then handles the data under its own policy.',
      'An admin’s AI app can also read homes that wait for review, as they would look on the site. It is not told who owns them.',
    ]],
    ['Cookies', ['We use one cookie to keep you signed in, for up to 30 days, and a short-lived one while you sign in.']],
    ['Where data is kept', ['The site and its database run on Cloudflare, which processes data for us and may do so outside India.', 'Your details for agreements, the terms, the papers, the handover records and their photos and bills are encrypted with a key of our own before they are stored.']],
    ['Your choices', [`To see, correct or delete your data, write to ${mail}. We keep account data until you ask us to delete it, unless the law requires us to keep it longer.`, 'You can also remove EaseMyLease from your Google Account under third-party connections.']],
    ['Contact', [`EaseMyLease, India. Questions or complaints: ${mail}. If this policy changes, we will update this page and its date.`]],
  ];
  return page({
    title: `Privacy policy | ${SITE.name}`,
    description: `What ${SITE.name} collects, why, and how to have it deleted.`,
    path: 'privacy/',
    depth: 1,
    body: `<article class="eml-wrap"><div class="eml-legal"><div class="eml-intro"><h1 class="eml-title">Privacy policy</h1><p class="eml-lead">Updated 27 December 2026</p></div>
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
  const { html, text } = propertyPage(prop);
  writeFileSync(join(out, 'index.html'), html);
  writeFileSync(join(out, 'index.md'), text);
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
write('ai', aiPage());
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
writeFileSync(join(DIST, '_headers'), ['/eml.css', '/eml.js', '/eml-map.js'].map((f) => `${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join('') + '/*/index.md\n  Content-Type: text/markdown; charset=utf-8\n');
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
console.log(`built home, owners, ai, privacy, ${CITIES.length} cities, ${urls.length - 4 - CITIES.length} category pages (${all.length} properties) -> dist/`);

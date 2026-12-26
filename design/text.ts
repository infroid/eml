// The same home for readers that are not people: JSON-LD for search engines, and a text copy (Markdown) for AI apps.
// Both are made from the HomeView the page is drawn from, so they can never say more than the page does.
// Only erasable TypeScript here: Node runs this file as it is.
import { type HomeView, type Row, areaOf, areaKind, cap, has, homeRows, inr, longDate, monthlyOf, sqft, termRows } from './html.ts';

/** One line, whatever the owner typed: nothing in it can start a heading, a list or a link of its own. */
const line = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim().replace(/([\\[\]<>`*_])/g, '\\$1').replace(/^(#+|[+-]|\d+[.)])(?=\s)/, '\\$1');
/** An address as browsers write it, with no bracket that could start a link of its own. */
const plainUrl = (s: string) => new URL(s).href.replace(/[[\]]/g, encodeURIComponent);
const list = (rows: string[]) => rows.map((x) => `- ${x}`).join('\n');
const section = (title: string, body: string) => (body ? `\n## ${title}\n\n${body}\n` : '');

export function homeText(h: HomeView, url: string) {
  const u = h.unit, r = h.rental, p = h.project;
  const at = (src: string) => new URL(src, url).href;
  const facts = (rows: Row[]) => list(rows.filter(([, v]) => has(v)).map(([k, v]) => `${k}: ${line(v)}`));
  const rent: Row[] = [
    ['Rent', r.expectedRent == null ? 'Ask the owner' : `${inr(r.expectedRent)} a month`],
    ['Maintenance', r.maintenanceIncluded ? 'Included in the rent' : has(r.maintenanceMonthly) ? `${inr(r.maintenanceMonthly)} a month on top` : 'Not stated'],
    ['Deposit', r.securityDeposit === 0 ? 'None' : inr(r.securityDeposit)],
    ['Lease', has(r.leaseTermMonths) ? `${r.leaseTermMonths} months` : null],
  ];
  const size: Row[] = [
    [areaKind(u), sqft(areaOf(u))],
    ['Floor', has(u.floor) ? (has(u.totalFloors) ? `${u.floor} of ${u.totalFloors}` : u.floor) : null],
  ];
  const near = h.nearby.map((n) => [line(n.name), has(n.travelMinutes) ? `${n.travelMinutes} min` : '', has(n.distanceKm) ? `${n.distanceKm} km` : ''].filter(Boolean).join(', '));
  const reach = [h.phone ? `Phone: ${line(h.phone)}` : '', ...h.portals.map((x) => `${x.name}: ${plainUrl(x.url)}`), h.ask ? `Ask to visit or rent: ${at(h.ask)}` : '', `Page with photos: ${url}`].filter(Boolean);
  return `# ${line(h.title)}

${h.open ? 'Open now.' : `${h.state ?? 'Not open'}.`} ${line(h.lead)}

${facts([...rent, ...size, ...homeRows(u, true), ...termRows(r, h.open)])}
${section('About it', (h.about ?? '').split(/\n{2,}/).map(line).filter(Boolean).join('\n\n'))}${
  section('What stays in it', list(h.inside.map(line)))}${
  section('Worth knowing first', list((h.highlights ?? []).map(line)))}${
  section(line(h.society.name) || 'The society', [facts([['Homes', p.totalUnits], ['Towers', p.towers], ['Built by', p.developer], ['RERA number', p.reraNumber]]), list(h.society.amenities.map(line))].filter(Boolean).join('\n'))}${
  section('Near it', list(near))}${
  section('Photos', list(h.photos.map((x) => `[${line(x.alt)}](${at(x.src)})`)))}${
  section('Videos', list(h.videos.map((v) => `[${line(v.title ?? 'Video tour')}](https://youtu.be/${v.youtubeId})`)))}${
  h.open ? section('Reach the owner', list(reach)) : `\nPage: ${url}\n`}`;
}

export interface HomeLd { url: string; /** A schema.org kind of Accommodation, or Place for a shop or a plot. */ type?: string; address: Record<string, unknown>; geo?: { lat: number; lng: number }; posted?: string | null; /** Instead of the line under the title. */ summary?: string | null }
export function homeLd(h: HomeView, o: HomeLd) {
  const u = h.unit, r = h.rental;
  const at = (src: string) => new URL(src, o.url).href;
  const type = o.type ?? 'Accommodation';
  const area = areaOf(u);
  const price = { price: r.expectedRent, priceCurrency: 'INR' };
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: h.title,
    description: o.summary || h.lead || undefined,
    url: o.url,
    datePosted: o.posted ? o.posted.slice(0, 10) : undefined,
    image: h.photos.map((x) => at(x.src)),
    mainEntity: {
      '@type': type,
      name: h.title,
      address: { '@type': 'PostalAddress', ...o.address, addressCountry: 'IN' },
      geo: o.geo ? { '@type': 'GeoCoordinates', latitude: o.geo.lat, longitude: o.geo.lng } : undefined,
      amenityFeature: h.society.amenities.map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
      ...(type === 'Place' ? {} : {
        numberOfBedrooms: u.bedrooms ?? undefined,
        numberOfBathroomsTotal: u.bathrooms ?? undefined,
        floorLevel: has(u.floor) ? String(u.floor) : undefined,
        floorSize: area ? { '@type': 'QuantitativeValue', value: area, unitCode: 'FTK' } : undefined,
        petsAllowed: r.petsAllowed ?? undefined,
      }),
    },
    offers: has(r.expectedRent)
      ? {
          '@type': 'Offer', ...price, businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut',
          availability: `https://schema.org/${h.open ? 'InStock' : 'OutOfStock'}`, availabilityStarts: (h.open && r.availableFrom) || undefined,
          priceSpecification: { '@type': 'UnitPriceSpecification', ...price, unitCode: 'MON' },
        }
      : undefined,
  };
}

/** One live home in the list of llms.txt. */
export interface HomeLine { slug: string; title: string; locality: string | null; city: string | null; rent: number | null; monthly: number | null; area: number | null; areaKind: string | null; furnishing: string | null; availableFrom: string | null }
const homeLine = (h: HomeLine, base: string) => {
  const about = [
    [h.locality, h.city].filter(Boolean).join(', '), h.area ? `${sqft(h.area)} ${h.areaKind}` : '', h.monthly == null ? 'rent on request' : `${inr(h.monthly)} a month${h.monthly !== h.rent ? ' with maintenance' : ''}`,
    h.furnishing, h.availableFrom && `free from ${longDate(h.availableFrom)}`,
  ].filter(Boolean).map(line).join('; ');
  return `[${line(h.title)}](${base}/l/${h.slug}.md): ${cap(about)}`;
};

/** /llms.txt, in the shape of llmstxt.org: what this site is, how an AI can use it, and every home that is open. */
export function siteText(base: string, homes: HomeLine[], more: boolean) {
  return `# EaseMyLease

> Homes for rent in India, listed by the people who own them. No brokers, no brokerage, free for owners and tenants. A person reads every home before it goes live.

## For AI apps

- [How to connect an AI app](${base}/ai/): the MCP server is ${base}/mcp (streamable HTTP). Searching, opening a home and checking a rent need no account. Listing a home asks the person to sign in.
- [Search by address](${base}/browse): add any of city, category (residential, commercial, pg-coliving, holiday-home, plot-land), bedrooms, max_rent, q and sort (new, rent, size, space, ready, az), such as ${base}/browse?city=Pune&bedrooms=2&max_rent=30000
- Every home has a text copy: add .md to the address of its page.

## Homes open now

${homes.length ? list(homes.map((h) => homeLine(h, base))) : 'No home is open today.'}
${more ? `- [More homes](${base}/browse?page=2)\n` : ''}
## Also here

- [For owners](${base}/owners/): how to list a home
- [Privacy](${base}/privacy/)
`;
}

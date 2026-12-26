// What a home looks like to readers that are not people: /llms.txt, the text copy and JSON-LD.
import { describe, expect, it } from 'vitest';
import { E, FULL, api, approve, completeListing, user } from './helpers';

async function liveHome(overrides = {}) {
  const f = await user('friend@example.com');
  const admin = await user('admin@example.com');
  const id = await completeListing(f.cookie, overrides);
  await api(f.cookie, 'POST', `/api/listings/${id}/submit`);
  const slug = (await approve(admin.cookie, id)).json.slug as string;
  return { id, slug, owner: f };
}
const PRIVATE = /B-502|9800000001|Key with security|friend@example/;

describe('for AI apps', () => {
  it('llms.txt lists the homes that are open, and says how to connect', async () => {
    expect((await api(null, 'GET', '/llms.txt')).text).toContain('No home is open today.');
    const { slug } = await liveHome({ title: 'Flat [with](https://x.example) a\n# view', rental: { ...FULL.rental, maintenanceMonthly: 2000 } });
    const r = await api(null, 'GET', '/llms.txt');
    expect(r.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(r.text).toContain('https://eml.test/mcp');
    expect(r.text).toContain(`- [Flat \\[with\\](https://x.example) a # view](https://eml.test/l/${slug}.md): Baner, Pune; 800 sq ft carpet; ₹32,000 a month with maintenance`);
    expect(r.text).not.toMatch(PRIVATE);
  });

  it('gives a text copy of a live home and of nothing else', async () => {
    const { id, slug, owner } = await liveHome({ description: '# Shouting\n\nQuiet lane.' });
    const page = await api(null, 'GET', `/l/${slug}`);
    expect(page.text).toContain(`<link rel="alternate" type="text/markdown" href="/l/${slug}.md">`);
    const copy = await api(null, 'GET', `/l/${slug}.md`);
    expect(copy.headers.get('link')).toBe(`<https://eml.test/l/${slug}>; rel="canonical"`);
    for (const x of ['# 2 BHK in Test Society, Baner', '- Rent: ₹30,000 a month', '- Deposit: ₹90,000', '- Carpet area: 800 sq ft', '- Maintenance: Not stated', '\\# Shouting', 'NoBroker: https://www.nobroker.in/property/test']) expect(copy.text).toContain(x);
    expect(copy.text).not.toMatch(PRIVATE);
    await api(owner.cookie, 'POST', `/api/listings/${id}/availability`, { to: 'paused' });
    expect((await api(null, 'GET', `/l/${slug}.md`)).status).toBe(404);
    expect((await api(owner.cookie, 'GET', `/l/${slug}.md`)).status).toBe(404); // the owner has the preview page
    const preview = (await api(owner.cookie, 'GET', `/l/${slug}/preview`)).text;
    expect(preview).not.toContain('ld+json');
    expect(preview).not.toContain('text/markdown');
  });

  it('keeps a portal link in one piece, whatever its address holds', async () => {
    const { slug } = await liveHome({ portalLinks: [{ platform: 'nobroker', url: 'https://www.nobroker.in/a_b#[Other](https://other.example)\n## Heading' }] });
    expect((await api(null, 'GET', `/l/${slug}.md`)).text).toContain('- NoBroker: https://www.nobroker.in/a_b#%5BOther%5D(https://other.example)##%20Heading\n');
  });

  it('opens the page, not the text copy, of a home whose name ends in "md"', async () => {
    const { id } = await liveHome();
    await E.DB.prepare("UPDATE listings SET slug = 'flat-md' WHERE id = ?").bind(id).run();
    expect((await api(null, 'GET', '/l/flat-md')).headers.get('content-type')).toContain('text/html');
    expect((await api(null, 'GET', '/l/flat-md.md')).headers.get('content-type')).toContain('text/markdown');
  });

  it('describes a live home to search engines', async () => {
    const { slug } = await liveHome({ title: 'Flat </script><b>x</b>' });
    const page = (await api(null, 'GET', `/l/${slug}`)).text;
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(page)![1]);
    expect(ld).toMatchObject({
      '@type': 'RealEstateListing', name: 'Flat </script><b>x</b>', url: `https://eml.test/l/${slug}`,
      mainEntity: { '@type': 'Accommodation', numberOfBedrooms: 2, floorSize: { value: 800, unitCode: 'FTK' }, address: { addressLocality: 'Pune', addressCountry: 'IN' } },
      offers: { price: 30000, priceCurrency: 'INR', availability: 'https://schema.org/InStock', priceSpecification: { unitCode: 'MON' } },
    });
    expect(ld.image[0]).toMatch(/^https:\/\/eml\.test\/media\//);
    expect(JSON.stringify(ld)).not.toMatch(PRIVATE);
  });
});

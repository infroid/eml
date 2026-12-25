// The small script on tenant pages: gallery and photo viewer, videos, saved homes, live homes on the static pages.
// Every page works without it: photos and videos are links, search is a plain form.
import { type Card, type Photo, homeCard, photoHero } from './html.ts';

const $$ = <T extends Element = HTMLElement>(sel: string, root: Pick<ParentNode, 'querySelectorAll'> = document) => [...root.querySelectorAll<T>(sel)];

// ---------- photos ----------
for (const g of $$('[data-gallery]')) {
  const photos: Photo[] = JSON.parse(g.dataset.gallery!);
  const main = g.querySelector<HTMLImageElement>('.main img')!;
  const count = g.querySelector<HTMLElement>('.count')!;
  const thumbs = $$<HTMLAnchorElement>('[data-show]', g);
  let at = 0;
  const label = () => `${photos[at].alt}, ${at + 1} of ${photos.length}`;
  const show = (n: number) => {
    at = (n + photos.length) % photos.length;
    main.src = photos[at].src;
    main.alt = photos[at].alt;
    count.querySelector('span')!.textContent = label();
    for (const [i, t] of thumbs.entries()) i === at ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current');
  };

  const icon = (d: string) => `<svg class="eml-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const box = document.createElement('dialog');
  box.className = 'eml-viewer';
  box.setAttribute('aria-label', 'All photos');
  box.innerHTML = `<img alt=""><p aria-live="polite"></p><button type="button" class="eml-iconbtn prev" aria-label="Previous photo">${icon('m14.5 6-6 6 6 6')}</button><button type="button" class="eml-iconbtn next" aria-label="Next photo">${icon('m9.5 6 6 6-6 6')}</button><button type="button" class="eml-iconbtn close" aria-label="Close">${icon('m6.5 6.5 11 11M17.5 6.5l-11 11')}</button>`;
  g.appendChild(box);
  const big = box.querySelector('img')!;
  const go = (n: number) => {
    show(n);
    big.src = photos[at].src;
    big.alt = photos[at].alt;
    box.querySelector('p')!.textContent = label();
  };
  const open = (n: number) => (go(n), box.showModal());
  box.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (b?.classList.contains('prev')) go(at - 1);
    else if (b?.classList.contains('next')) go(at + 1);
    else if (b || e.target === box) box.close();
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') go(at - 1);
    if (e.key === 'ArrowRight') go(at + 1);
  });
  let x = 0;
  box.addEventListener('touchstart', (e) => (x = e.touches[0].clientX), { passive: true });
  box.addEventListener('touchend', (e) => {
    const d = e.changedTouches[0].clientX - x;
    if (Math.abs(d) > 48) go(at + (d < 0 ? 1 : -1));
  });

  count.hidden = false;
  count.addEventListener('click', () => open(at));
  main.addEventListener('click', () => open(at));
  for (const t of thumbs)
    t.addEventListener('click', (e) => {
      e.preventDefault();
      const n = Number(t.dataset.show);
      t.hasAttribute('data-open') ? open(n) : show(n);
    });
}

// ---------- videos ----------
for (const a of $$<HTMLAnchorElement>('[data-video]'))
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const f = document.createElement('iframe');
    f.className = 'eml-video';
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.video}?autoplay=1&rel=0`;
    f.title = a.textContent!.trim();
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    a.replaceWith(f);
    f.focus();
  });

// ---------- saved homes: kept in this browser only ----------
interface Saved { slug?: string; url: string; name: string; detail: string; photo: string | null }
const KEY = 'eml-saved';
/** One home can have two addresses: its own page here and its listing page. The slug is the same on both. */
const same = (a: Saved, b: Saved) => (a.slug && b.slug ? a.slug === b.slug : absolute(a.url) === absolute(b.url));
const absolute = (u: string | null) => (u ? new URL(u, location.href).pathname : null);
const read = (): Saved[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
const write = (v: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
function drawSaved() {
  const saved = read();
  for (const b of $$<HTMLButtonElement>('[data-save]')) {
    const on = saved.some((s) => same(s, JSON.parse(b.dataset.save!)));
    b.hidden = false;
    b.setAttribute('aria-pressed', String(on));
    const word = b.querySelector('span');
    if (word) word.textContent = on ? 'Saved' : 'Save';
  }
  const shelf = document.querySelector<HTMLElement>('[data-saved-homes]');
  if (!shelf) return;
  shelf.hidden = !saved.length;
  shelf.querySelector('.eml-homes')!.innerHTML = saved.map((s) => homeCard({ ...s, rent: null })).join('');
  for (const [i, c] of $$('.eml-home', shelf).entries()) {
    c.querySelector('.rent')?.remove(); // the rent may have changed since it was saved
    c.querySelector<HTMLElement>('[data-save]')!.dataset.save = JSON.stringify(saved[i]);
  }
  for (const b of $$<HTMLButtonElement>('[data-save]', shelf)) (b.hidden = false), b.setAttribute('aria-pressed', 'true');
}
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-save]');
  if (!b) return;
  const s: Saved = JSON.parse(b.dataset.save!);
  s.url = absolute(s.url)!;
  s.photo = absolute(s.photo);
  const all = read();
  const rest = all.filter((x) => !same(x, s));
  if (write(rest.length < all.length ? rest : [s, ...all].slice(0, 50))) drawSaved();
});

// ---------- homes from the owner app, shown on the static home and city pages ----------
async function live(box: HTMLElement) {
  const r = await fetch(`/api/public/listings?${box.dataset.live}`, { headers: { accept: 'application/json' } });
  if (!r.ok) return;
  const { results } = (await r.json()) as { results: any[] };
  const here = new Set($$('[data-slug]').map((c) => c.dataset.slug));
  const room = Number(box.dataset.max ?? 12) - box.children.length;
  const shapes = ['', '', 'wide', 'tall'];
  const homes = results
    .filter((l) => !here.has(l.slug))
    .map((l): Card => ({ url: `/l/${l.slug}`, slug: l.slug, photo: l.cover, alt: '', name: l.title, detail: [l.locality, l.city].filter(Boolean).join(', '), rent: l.rent }));
  // The page was built when a home was rented or paused, and it is open again: the live version replaces that card.
  const closed = new Map($$('[data-closed]').map((c) => [c.dataset.closed, c]));
  const inHero = homes.find((h) => closed.get(h.slug)?.matches('.eml-hero'));
  if (inHero) closed.get(inHero.slug)!.outerHTML = photoHero(inHero);
  const cards = homes.filter((h) => h !== inHero).slice(0, Math.max(0, room));
  for (const h of cards) {
    const old = closed.get(h.slug);
    const section = old?.closest<HTMLElement>('.eml-section');
    old?.remove();
    if (section && !section.querySelector('.eml-home')) section.hidden = true;
  }
  if (!cards.length && !inHero) return;
  const stagger = box.classList.contains('eml-stagger');
  box.insertAdjacentHTML('beforeend', cards.map((c, i) => homeCard({ ...c, shape: stagger ? shapes[(box.children.length + i) % 4] : '' })).join(''));
  if (cards.length) for (const el of $$('[data-live-show]')) el.hidden = false;
  for (const el of $$('[data-live-hide]')) el.hidden = true;
}

// ---------- search ----------
for (const f of $$<HTMLFormElement>('form.eml-search')) {
  // Blank fields stay out of the address, so a shared search link is short.
  f.addEventListener('submit', () => { for (const el of $$<HTMLInputElement>('[name]', f)) el.disabled = !el.value; setTimeout(() => { for (const el of $$<HTMLInputElement>('[name]', f)) el.disabled = false; }); });
  if (f.classList.contains('bar')) f.addEventListener('change', (e) => { if ((e.target as Element).tagName === 'SELECT') f.requestSubmit(); });
}
addEventListener('pageshow', () => drawSaved()); // also when coming back with the Back button

drawSaved();
const box = document.querySelector<HTMLElement>('[data-live]');
if (box) live(box).then(drawSaved, () => {});

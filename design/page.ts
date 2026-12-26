// The small script on tenant pages: the rent drawing, gallery and photo viewer, videos, saved homes, live homes on the
// static pages. Every page works without it: photos and videos are links, search is a plain form.
import { COIN, RUPEES_PER_COIN, SQFT_PER_TILE, coinsIn, tilesIn } from './draw.ts';
import { type LiveHome, type Photo, homeCard, inr, keptHome, liveCard, perSqft, sqft } from './html.ts';

const $$ = <T extends Element = HTMLElement>(sel: string, root: Pick<ParentNode, 'querySelectorAll'> = document) => [...root.querySelectorAll<T>(sel)];

// ---------- how much home the rent buys ----------
/** The home the rate comes from, and how the page says it (site/build.mjs). */
interface Ask { rent: number; area: number; says: string }
function rentDrawing(ask: HTMLElement) {
  const home: Ask = JSON.parse(ask.dataset.ask!);
  const range = ask.querySelector<HTMLInputElement>('input[type=range]')!;
  const scene = ask.querySelector<SVGSVGElement>('.scene')!;
  const inOrder = (sel: string) => $$<SVGUseElement>(sel, scene).sort((a, b) => Number(a.style.getPropertyValue('--i')) - Number(b.style.getPropertyValue('--i')));
  const floor = inOrder('.tile'), money = inOrder('.coin');
  const out = ask.querySelector('output')!, says = ask.querySelector('[data-says]')!;
  /** Shows the first n. The ones that change follow each other, nearest first. */
  const fill = (all: SVGUseElement[], n: number) => {
    const was = all.filter((x) => x.classList.contains('on')).length;
    const pace = Math.min(34, 420 / (Math.abs(n - was) || 1));
    for (const [i, x] of all.entries()) {
      x.style.setProperty('--wait', `${Math.round(pace * Math.max(0, n > was ? i - was : was - 1 - i))}ms`);
      x.classList.toggle('on', i < n);
    }
  };
  const draw = () => {
    const rent = Number(range.value), [min, max] = [Number(range.min), Number(range.max)];
    const area = rent === home.rent ? home.area : Math.round((rent * home.area) / home.rent / 10) * 10;
    const coins = coinsIn(rent);
    fill(floor, Math.min(floor.length, tilesIn(area)));
    fill(money, coins);
    for (const [i, c] of money.entries()) c.classList.toggle('hi', i === coins - 1);
    range.style.setProperty('--p', String((rent - min) / (max - min)));
    out.textContent = `${inr(rent)}${rent === max ? ' or more' : ''}`;
    range.setAttribute('aria-valuetext', `${out.textContent}, about ${sqft(area)}`);
    says.textContent = rent === home.rent ? home.says : `At the same ${inr(perSqft(home.rent, home.area))} a sq ft, ${inr(rent)} a month is about ${sqft(area)}.`;
  };
  range.addEventListener('input', draw);
  addEventListener('pageshow', draw); // the browser may bring back an older value
  if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) countAlong(scene, floor, money, ask.querySelector('.read')!);
}
/** Under the pointer the floor rises and the coins part, on springs, and a line beside them counts up to that one. */
function countAlong(scene: SVGSVGElement, floor: SVGUseElement[], money: SVGUseElement[], read: Element) {
  const spot = (u: SVGUseElement) => ({ u, x: Number(u.getAttribute('x')), y: Number(u.getAttribute('y')), at: 0, v: 0, to: 0 });
  const tiles = floor.map(spot), coins = money.map(spot), all = [...tiles, ...coins];
  const on = (s: { u: Element }) => s.u.classList.contains('on');
  let frame = 0, last = 0;
  const step = (t: number) => {
    const dt = Math.min(0.032, (t - last) / 1000 || 0.016);
    let busy = false;
    last = t;
    for (const s of all) {
      if (!s.to && !s.at && !s.v) continue;
      s.v += ((s.to - s.at) * 100 - s.v * 18) * dt;
      s.at += s.v * dt;
      if (Math.abs(s.to - s.at) < 0.05 && Math.abs(s.v) < 0.5) (s.at = s.to), (s.v = 0);
      else busy = true;
      s.u.style.transform = s.at ? `translateY(${(-s.at).toFixed(2)}px)` : '';
    }
    frame = busy ? requestAnimationFrame(step) : 0;
  };
  const settle = (text: string) => {
    if (read.textContent !== text) read.textContent = text;
    if (!frame) (last = performance.now()), (frame = requestAnimationFrame(step));
    scene.classList.toggle('held', !!text);
  };
  const rest = () => { for (const s of all) s.to = 0; };
  scene.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons) return;
    rest();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(scene.getScreenCTM()!.inverse());
    const coin = coins.filter((c) => on(c) && Math.abs(p.x - c.x) < 27 && Math.abs(p.y - c.y - COIN / 2) < 14).sort((a, b) => Math.abs(p.y - a.y) - Math.abs(p.y - b.y))[0];
    if (coin) {
      const n = coins.indexOf(coin) + 1;
      for (const [i, c] of coins.entries()) if (on(c) && c.x === coin.x && i >= n) c.to = 9;
      return settle(`${n} ${n > 1 ? 'coins' : 'coin'}, ${inr(n * RUPEES_PER_COIN)}`);
    }
    const far = (s: { x: number; y: number }) => Math.hypot(p.x - s.x, 2 * (p.y - s.y - 7)); // on the floor, not on the screen
    const tile = tiles.filter(on).sort((a, b) => far(a) - far(b))[0];
    if (!tile || far(tile) > 40) return settle('');
    for (const s of tiles) if (on(s)) s.to = 15 * Math.exp(-((far(s) / 46) ** 2));
    const n = tiles.indexOf(tile) + 1;
    settle(`${n} ${n > 1 ? 'tiles' : 'tile'}, ${sqft(n * SQFT_PER_TILE)}`);
  });
  scene.addEventListener('pointerleave', () => { rest(); settle(''); });
}
for (const ask of $$('[data-ask]')) rentDrawing(ask);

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

// ---------- copy an address ----------
for (const b of $$<HTMLButtonElement>('[data-copy]')) {
  if (!navigator.clipboard) continue;
  const word = b.querySelector('span')!, was = word.textContent;
  let back = 0;
  b.hidden = false;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy!); word.textContent = 'Copied'; } catch { word.textContent = 'Select it'; }
    clearTimeout(back);
    back = window.setTimeout(() => { word.textContent = was; }, 2400);
  });
}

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
  shelf.querySelector('ul')!.innerHTML = saved.map((h) => keptHome({ ...h, rent: null })).join('');
}
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-save]');
  if (!b) return;
  const s: Saved = JSON.parse(b.dataset.save!);
  s.url = absolute(s.url)!;
  s.photo = absolute(s.photo);
  const all = read();
  const rest = all.filter((x) => !same(x, s));
  const onShelf = b.closest<HTMLElement>('[data-saved-homes]');
  if (!write(rest.length < all.length ? rest : [s, ...all].slice(0, 50))) return;
  drawSaved();
  onShelf?.querySelector<HTMLElement>('[data-save]')?.focus(); // the button that was pressed is gone
});

// ---------- homes from the owner app, shown on the static home and city pages ----------
async function live(box: HTMLElement) {
  const r = await fetch(`/api/public/listings?${box.dataset.live}`, { headers: { accept: 'application/json' } });
  if (!r.ok) return;
  const { results } = (await r.json()) as { results: LiveHome[] };
  const here = new Set($$('[data-slug]').map((c) => c.dataset.slug));
  const cards = results
    .filter((l) => !here.has(l.slug))
    .slice(0, Math.max(0, Number(box.dataset.max ?? 12) - here.size))
    .map((l) => liveCard(l, box.dataset.live!.includes('city=')));
  if (!cards.length) return;
  for (const el of $$('[data-live-hide]')) el.hidden = true;
  for (const el of $$('[data-live-show]')) el.hidden = false;
  // The page was built when a home was rented or paused, and it is open again: the live version replaces that card.
  for (const old of $$('[data-closed]').filter((c) => cards.some((h) => h.slug === c.dataset.closed))) old.hidden = true;
  for (const s of $$('[data-closed-homes]')) if (!s.querySelector('.eml-home:not([hidden])')) s.hidden = true;
  box.insertAdjacentHTML('beforeend', cards.map((c) => homeCard(c)).join(''));
}

// ---------- search ----------
for (const f of $$<HTMLFormElement>('form.eml-search')) {
  for (const el of $$<HTMLInputElement>('[data-name]', f)) el.name = el.dataset.name!;
  const fields = $$<HTMLInputElement>('[name]', f);
  // Blank fields stay out of the address, so a shared search link is short. The slider's last stop means any rent.
  const blank = (el: HTMLInputElement) => !el.value || (el.type === 'range' && el.value === el.max);
  f.addEventListener('submit', () => { for (const el of fields) el.disabled = blank(el); setTimeout(() => { for (const el of fields) el.disabled = false; }); });
  if (f.classList.contains('bar')) f.addEventListener('change', (e) => { if ((e.target as Element).tagName === 'SELECT') f.requestSubmit(); });
}
// Phones: the orders of a list slide sideways, so start at the chosen one.
for (const on of document.querySelectorAll<HTMLElement>('.eml-head .eml-pills [aria-current]')) on.parentElement!.scrollLeft = on.offsetLeft - (on.parentElement!.clientWidth - on.offsetWidth) / 2;
addEventListener('eml-homes', () => drawSaved()); // the map looked up other homes
addEventListener('pageshow', () => drawSaved()); // also when coming back with the Back button

drawSaved();
const box = document.querySelector<HTMLElement>('[data-live]');
if (box) live(box).then(drawSaved, () => {});

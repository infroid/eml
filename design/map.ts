// Homes on a map: /browse?view=map. Loaded on that page only. The cards in the list are the data, each with its place, so
// the list and the map always show the same homes. When the map cannot open, the list takes the whole page.
import { MapOff, colour, newMap, openGoogle } from './gmaps.ts';
import { ABOUT_M, type Place, inr, notice, plural } from './html.ts';

interface Home extends Place { slug: string; card: HTMLElement; name: string; rent: number | null }
interface Group { homes: Home[]; at: { lat: number; lng: number }; el: HTMLElement; button: HTMLButtonElement }
/** Two tags closer than this would touch, so they become one. */
const WIDE = 112, HIGH = 52;
/** Close enough to see the houses. Homes that still touch here stand at one gate. */
const CLOSE = 17;

const find = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const view = find('[data-map-view]');
const page = view.closest<HTMLElement>('.eml-wrap')!;
const phone = matchMedia('(max-width: 820px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const say = (text: string, quiet = false) => {
  const el = find('[data-map-says]');
  el.textContent = text;
  el.classList.toggle('eml-sr', quiet);
};
function giveUp(why: MapOff) {
  if (!page.classList.contains('eml-onmap')) return;
  page.classList.remove('eml-onmap', 'finding');
  find('.eml-switch').remove();
  view.insertAdjacentHTML('beforebegin', `<div class="eml-gap">${notice(why.message, 'Here are the same homes in a list.')}</div>`);
}
/** Phones: the search is folded into one button above the map. */
page.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('[data-map-find]');
  if (b) b.setAttribute('aria-expanded', String(page.classList.toggle('finding')));
});

const readHomes = (): Home[] =>
  [...view.querySelectorAll<HTMLElement>('[data-pin]')].map((card) => ({ ...JSON.parse(card.dataset.pin!), card, slug: card.dataset.slug!, name: card.querySelector('.eml-subheading')!.textContent! }));

function show(maps: any) {
  let homes = readHomes();
  let groups: Group[] = [];
  let areas: any[] = [];
  let chosen = new Set<string>(history.state?.map?.on ?? []);
  let drawnAt = -1; // how wide the world was, in pixels, when the tags were grouped. The zoom itself changes before the map has moved
  let searched = ''; // where the map stood when these homes were looked up
  let address = location.pathname + location.search;

  const map = newMap(maps, find('[data-map-canvas]'), { gestureHandling: phone.matches ? 'greedy' : 'cooperative' });
  if (phone.matches) { // the search lies over the top of the map, and a chosen home over the bottom
    const room = Object.assign(document.createElement('div'), { index: -1 });
    room.style.height = '64px';
    map.controls[maps.ControlPosition.RIGHT_TOP].push(room);
  }
  const around = (list: Place[]) => {
    const b = new maps.LatLngBounds();
    for (const h of list) for (const d of [-0.004, 0.004]) b.extend({ lat: h.lat + d, lng: h.lng + d });
    return b;
  };
  /** Where the visitor left it, else the area that was searched, else all homes. */
  function look() {
    const was = history.state?.map;
    const [south, west, north, east] = new URLSearchParams(location.search).get('box')?.split(',').map(Number) ?? [];
    if (was) map.setOptions({ center: was.center, zoom: was.zoom });
    else if (east != null) map.fitBounds({ south, west, north, east }, 0);
    else map.fitBounds(around(homes), phone.matches ? { top: 110, bottom: 50, left: 60, right: 60 } : 60);
  }
  /** Kept with this step of the browser's history, so Back from a home finds the map as it was. */
  const keep = () => map.getCenter() && history.replaceState({ ...history.state, map: { center: map.getCenter().toJSON(), zoom: map.getZoom(), on: [...chosen] } }, '');

  // ---- tags ----
  const layer = document.createElement('div');
  const tags = new (class extends maps.OverlayView {
    onAdd() { (this as any).getPanes().overlayMouseTarget.append(layer); }
    onRemove() { layer.remove(); }
    draw() {
      if (width() !== drawnAt) regroup();
      for (const g of groups) { const p = spot(g.at); g.el.style.transform = `translate(${p.x}px, ${p.y}px)`; }
    }
  } as any)();
  const width = (): number => tags.getProjection().getWorldWidth();
  const spot = (p: { lat: number; lng: number }): { x: number; y: number } => tags.getProjection().fromLatLngToDivPixel(new maps.LatLng(p.lat, p.lng));

  function regroup() {
    drawnAt = width();
    const held = groups.find((g) => g.button === document.activeElement);
    const next: { x: number; y: number; homes: Home[] }[] = [];
    for (const h of homes) {
      const { x, y } = spot(h);
      const near = next.find((g) => Math.abs(g.x - x) < WIDE && Math.abs(g.y - y) < HIGH);
      if (near) near.homes.push(h);
      else next.push({ x, y, homes: [h] });
    }
    groups = next.map((g) => tag(g.homes));
    layer.replaceChildren(...groups.map((g) => g.el));
    mark();
    if (held) groups.find((g) => g.homes.includes(held.homes[0]))?.button.focus({ preventScroll: true });
  }
  function tag(list: Home[]): Group {
    const [h] = list, many = list.length > 1;
    const mean = (k: 'lat' | 'lng') => list.reduce((n, x) => n + x[k], 0) / list.length;
    const el = document.createElement('div'), button = document.createElement('button');
    el.className = `eml-pin${many ? ' many' : h.about ? ' about' : ''}`;
    button.type = 'button';
    button.textContent = many ? plural(list.length, 'home') : h.rent == null ? 'Ask' : inr(h.rent);
    button.setAttribute('aria-label', many ? `${plural(list.length, 'home')} close together: ${list.map((x) => x.name).join(', ')}` : `${h.name}, ${h.rent == null ? 'rent on request' : `${inr(h.rent)} a month`}${h.about ? ', somewhere in this area' : ''}`);
    el.appendChild(button);
    const g = { homes: list, at: { lat: mean('lat'), lng: mean('lng') }, el, button };
    button.addEventListener('click', () => press(g));
    for (const [event, on] of [['pointerenter', true], ['pointerleave', false]] as const) button.addEventListener(event, () => { for (const x of list) x.card.classList.toggle('hot', on); });
    maps.OverlayView.preventMapHitsFrom(button); // a press on a tag is not a press on the map
    return g;
  }
  const mark = () => { for (const g of groups) g.button.setAttribute('aria-pressed', String(g.homes.some((h) => chosen.has(h.slug)))); };

  /** Homes that come apart closer up are shown closer up; homes at one gate are chosen together. */
  function press(g: Group) {
    const closer = 2 ** (CLOSE - map.getZoom()), first = spot(g.homes[0]);
    const apart = closer > 1 && g.homes.some((h) => { const p = spot(h); return Math.abs(p.x - first.x) * closer >= WIDE || Math.abs(p.y - first.y) * closer >= HIGH; });
    if (!apart) return choose(g.homes);
    const b = new maps.LatLngBounds();
    for (const h of g.homes) b.extend(h);
    map.fitBounds(b, 90);
  }
  function choose(list: Home[]) {
    chosen = new Set(list.map((h) => h.slug));
    for (const h of homes) h.card.classList.toggle('on', chosen.has(h.slug));
    mark();
    keep();
    if (!list.length) return;
    say(`Chosen: ${list.map((h) => h.name).join(', ')}`, true);
    const box = find('[data-map-list]'), card = list[0].card.getBoundingClientRect();
    if (!phone.matches) return box.scrollTo({ top: box.scrollTop + card.top - box.getBoundingClientRect().top, behavior: calm.matches ? 'auto' : 'smooth' });
    find('[data-map-list] .eml-cells').scrollLeft = 0;
    const under = (groups.find((g) => g.homes.includes(list[0]))?.button.getBoundingClientRect().bottom ?? 0) + 24 - card.top;
    if (under <= 0) return;
    if (area.hidden) searched = ''; // our own move, not a look at another area
    map.panBy(0, under);
  }
  view.addEventListener('pointerover', (e) => hot(e, true));
  view.addEventListener('pointerout', (e) => hot(e, false));
  view.addEventListener('focusin', (e) => hot(e, true));
  view.addEventListener('focusout', (e) => hot(e, false));
  function hot(e: Event, on: boolean) {
    const card = (e.target as Element).closest('.eml-home');
    if (card) groups.find((g) => g.homes.some((h) => h.card === card))?.button.classList.toggle('hot', on);
  }

  function drawAreas() {
    for (const a of areas) a.setMap(null);
    areas = homes.filter((h) => h.about).map((h) => new maps.Circle({ map, center: { lat: h.lat, lng: h.lng }, radius: ABOUT_M, strokeColor: colour('--ink'), strokeWeight: 1.5, fillColor: colour('--ink'), fillOpacity: 0.07, clickable: false }));
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawAreas);

  // ---- another area ----
  const area = find<HTMLButtonElement>('[data-map-area]');
  const standing = () => `${map.getCenter().toUrlValue(4)},${map.getZoom()}`;
  map.addListener('idle', () => {
    searched ||= standing();
    area.hidden = searched === standing();
    keep();
  });
  map.addListener('click', () => choose([]));
  area.addEventListener('click', () => {
    const q = new URLSearchParams(location.search);
    for (const k of ['city', 'q', 'page']) q.delete(k); // the area takes the place of these
    const [south, west, north, east] = map.getBounds().toUrlValue(4).split(',');
    q.set('box', [south, west, north, east].join(','));
    void swap(`${location.pathname}?${q}`, true);
  });
  /** Looks the homes up and changes the list and the tags. The map itself stays, so it is not counted again. */
  async function swap(url: string, forward: boolean) {
    area.disabled = true;
    say('Looking');
    try {
      const r = await fetch(url);
      const next = new DOMParser().parseFromString(await r.text(), 'text/html');
      const parts = ['.eml-intro', '[data-map-head]', '[data-map-list]'].map((sel) => [find(sel), next.querySelector(sel)] as const);
      if (!r.ok || parts.some(([, to]) => !to)) throw new Error('not a map page');
      for (const [from, to] of parts) from.replaceWith(to!);
      document.title = next.title;
      if (forward) history.pushState(null, '', url);
    } catch {
      return location.assign(url);
    }
    address = location.pathname + location.search;
    const q = new URLSearchParams(location.search);
    for (const el of find<HTMLFormElement>('form.eml-search').elements as unknown as HTMLInputElement[]) if (el.name) el.value = q.get(el.name) ?? '';
    page.classList.remove('finding');
    homes = readHomes();
    chosen = new Set(history.state?.map?.on ?? []);
    if (!forward) look();
    searched = forward ? standing() : '';
    drawnAt = -1;
    tags.draw();
    drawAreas();
    choose(homes.filter((h) => chosen.has(h.slug)));
    area.hidden = true;
    area.disabled = false;
    say(homes.length ? find('.eml-intro .eml-lead').textContent! : 'No home is open here yet', !!homes.length);
    dispatchEvent(new Event('eml-homes')); // page.ts: hearts on the new cards
  }
  addEventListener('popstate', () => { if (address !== location.pathname + location.search) void swap(location.href, false); });

  look();
  tags.setMap(map);
  drawAreas();
  maps.event.addListenerOnce(map, 'idle', () => {
    say(homes.length ? 'The map is open' : 'No home is open here yet', !!homes.length);
    if (chosen.size) choose(homes.filter((h) => chosen.has(h.slug)));
  });
}

if (page.classList.contains('eml-onmap')) openGoogle(() => giveUp(new MapOff())).then(show).catch((e) => { console.error(e); giveUp(e instanceof MapOff ? e : new MapOff()); });

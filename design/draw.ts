// The line drawings: tiles for space, coins for rent, a tower for the floor, a door for the state of a listing.
// Pure functions that return SVG text, so the static site, the Worker, the owner app and the page script draw the same.
// The grammar follows Hairline by Lucas Marques (MIT, github.com/lucasmarkes/hairline): rounded solids seen from above,
// a full line outside and one faint line inside, opaque so nothing shows through, one bright line per drawing, no words.
// Lines, fills and motion are in eml.css under "drawings". Only erasable TypeScript here: Node runs this file as it is.

type Pt = [number, number];
interface Sample { x: number; y: number; nx: number; ny: number }

// ---------- geometry ----------
const K = Math.SQRT1_2;
const UP = Math.sqrt(3) / 2;
const n1 = (n: number) => Math.round(n * 10) / 10;
/** World to screen, the 2:1 view: x runs down to the right, y down to the left, z up. */
const P = (x: number, y: number, z = 0): Pt => [(x - y) * K, ((x + y) * K) / 2 - z * UP];
const d = (pts: Pt[], close = true) => `M${pts.map((p) => `${n1(p[0])} ${n1(p[1])}`).join('L')}${close ? 'Z' : ''}`;

/** A rounded rectangle on the ground, as points that know which way they face. */
function ring(x0: number, y0: number, x1: number, y1: number, r: number, n = 5): Sample[] {
  const c = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const corners: [number, number, number][] = [[x1 - c, y1 - c, 0], [x0 + c, y1 - c, 90], [x0 + c, y0 + c, 180], [x1 - c, y0 + c, 270]];
  return corners.flatMap(([cx, cy, a]) => Array.from({ length: n + 1 }, (_, i) => {
    const t = ((a + (90 * i) / n) * Math.PI) / 180;
    return { x: cx + c * Math.cos(t), y: cy + c * Math.sin(t), nx: Math.cos(t), ny: Math.sin(t) };
  }));
}
const at = (s: Sample[], z: number) => s.map((q) => P(q.x, q.y, z));
/** The part of a ring that faces the viewer, in order. */
function facing(s: Sample[]) {
  const on = s.map((q) => q.nx + q.ny > 0.02);
  const start = on.findIndex((v, i) => v && !on[(i - 1 + s.length) % s.length]);
  const out: Sample[] = [];
  for (let i = 0; i < s.length && on[(start + i) % s.length]; i++) out.push(s[(start + i) % s.length]);
  return out;
}
function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Pt[]) => {
    const h: Pt[] = [];
    for (const q of list) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

const inside = ([x, y]: Pt, shape: Pt[]) =>
  shape.reduce((hit, [ax, ay], i) => { const [bx, by] = shape[(i + 1) % shape.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);

// ---------- a drawing ----------
interface Attrs { cls?: string; i?: number }
const attrs = (cls: string, o: Attrs) => `class="${cls}${o.cls ? ` ${o.cls}` : ''}"${o.i == null ? '' : ` style="--i:${o.i}"`}`;
/** Collects shapes back to front and remembers how much room they need. */
function sheet() {
  let body = '';
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const see = (pts: Pt[]) => {
    for (const [x, y] of pts) (box[0] = Math.min(box[0], x)), (box[1] = Math.min(box[1], y)), (box[2] = Math.max(box[2], x)), (box[3] = Math.max(box[3], y));
    return pts;
  };
  const s = {
    raw: (t: string) => ((body += t), s),
    see: (...pts: Pt[]) => (see(pts), s),
    /** A closed shape that hides what is behind it. */
    shape: (pts: Pt[], o: Attrs = {}) => ((body += `<path ${attrs('s', o)} d="${d(see(pts))}"/>`), s),
    line: (pts: Pt[], cls = 'c') => ((body += `<path class="${cls}" d="${d(see(pts), false)}"/>`), s),
    dot: (p: Pt, r: number, cls = 's') => (see([p]), (body += `<circle class="${cls}" cx="${n1(p[0])}" cy="${n1(p[1])}" r="${r}"/>`), s),
    /** A rounded block. `r` rounds its corners, `b` sets how far in the faint line runs. */
    block: (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: Attrs & { r?: number; b?: number } = {}) => {
      const r = o.r ?? 4, b = o.b ?? 2;
      const foot = ring(x0, y0, x1, y1, r);
      const top = ring(x0 + b, y0 + b, x1 - b, y1 - b, Math.max(0.5, r - b));
      const g = o.i != null || o.cls;
      body += `${g ? `<g ${attrs('b', o)}>` : ''}<path class="s" d="${d(see(hull([...at(foot, z0), ...at(foot, z1)])))}"/><path class="c" d="${d(at(facing(top), z1), false)}"/>${g ? '</g>' : ''}`;
      return s;
    },
    coin: (p: Pt, o: Attrs = {}) => (see([[p[0] - RX, p[1] - RY], [p[0] + RX, p[1] + RY + COIN]]), (body += `<use href="#eml-coin" x="${n1(p[0])}" y="${n1(p[1])}" ${attrs('coin', o)}/>`), s),
    tile: (p: Pt, o: Attrs = {}) => (see([[p[0] - TILE * K, p[1] - 5], [p[0] + TILE * K, p[1] + TILE * K]]), (body += `<use href="#eml-tile" x="${n1(p[0])}" y="${n1(p[1])}" ${attrs('tile', o)}/>`), s),
    svg: (cls = '', o: { pad?: number; label?: string; box?: number[] } = {}) => {
      const pad = o.pad ?? 3;
      const [a, b, c, e] = o.box ?? box;
      const w = Math.ceil(c - a + pad * 2), h = Math.ceil(e - b + pad * 2);
      return `<svg class="eml-fig${cls ? ` ${cls}` : ''}" viewBox="${n1(a - pad)} ${n1(b - pad)} ${w} ${h}" width="${w}" height="${h}" ${o.label ? `role="img" aria-label="${o.label}"` : 'aria-hidden="true"'}>${body}</svg>`;
    },
  };
  return s;
}

// ---------- the two units ----------
/** One tile is 50 sq ft, one coin is ₹2,500 a month: the same everywhere on the site. */
export const SQFT_PER_TILE = 50;
export const RUPEES_PER_COIN = 2500;
export const tilesIn = (sqft: number) => Math.max(1, Math.round(sqft / SQFT_PER_TILE));
export const coinsIn = (rupees: number) => Math.max(1, Math.round(rupees / RUPEES_PER_COIN));
const TILE = 27, PITCH = 31, THICK = 5;
const RX = 25, RY = 12.5;
/** How much one coin adds to a stack, in the units of the drawing. */
export const COIN = 7;
const arc = (rx: number, ry: number, x: number, sweep: number) => `a${rx} ${ry} 0 0 ${sweep} ${x} 0`;
const symbols = (() => {
  const t = sheet().block(0, 0, 0, TILE, TILE, THICK, { r: 5, b: 2.6 }).svg('');
  const tile = t.slice(t.indexOf('>') + 1, -6);
  const rim = 4;
  const coin = `<path class="s" d="M${-RX} 0v${COIN}${arc(RX, RY, 2 * RX, 0)}v${-COIN}${arc(RX, RY, -2 * RX, 0)}Z"/><path class="c" d="M${-RX + rim} 0.8${arc(RX - rim, RY - rim / 2, 2 * (RX - rim), 0)}"/>`;
  return `<g id="eml-tile">${tile}</g><g id="eml-coin">${coin}</g>`;
})();
/** Put this once in every page: tiles and coins are drawn once and reused. */
export const SPRITE = `<svg class="eml-sprite" width="0" height="0" aria-hidden="true"><defs>${symbols}</defs></svg>`;

const across = (n: number) => (n > 60 ? 10 : 5);
/** Where tile i of n lies. Rows of five fill from the back, so they can be counted. */
export const tileAt = (i: number, n: number): Pt => P((i % across(n)) * PITCH, Math.floor(i / across(n)) * PITCH);
const STACK = 20;
const LEAN = 66;
/** Where coin i stands. Stacks of twenty, from the ground up; ten in the owner app, where one more must be seen. */
export const coinAt = (i: number, stack = STACK): Pt => [Math.floor(i / stack) * LEAN, -(i % stack) * COIN];
/** Room for `n` tiles or coins, for the drawings the owner app grows one by one. */
export const floorBox = (n: number) => { const row = across(n), [l, r, b] = [tileAt(row * Math.floor((n - 1) / row), n), tileAt(row - 1, n), tileAt(n - 1, n)]; return [l[0] - 22, -8, r[0] - l[0] + 44, Math.max(b[1], r[1]) + 30]; };
export const pileBox = (n: number, stack: number) => [-RX - 3, -(stack - 1) * COIN - RY - 3, (Math.ceil(n / stack) - 1) * LEAN + 2 * RX + 6, stack * COIN + 2 * RY + 6];
/** A drawing stops here: 6,000 sq ft and ₹2,00,000 a month. html.ts says so in words when it does. */
export const MAX_TILES = 120, MAX_COINS = 80;

export function tiles(sqft: number, cls = '') {
  const n = Math.min(MAX_TILES, tilesIn(sqft));
  const s = sheet();
  for (let i = 0; i < n; i++) s.tile(tileAt(i, n), { i: n - 1 - i });
  return s.svg(`tiles${cls ? ` ${cls}` : ''}`);
}
export function coins(rupees: number, cls = '') {
  const n = Math.min(MAX_COINS, coinsIn(rupees));
  const s = sheet();
  for (let i = 0; i < n; i++) s.coin(coinAt(i), { i: i % STACK, cls: i === n - 1 ? 'hi' : '' });
  return s.svg(`coins${cls ? ` ${cls}` : ''}`);
}
/** The deposit, counted in months of rent: one stack is one month. From five stacks on they stand in two rows. */
export function deposit(rupees: number, rent: number) {
  const full = coinsIn(rent), times = Math.min(12, rupees / rent);
  const stacks = Math.ceil(times - 0.02), row = stacks > 4 ? Math.ceil(stacks / 2) : stacks;
  const s = sheet();
  for (const j of [...Array(stacks).keys()].sort((p, q) => Number(q >= row) - Number(p >= row))) {
    const [x, y] = j < row ? [j * LEAN, 0] : [(j - row) * LEAN + LEAN / 2, -LEAN / 3];
    const high = Math.max(1, Math.round(Math.min(1, times - j) * full));
    for (let i = 0; i < high; i++) s.coin([x, y - i * COIN], { i, cls: j === stacks - 1 && i === high - 1 ? 'hi' : '' });
  }
  return s.svg('coins');
}
/** The two units on their own, for the key. */
export const oneTile = () => sheet().tile([0, 0]).svg('unit');
export const oneCoin = () => sheet().coin([0, 0]).svg('unit');
/** No coins: the place where the first would stand. */
export const noCoin = '<path class="dash" d="M-25 0a25 12.5 0 0 0 50 0a25 12.5 0 0 0-50 0Z"/>';
export const noCoins = () => `<svg class="eml-fig coins" viewBox="-28 -15 56 30" width="56" height="30" aria-hidden="true">${noCoin}</svg>`;

/** The floor grows as a square: tile n joins the shell around the first n. */
const shell = (n: number) => { const k = Math.floor(Math.sqrt(n)), r = n - k * k; return r < k ? [k, r] : [2 * k - r, k]; };
/** The tenant's question as a drawing: every tile and coin the rent slider can reach. page.ts shows as many as the rent buys. */
export function rentScene(maxTiles: number, maxCoins: number, tilesOn: number, coinsOn: number) {
  const side = Math.ceil(Math.sqrt(maxTiles)) * PITCH;
  const s = sheet().block(-13, -13, -9, side + 9, side + 9, 0, { r: 14, b: 3.4 });
  const floor = Array.from({ length: maxTiles }, (_, i) => ({ i, at: shell(i) })).sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0]);
  for (const { i, at: [x, y] } of floor) s.tile(P(x * PITCH, y * PITCH), { i, cls: i < tilesOn ? 'on' : '' });
  // the coins stand on their own plinth, one stack nearer than the other so neither hides
  const x0 = side + 34, y0 = -34, step = 78, stacks = Math.ceil(maxCoins / STACK);
  s.block(x0, y0, -9, x0 + step * stacks + 8, y0 + 86, 0, { r: 14, b: 3.4 });
  for (let i = 0; i < maxCoins; i++) {
    const [x, y] = P(x0 + 43 + Math.floor(i / STACK) * step, y0 + 43, 0);
    s.coin([x, y - COIN - (i % STACK) * COIN], { i, cls: i < coinsOn ? (i === coinsOn - 1 ? 'on hi' : 'on') : '' });
  }
  return s.svg('scene', { pad: 4 });
}

// ---------- the tower ----------
/** The home's floor slides out of the building. */
export function tower(floor: number, floors: number) {
  const total = Math.max(floors, floor, 1);
  const pitch = Math.max(5.5, Math.min(24, 380 / (total + 1)));
  const s = sheet().block(-14, -14, -7, 108, 90, 0, { r: 12, b: 3 });
  for (let i = 0; i <= total; i++) {
    const home = i === floor;
    const out = home ? 46 : 0;
    s.block(out, 0, i * pitch, 82 + out, 66, i * pitch + pitch * 0.8, { r: 9, b: Math.min(3.4, pitch / 3), cls: home ? 'home hi' : i > floor ? 'up' : 'low', i: Math.abs(i - floor) });
  }
  s.see(P(82, 0, (total + 1) * pitch + 14));
  return s.svg('tower');
}

// ---------- the lease ----------
/** Six months to a row. The months you commit to stand; the rest are only marked out. */
export function months(term: number, lock: number) {
  const n = Math.min(36, term);
  const s = sheet();
  for (let i = 0; i < n; i++) {
    const p: Pt = P((i % 6) * PITCH, Math.floor(i / 6) * PITCH);
    if (i < lock) s.tile(p, { i, cls: i === lock - 1 ? 'hi' : '' });
    else {
      const q = ring((i % 6) * PITCH + 1, Math.floor(i / 6) * PITCH + 1, (i % 6) * PITCH + TILE - 1, Math.floor(i / 6) * PITCH + TILE - 1, 5);
      s.shape(at(q, 0), { cls: 'dash' });
    }
  }
  return s.svg('months');
}
/** Thirty days, and the one on which we ask. */
export function days() {
  const s = sheet();
  for (let i = 0; i < 30; i++) {
    const x = (i % 6) * 21, y = Math.floor(i / 6) * 21, last = i === 29;
    s.block(x, y, 0, x + 17, y + 17, last ? 20 : 3, { r: 4, b: 2, cls: last ? 'hi' : '' });
  }
  return s.svg('days');
}

// ---------- doors: the state of a listing ----------
export type DoorState = 'open' | 'ajar' | 'shut' | 'locked' | 'planned' | 'off';
const W = 92, H = 150, T = 10, J = 9;
/** Angle of the leaf in degrees, for the states that have one hung. */
export const DOOR_ANGLE: Record<DoorState, number | null> = { open: 104, ajar: 24, shut: 0, locked: 0, planned: null, off: null };
export function door(state: DoorState, angle = DOOR_ANGLE[state], cls = '') {
  const s = sheet().block(-22, -14, -6, 116, 100, 0, { r: 12, b: 3 });
  s.block(26, 36, 0, 70, 66, 2.6, { r: 5, b: 2.4 });
  const wall = (x: number, z: number): Pt => P(x, T, z);
  // the frame: one solid with an opening, and the depth of the wall seen through it
  s.shape(hull([P(0, 0), P(W, 0), P(0, T), P(W, T), P(0, 0, H), P(W, 0, H), P(0, T, H), P(W, T, H)]));
  s.line([wall(W, 0), wall(W, H), wall(0, H)]);
  s.shape([wall(J, 0), wall(W - J, 0), wall(W - J, H - J), wall(J, H - J)]);
  const back = P(J, 0);
  s.line([P(J, 0), [back[0], ((J + 2 * T) * K) / 2 - (H - J) * UP]]).line([P(J, T), P(J, 0), P(W - J - T, 0)]);
  const w = W - 2 * J, h = H - J - 1.5;
  if (state === 'planned') return s.shape([wall(J + 5, 0), wall(W - J - 5, 0), wall(W - J - 5, H - J - 6), wall(J + 5, H - J - 6)], { cls: 'dash' }).svg(`door${cls ? ` ${cls}` : ''}`, { box: DOOR_BOX });
  // the leaf: a thin slab hung at the left jamb, or taken off and stood beside the frame
  const a = ((angle ?? 0) * Math.PI) / 180;
  const [hx, hy] = angle == null ? [58, 72] : [J, T];
  const u: Pt = [Math.cos(a), Math.sin(a)], nrm: Pt = [-Math.sin(a), Math.cos(a)];
  const near = u[0] - u[1] > 0; // which face we see
  const spot = (along: number, z: number, side: number): Pt => P(hx + u[0] * along + nrm[0] * side, hy + u[1] * along + nrm[1] * side, z);
  const thick = 5, face = near ? thick : 0;
  const corners = [0, thick].flatMap((k) => [spot(0, 0, k), spot(w, 0, k), spot(w, h, k), spot(0, h, k)]);
  s.raw(`<g class="leaf${state === 'open' ? ' hi' : ''}">`).shape(hull(corners));
  s.line([spot(w, 0, face), spot(w, h, face), spot(0, h, face)]);
  s.line([spot(12, 14, face), spot(w - 12, 14, face), spot(w - 12, h - 14, face), spot(12, h - 14, face), spot(12, 14, face)]);
  const knob = spot(w - 6, 70, face);
  if (state === 'locked') {
    s.dot(knob, 3.4);
  } else if (state === 'shut') {
    // a card on the handle: not now
    s.raw('<g class="hi">').shape([spot(w - 19, 60, face), spot(w - 1.5, 60, face), spot(w - 1.5, 28, face), spot(w - 19, 28, face)]).raw('</g>').line([spot(w - 17, 60, face), knob, spot(w - 3.5, 60, face)], 'm').dot(knob, 3.4);
  } else s.dot(knob, 3.4);
  s.raw('</g>');
  if (state === 'locked') plant(s, P(96, 46));
  return s.svg(`door${cls ? ` ${cls}` : ''}`, { box: DOOR_BOX });
}
/** A plant on the doorstep: someone lives here. */
function plant(s: ReturnType<typeof sheet>, [x, y]: Pt) {
  const leaf = (dx: number, dy: number, bend: number) => `<path class="s" d="M${n1(x)} ${n1(y - 20)}Q${n1(x + bend)} ${n1(y - 20 + dy * 0.45)} ${n1(x + dx)} ${n1(y - 20 + dy)}Q${n1(x + dx * 0.35 + bend * 0.2)} ${n1(y - 20 + dy * 0.7)} ${n1(x)} ${n1(y - 20)}Z"/>`;
  s.raw(`<g class="hi">${leaf(-17, -25, -17)}${leaf(17, -27, 16)}${leaf(-8, -39, -10)}${leaf(9, -42, 10)}${leaf(-22, -9, -10)}${leaf(22, -10, 10)}</g>`);
  s.raw(`<path class="s" d="M${n1(x - 12)} ${n1(y - 20)}l2.5 19a9.5 4.7 0 0 0 19 0l2.5-19a12 5.6 0 0 0-24 0Z"/><path class="c" d="M${n1(x - 12)} ${n1(y - 20)}a12 5.6 0 0 0 24 0"/>`);
}
/** Every door has the same frame around it, so a row of doors lines up. */
const DOOR_BOX = [P(-22, 100)[0] - 2, P(0, 0, H)[1] - 8, P(116, -14)[0] + 2, P(116, 100, -6)[1] + 1];

// ---------- things that hold nothing: empty states ----------
/** A key board with bare hooks: no home to show. */
export function keyBoard() {
  const s = sheet().block(-14, -20, -6, 190, 46, 0, { r: 12, b: 3 }).block(0, 0, 0, 176, 9, 92, { r: 4, b: 2.4 });
  s.line([P(10, 9, 82), P(166, 9, 82), P(166, 9, 10), P(10, 9, 10), P(10, 9, 82)]);
  for (const [row, z] of [60, 28].entries())
    for (let i = 0; i < 5; i++) {
      const x = 26 + i * 31, hi = row === 0 && i === 1 ? ' hi' : '';
      const p = P(x, 9, z), q = P(x, 21, z - 2);
      s.dot(p, 4, `s${hi}`).line([p, q, [q[0], q[1] - 6]], `m${hi}`);
    }
  return s.svg('board');
}
/** A plot marked out with pegs and string: the home that is not there. */
export function plot() {
  const s = sheet().block(-20, -20, -8, 190, 150, 0, { r: 14, b: 3 });
  const pegs: Pt[] = [[0, 0], [170, 0], [170, 130], [0, 130]];
  s.shape(at(ring(26, 22, 144, 108, 6), 0), { cls: 'dash' });
  const top = pegs.map(([x, y]) => P(x + 3, y + 3, 24));
  s.line([top[3], top[0], top[1]], 'm');
  pegs.forEach(([x, y], i) => s.block(x, y, 0, x + 7, y + 7, 32, { r: 3, b: 1.6, cls: i === 2 ? 'hi' : '' }));
  s.line([top[1], top[2], top[3]], 'm');
  return s.svg('plot');
}
/** An in-tray with nothing in it: no listing is waiting. */
export function tray() {
  const x1 = 150, y1 = 110, z = 24;
  const out = ring(0, 0, x1, y1, 12), inn = ring(7, 7, x1 - 7, y1 - 7, 7);
  const s = sheet().raw('<g class="hi">').shape(hull([...at(out, 0), ...at(out, z)])).raw('</g>').shape(at(inn, z));
  // the seam between floor and far walls, as far as the near rim lets us see it
  const seam: Pt[] = [];
  for (let y = y1 - 9; y > 9; y -= 3) seam.push(P(9, y, 5));
  for (let x = 9; x < x1 - 9; x += 3) seam.push(P(x, 9, 5));
  const rim = at(inn, z);
  return s.line(seam.filter((p) => inside(p, rim))).line(at(facing(ring(3, 3, x1 - 3, y1 - 3, 10)), z)).svg('tray');
}

// ---------- the owner's way: a page, photos, a stamp ----------
/** A stamp standing on a listing: read by a person. */
export function stamp() {
  const s = sheet();
  for (let i = 0; i < 3; i++) s.block(i * 2, 6 - i * 3, i * 4, 128 + i * 2, 96 - i * 3, i * 4 + 3, { r: 5, b: 2 });
  for (let i = 0; i < 4; i++) s.line([P(18, 18 + i * 15, 11), P(i === 3 ? 50 : 66, 18 + i * 15, 11)]);
  s.raw('<g class="hi">').block(78, 40, 11, 114, 76, 23, { r: 9, b: 2.4 }).raw('</g>');
  const c = P(96, 58, 23);
  s.shape([[c[0] - 6, c[1]], [c[0] - 5, c[1] - 26], [c[0] + 5, c[1] - 26], [c[0] + 6, c[1]]]);
  s.dot([c[0], c[1] - 34], 12);
  return s.svg('stamp');
}
/** An agreement, standing: a line for each person, or for each step. The ones that are done carry a signature. */
export function agreement(lines: number, done: number) {
  const n = Math.max(1, Math.min(8, lines)), wide = 96, tall = 58 + n * 26;
  const s = sheet().block(-14, -16, -6, wide + 14, 34, 0, { r: 10, b: 3 }).block(0, 0, 0, wide, 6, tall, { r: 2, b: 1.4 });
  for (const [i, end] of [52, 82, 70].entries()) s.line([P(13, 6, tall - 15 - i * 10), P(end, 6, tall - 15 - i * 10)]);
  for (let i = 0; i < n; i++) {
    const z = tall - 64 - i * 26;
    s.line([P(13, 6, z), P(wide - 13, 6, z)]);
    if (i < done) s.line(Array.from({ length: 29 }, (_, k) => P(17 + k * 1.7, 6, z + 8 + Math.sin(k * 0.8) * (8 - k * 0.2))), i === done - 1 ? 'm hi' : 'm');
  }
  return s.svg('agreement');
}
/** Three framed photos on a ledge: the least a listing needs. */
export function frames(filled = 3) {
  const s = sheet().block(-10, -8, -6, 178, 52, 0, { r: 10, b: 3 });
  for (let i = 0; i < 3; i++) {
    const x = i * 58, y = 2 + i * 7, z = i === 1 ? 62 : 52;
    if (i >= filled) { s.shape([P(x, y + 5), P(x + 48, y + 5), P(x + 48, y + 5, z), P(x, y + 5, z)], { cls: 'dash' }); continue; }
    s.block(x, y, 0, x + 48, y + 5, z, { r: 2, b: 1.4, cls: i === filled - 1 ? 'hi' : '' });
    s.line([P(x + 7, y + 5, 7), P(x + 41, y + 5, 7), P(x + 41, y + 5, z - 7), P(x + 7, y + 5, z - 7), P(x + 7, y + 5, 7)]);
    s.line([P(x + 7, y + 5, 18), P(x + 20, y + 5, 30), P(x + 28, y + 5, 21), P(x + 34, y + 5, 27), P(x + 41, y + 5, 19)]);
  }
  return s.svg('frames');
}
/** Two keys on a ring: what an app may do for you. */
export function keys() {
  const s = sheet();
  const key = (x: number, y: number, turn: number, cls: string) => {
    const t = (turn * Math.PI) / 180;
    const to = (a: number, b: number, z: number): Pt => P(x + a * Math.cos(t) - b * Math.sin(t), y + a * Math.sin(t) + b * Math.cos(t), z);
    const outline = (z: number) => {
      const bow = Array.from({ length: 25 }, (_, i) => { const q = ((20 + (320 * i) / 24) * Math.PI) / 180; return to(20 * Math.cos(q), 20 * Math.sin(q), z); });
      return [...bow, to(84, -7, z), to(84, 0, z), to(78, 0, z), to(78, 14, z), to(70, 14, z), to(70, 7, z), to(62, 7, z), to(62, 14, z), to(54, 14, z), to(54, 7, z)];
    };
    s.raw(`<g class="${cls}">`).shape(outline(0)).shape(outline(4)).shape(Array.from({ length: 20 }, (_, i) => to(-4 + 7 * Math.cos((i / 10) * Math.PI), 7 * Math.sin((i / 10) * Math.PI), 4))).raw('</g>');
  };
  key(0, 52, -14, '');
  key(8, 8, 8, 'hi');
  return s.svg('keys');
}

/** A home with its roof off, and what it earns a month beside it. */
export function cutaway() {
  const s = sheet().block(-16, -16, -9, 236, 176, 0, { r: 16, b: 3.4 });
  const wall = 40;
  // floor boards as tiles, faint
  s.shape(at(ring(0, 0, 220, 160, 3), 0));
  for (let i = 1; i < 7; i++) s.line([P(i * 31.4, 6), P(i * 31.4, 160)]);
  // far walls, one solid
  s.shape([P(0, 160, 0), P(0, 160, wall), P(0, 0, wall), P(220, 0, wall), P(220, 0, 0), P(220, 6, 0), P(6, 6, 0), P(6, 160, 0)]);
  s.line([P(6, 160, 0), P(6, 160, wall), P(6, 6, wall), P(220, 6, wall)]).line([P(6, 6, 0), P(6, 6, wall)]).line([P(220, 6, 0), P(220, 6, wall)]).line([P(6, 160, 0), P(6, 160, wall)]);
  // a wide window on the right wall, a door on the left one
  s.shape([P(134, 6, 10), P(200, 6, 10), P(200, 6, 33), P(134, 6, 33)]).line([P(156, 6, 10), P(156, 6, 33)]).line([P(178, 6, 10), P(178, 6, 33)]);
  s.shape([P(6, 146, 0), P(6, 122, 0), P(6, 122, 34), P(6, 146, 34)]).dot(P(6, 141, 16), 1.8);
  // bedroom: bed and pillows, behind a low wall
  s.block(14, 16, 0, 78, 62, 11, { r: 5, b: 2.4 }).block(17, 20, 11, 31, 38, 15, { r: 3, b: 1.6 }).block(17, 41, 11, 31, 59, 15, { r: 3, b: 1.6 });
  s.line([P(44, 16, 11), P(44, 62, 11)]);
  s.block(92, 6, 0, 97, 74, wall * 0.62, { r: 1.5, b: 1.2 });
  // living: sofa, table, rug
  s.block(116, 20, 0, 190, 28, 20, { r: 3, b: 1.6 }).block(116, 28, 0, 190, 48, 10, { r: 3, b: 1.6 }).line([P(153, 28, 10), P(153, 48, 10)]);
  s.shape(at(ring(112, 58, 196, 116, 8), 0), { cls: 'thin' });
  s.block(134, 72, 0, 174, 100, 9, { r: 7, b: 2 });
  // kitchen counter along the left wall
  s.block(10, 84, 0, 30, 114, 18, { r: 2, b: 1.4 }).line([P(15, 90, 18), P(25, 90, 18), P(25, 100, 18), P(15, 100, 18), P(15, 90, 18)]);
  const foot = P(236, 60);
  for (let i = 0; i < 14; i++) s.coin([foot[0] + 34, foot[1] + 58 - i * COIN], { i, cls: i === 13 ? 'hi' : '' });
  return s.svg('cutaway');
}

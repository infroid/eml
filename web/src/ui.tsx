// The design system's parts as Preact components, for the owner app. Styles: design/eml.css. The public pages use the
// same markup from design/html.ts.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { DOOR_ANGLE, type DoorState, MAX_COINS, MAX_TILES, SPRITE, coinAt, coinsIn, door, floorBox, months, noCoin, pileBox, tileAt, tilesIn } from '../../design/draw';
import { inr } from '../../design/html';
import { ICONS } from '../../design/icons';
import { LOGO, SYMBOL } from '../../worker/src/brand';

const cx = (...a: unknown[]) => a.filter(Boolean).join(' ');
type Kids = { children?: ComponentChildren };
export type Option = string | [string, string];
const pair = (o: Option): [string, string] => (Array.isArray(o) ? o : [o, o]);

export const Icon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg class="eml-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] ?? '' }} />
);

// ---------- drawings ----------
/** Any drawing from design/draw.ts. */
export const Figure = ({ svg, class: c }: { svg: string; class?: string }) => <div class={cx('art', c)} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A listing as a door. When its state changes, the leaf swings to the new place. */
export function Door({ state }: { state: DoorState }) {
  const [angle, set] = useState(DOOR_ANGLE[state]);
  useEffect(() => {
    const to = DOOR_ANGLE[state], from = angle;
    if (to == null || from == null || to === from || calm()) return set(to);
    const start = performance.now();
    let frame = requestAnimationFrame(function swing(t) {
      const k = Math.min(1, (t - start) / 700);
      set(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) frame = requestAnimationFrame(swing);
    });
    return () => cancelAnimationFrame(frame);
  }, [state]);
  return <Figure svg={door(state, DOOR_ANGLE[state] == null ? null : (angle ?? DOOR_ANGLE[state]))} />;
}
/** The rent as coins. Only the coins that are new drop in. `room` keeps the drawing still while the pile grows. */
export function CoinPile({ rupees, stack = 10, room = 40 }: { rupees: number; stack?: number; room?: number }) {
  const n = rupees > 0 ? Math.min(MAX_COINS, coinsIn(rupees)) : 0;
  const [x, y, w, h] = pileBox(Math.max(n, room), stack);
  return (
    <div class="eml-pile" aria-hidden="true"><svg class="eml-fig coins" viewBox={`${x} ${y} ${w} ${h}`} width={w} height={h}>
      {!n && <g dangerouslySetInnerHTML={{ __html: noCoin }} />}
      {Array.from({ length: n }, (_, i) => { const [cx, cy] = coinAt(i, stack); return <use key={i} href="#eml-coin" x={cx} y={cy} class={`coin${i === n - 1 ? ' hi' : ''}`} />; })}</svg></div>
  );
}
/** The size as tiles. Before there is one, the floor is only marked out. */
export function TileFloor({ sqft }: { sqft: number }) {
  if (!(sqft > 0)) return <Figure svg={months(18, 0)} />;
  const n = Math.min(MAX_TILES, tilesIn(sqft));
  const [x, y, w, h] = floorBox(Math.max(n, 15));
  return (
    <div class="eml-floor" aria-hidden="true"><svg class="eml-fig tiles" viewBox={`${x} ${y} ${w} ${h}`} width={w} height={h}>
      {Array.from({ length: n }, (_, i) => { const [cx, cy] = tileAt(i, n); return <use key={i} href="#eml-tile" x={cx.toFixed(1)} y={cy.toFixed(1)} class="tile" />; })}</svg></div>
  );
}

// ---------- buttons ----------
interface ButtonProps extends Kids { variant?: 'primary' | 'plain'; size?: 'sm' | 'lg'; icon?: string; wide?: boolean; busy?: boolean; href?: string; disabled?: boolean; type?: 'button' | 'submit'; onClick?: () => void; pressed?: boolean; target?: string }
export function Button({ variant, size, icon, wide, busy, href, children, type = 'button', onClick, disabled, pressed, target }: ButtonProps) {
  const cls = cx('eml-btn', variant && `eml-btn-${variant}`, size && `eml-btn-${size}`, wide && 'eml-btn-wide');
  const inner = <>{busy ? <span class="eml-dots" aria-hidden="true"><i /><i /><i /></span> : icon && <Icon name={icon} size={size === 'sm' ? 18 : 20} />}<span>{children}</span></>;
  return href
    ? <a class={cls} href={href} target={target} rel={target ? 'noopener' : undefined}>{inner}</a>
    : <button type={type} class={cls} disabled={disabled || busy} aria-busy={busy || undefined} aria-pressed={pressed} onClick={onClick}>{inner}</button>;
}
export const IconButton = ({ icon, label, onClick, expanded }: { icon: string; label: string; onClick?: () => void; expanded?: boolean }) => (
  <button type="button" class="eml-iconbtn" aria-label={label} aria-expanded={expanded} onClick={onClick}><Icon name={icon} /></button>
);

// ---------- fields ----------
interface FieldProps { label: string; note?: string; hint?: string; error?: string }
function Field({ id, label, note, hint, error, children }: FieldProps & Kids & { id: string }) {
  return (
    <div class="eml-field"><span class="eml-label-row"><label for={id}>{label}</label>{note && <span>{note}</span>}</span>{children}
      {error ? <p class="eml-error" id={`${id}-m`}><Icon name="alert" size={17} />{error}</p> : hint && <p class="eml-hint" id={`${id}-m`}>{hint}</p>}</div>
  );
}
type InputProps = FieldProps & { value: string | number; onValue: (v: string, el: HTMLInputElement) => void; prefix?: string; suffix?: string; multiline?: boolean; disabled?: boolean; type?: string; placeholder?: string; maxLength?: number; inputMode?: 'numeric' | 'decimal' | 'tel' | 'url' | 'text'; list?: string[]; autocomplete?: string };
export function TextField({ label, note, hint, error, value, onValue, prefix, suffix, multiline, list, ...rest }: InputProps) {
  const id = useId();
  const T: any = multiline ? 'textarea' : 'input';
  return (
    <Field {...{ id, label, note, hint, error }}><span class={cx('eml-control', prefix && 'has-prefix')}>{prefix && <span class="eml-prefix" aria-hidden="true">{prefix}</span>}
      <T id={id} class="eml-input" aria-invalid={error ? 'true' : undefined} aria-describedby={hint || error ? `${id}-m` : undefined} list={list ? `${id}-l` : undefined} {...rest} value={value} onInput={(e: any) => onValue(e.currentTarget.value, e.currentTarget)} />
      {list && <datalist id={`${id}-l`}>{list.map((x) => <option key={x} value={x} />)}</datalist>}
      {suffix && <span class="eml-suffix" aria-hidden="true">{suffix}</span>}</span></Field>
  );
}
const digits = (v: unknown) => String(v ?? '').replace(/[^0-9]/g, '');
/** Whole numbers only, shown with Indian commas; gives back plain digits. The caret keeps its place while the commas move. */
export const NumberField = ({ value, onValue, ...p }: InputProps) => (
  <TextField inputMode="numeric" autocomplete="off" {...p} value={digits(value) ? Number(digits(value)).toLocaleString('en-IN') : ''} onValue={(v, el) => {
    let after = digits(v.slice(el.selectionStart ?? v.length)).length;
    onValue(digits(v), el);
    requestAnimationFrame(() => {
      let i = el.value.length;
      while (after > 0 && i > 0) if (/\d/.test(el.value[--i])) after--;
      if (document.activeElement === el) el.setSelectionRange(i, i);
    });
  }} />
);
export const MoneyField = (p: InputProps) => <NumberField prefix="₹" {...p} />;
export function SelectField({ label, note, hint, error, options, value, onValue }: FieldProps & { options: Option[]; value: string; onValue: (v: string) => void }) {
  const id = useId();
  return (
    <Field {...{ id, label, note, hint, error }}><span class="eml-control"><select id={id} class="eml-input" value={value} onChange={(e) => onValue(e.currentTarget.value)}>
      {options.map((o) => { const [v, l] = pair(o); return <option key={v} value={v}>{l}</option>; })}</select><span class="eml-suffix"><Icon name="down" size={18} /></span></span></Field>
  );
}
export function Choice({ label, options, value, onValue }: { label: string; options: Option[]; value: string; onValue: (v: string) => void }) {
  const n = useId();
  return (
    <fieldset class="eml-choice"><legend>{label}</legend><div>{options.map((o) => {
      const [k, l] = pair(o);
      return <label key={k}><input type="radio" name={n} value={k} checked={value === k} onChange={() => onValue(k)} /><span>{l}</span></label>;
    })}</div></fieldset>
  );
}
export const Checkbox = ({ label, hint, checked, disabled, onValue }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onValue: (v: boolean) => void }) => (
  <label class="eml-check"><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onValue(e.currentTarget.checked)} /><span>{label}{hint && <span class="eml-hint">{hint}</span>}</span></label>
);

// ---------- messages ----------
const NOTICE_ICON = { info: 'info', good: 'check', wrong: 'alert' };
export type Tone = keyof typeof NOTICE_ICON;
export const Notice = ({ tone = 'info', title, children, action }: { tone?: Tone; title?: string; action?: ComponentChildren } & Kids) => (
  <div class={cx('eml-notice', tone === 'wrong' && tone)} role={tone === 'wrong' ? 'alert' : 'status'}><Icon name={NOTICE_ICON[tone]} size={24} /><div>{title && <b>{title}</b>}{children && <p>{children}</p>}</div>{action && <div class="act">{action}</div>}</div>
);
type Undo = () => Promise<unknown>;
/** What was just done. Every call is a new message with its own eight seconds, also when the words are the same. */
export function useToast() {
  const [said, set] = useState<{ text: string; undo?: Undo } | null>(null);
  return { said, say: (text: string, undo?: Undo) => set(text ? { text, undo } : null), clear: () => set(null) };
}
/** A line at the bottom that goes away by itself; give `onUndo` where the action can be taken back. */
export function Toast({ said, onUndo, onDone }: { said: { text: string }; onUndo?: () => void; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 8000); return () => clearTimeout(t); }, [said]);
  return <div class="eml-toaster"><div class="eml-toast" role="status"><span>{said.text}</span>{onUndo && <button type="button" onClick={onUndo}>Undo</button>}</div></div>;
}
export const EmptyState = ({ art, title, children, action, level: H = 'h2' }: { art: string; title: string; action?: ComponentChildren; level?: 'h1' | 'h2' } & Kids) => (
  <div class="eml-empty"><Figure svg={art} /><div class="words"><H class="eml-heading">{title}</H><p class="eml-copy eml-soft">{children}</p>{action}</div></div>
);
export function Dialog({ title, children, actions, onClose }: { title: string; actions: ComponentChildren; onClose: () => void } & Kids) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const inside = () => [...el.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea')].filter((x) => !(x as HTMLButtonElement).disabled);
    (el.querySelector<HTMLElement>('textarea,input') ?? inside()[0] ?? el).focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      const f = inside();
      if (e.key !== 'Tab' || !f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus());
      else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus());
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); before?.focus(); };
  }, []);
  return <div class="eml-scrim"><div class="eml-dialog" ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}><h2 class="eml-heading" id={id}>{title}</h2>{children}<div class="foot">{actions}</div></div></div>;
}

// ---------- content ----------
export type FactRow = [string, ComponentChildren];
export const Facts = ({ rows }: { rows: FactRow[] }) => <dl class="eml-facts">{rows.filter(([, v]) => v != null && v !== '' && v !== false).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export const More = ({ title, open, children }: { title: string; open?: boolean } & Kids) => <details class="eml-more" open={open}><summary>{title}<Icon name="down" /></summary><div>{children}</div></details>;
export const Steps = ({ items, current }: { items: string[]; current: number }) => (
  <ol class="eml-steps">{items.map((s, i) => <li key={s} class={i < current ? 'done' : undefined} aria-current={i === current ? 'step' : undefined}><i>{i < current && <Icon name="check" size={18} />}</i><span>{s}{i < current && <span class="eml-sr"> (done)</span>}</span></li>)}</ol>
);
/** Between 8 and 12 small photos to a row: the count that leaves the last row most nearly full. */
const evenColumns = (n: number) => (n <= 8 ? 8 : [12, 11, 10, 9, 8].reduce((best, c) => ((c - (n % c)) % c < (best - (n % best)) % best ? c : best)));
export function Gallery({ photos }: { photos: { src: string; alt: string }[] }) {
  const [at, set] = useState(0);
  const p = photos[Math.min(at, photos.length - 1)];
  if (!p) return null;
  return (
    <div class="eml-gallery"><div class="eml-photo main"><img src={p.src} alt={p.alt} /><span class="count" aria-live="polite">{p.alt}, {photos.indexOf(p) + 1} of {photos.length}</span></div>
      {photos.length > 1 && <div class="thumbs" style={`--cols:${evenColumns(photos.length)}`}>{photos.map((q, n) => <button type="button" key={q.src} aria-current={q === p ? 'true' : undefined} aria-label={`Show photo ${n + 1}: ${q.alt}`} onClick={() => set(n)}><img src={q.src} alt="" loading="lazy" /></button>)}</div>}</div>
  );
}
const SCALE = (low: number, high: number): [number, number] => [Math.floor((low * 0.85) / 1000) * 1000, Math.ceil((high * 1.15) / 1000) * 1000];
export function RentRange({ low, high, value, source }: { low: number; high: number; value?: number; source: string }) {
  const [a, b] = SCALE(low, high);
  const at = (n: number) => Math.max(0, Math.min(100, ((n - a) / (b - a)) * 100));
  return (
    <div class="eml-range"><p>Homes like this ask <b>{low === high ? inr(low) : `${inr(low)} to ${inr(high)}`}</b>.{value ? ` Yours is ${inr(value)}.` : ''}</p>
      <div class="scale" role="img" aria-label={`${value ? `Your rent ${inr(value)}, range` : 'Range'} ${inr(low)} to ${inr(high)}`}><span class="band" style={`left:${at(low)}%;width:${Math.max(1, at(high) - at(low))}%`} />{value ? <span class="you" style={`left:clamp(20px, ${at(value)}%, calc(100% - 20px))`} /> : null}</div>
      <div class="ends"><span>{inr(a)}</span><span>{inr(b)}</span></div><p class="eml-hint">{source}</p></div>
  );
}
export function Meter({ label, used, limit, status }: { label: string; used: number | null; limit: number; status: string }) {
  const over = status === 'over';
  return (
    <div class="eml-meter"><div class="top"><span>{label}</span><span class="eml-soft">{used == null ? 'Not available' : `${used.toLocaleString('en-IN')} of ${limit.toLocaleString('en-IN')}`}</span></div>
      <div class={cx('eml-track', over && 'wrong')} role="meter" aria-label={label} aria-valuenow={used ?? 0} aria-valuemin={0} aria-valuemax={limit}><i style={`width:${Math.min(100, ((used ?? 0) / limit) * 100)}%`} /></div>
      {(over || status === 'warn') && <span class="eml-hint">{over ? 'Limit reached for today' : 'Close to today’s limit'}</span>}</div>
  );
}
/** `acts`: the last column holds buttons, and on a phone each row stacks its first two cells beside them. The roles keep it a table for screen readers there. */
export const Table = ({ caption, columns, rows, acts }: { caption: string; columns: string[]; rows: { key: string; cells: ComponentChildren[] }[]; acts?: boolean }) => (
  <div class="eml-tablewrap" tabIndex={0} role="region" aria-label={caption}><table class={cx('eml-table', acts && 'acts')} role="table"><caption class="eml-sr">{caption}</caption><thead role="rowgroup"><tr role="row">{columns.map((c) => <th key={c} scope="col" role="columnheader">{c || <span class="eml-sr">What you can do</span>}</th>)}</tr></thead><tbody role="rowgroup">{rows.map((r) => <tr key={r.key} role="row">{r.cells.map((c, i) => <td key={i} role="cell">{c}</td>)}</tr>)}</tbody></table></div>
);
/** Doors that are only marked out, while the real ones load. */
export const DoorsSkeleton = () => (
  <div class="eml-cells eml-doors eml-waiting" style="--cols:3" aria-hidden="true">{[0, 1, 2].map((i) => <div class="eml-door" key={i}><Figure svg={door('planned')} /><span class="eml-bone" style="height:22px;width:46%" /><span class="eml-bone" style="height:22px;width:82%;margin-top:10px" /></div>)}</div>
);

// ---------- the page around it ----------
type MenuItem = { label: string; icon: string; href?: string; onClick?: () => void; narrow?: boolean };
function Menu({ items }: { items: MenuItem[] }) {
  const [open, set] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: Event) => { if ((e as KeyboardEvent).key === 'Escape' || (e.type === 'pointerdown' && !ref.current!.contains(e.target as Node))) set(false); };
    document.addEventListener('keydown', f);
    document.addEventListener('pointerdown', f);
    return () => { document.removeEventListener('keydown', f); document.removeEventListener('pointerdown', f); };
  }, []);
  return (
    <div class="eml-menu" ref={ref}><IconButton icon="person" label="Account" expanded={open} onClick={() => set(!open)} />{open && <div class="list">{items.map((x) => (x.href
      ? <a key={x.label} href={x.href} class={x.narrow ? 'eml-phone-only' : undefined} onClick={() => set(false)}><Icon name={x.icon} />{x.label}</a>
      : <button type="button" key={x.label} onClick={() => (set(false), x.onClick?.())}><Icon name={x.icon} />{x.label}</button>))}</div>}</div>
  );
}
const Mark = ({ svg, class: c }: { svg: string; class: string }) => <span class={c} dangerouslySetInnerHTML={{ __html: svg }} />;
/** Frame of every app screen. `links` is empty when signed out. */
export function Shell({ children, links = [], menu, dock }: Kids & { links?: { label: ComponentChildren; href: string; on: boolean; count?: number; wide?: boolean }[]; menu?: MenuItem[]; dock?: JSX.Element }) {
  return (
    <div class="eml eml-page"><div dangerouslySetInnerHTML={{ __html: SPRITE }} /><a class="eml-skip" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>Skip to content</a>
      <header class="eml-top"><a class="brand" href={menu ? '#/' : '/'} aria-label="EaseMyLease home">{menu ? <><Mark svg={LOGO} class="wide-only" /><Mark svg={SYMBOL} class="phone-only symbol" /></> : <Mark svg={LOGO} class="" />}</a>
        <nav aria-label="Main">{menu ? links.map((l) => <a key={l.href} href={l.href} class={l.wide ? 'wide-only' : undefined} aria-current={l.on ? 'page' : undefined}>{l.label}{!!l.count && <span class="n">{l.count}<span class="eml-sr"> waiting for you</span></span>}</a>) : <><a class="wide-only" href="/browse">Homes</a><a class="wide-only" href="/owners/">For owners</a><a href="/app/" aria-current="page">List your home</a></>}{menu && <Menu items={menu} />}</nav></header>
      <main id="main" tabIndex={-1} class="eml-wrap">{children}</main>
      <footer class="eml-foot"><p>Straight from owners. No brokerage.</p><nav aria-label="More"><a href="/browse">Homes</a><a href="/ai/">Use your AI</a><a href="/owners/">For owners</a><a href="/privacy/">Privacy</a></nav></footer>{dock}</div>
  );
}

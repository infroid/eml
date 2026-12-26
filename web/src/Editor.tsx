import { useEffect, useState } from 'preact/hooks';
import { door, frames, stamp } from '../../design/draw';
import { ROOMS, areaOf, cardLine, coinKey, homeCard, homes, inr, longDate, monthlyOf, perSqft, plural, sqft, tileKey } from '../../design/html';
import { missingWords, place } from './Dashboard';
import { FairRent } from './FairRent';
import { PinField } from './PinMap';
import { type Me, api, shrink, youtubeId } from './api';
import { Button, Checkbox, Choice, CoinPile, DoorsSkeleton, EmptyState, Facts, Figure, Icon, IconButton, MoneyField, Notice, NumberField, SelectField, Steps, TextField, TileFloor, Toast, type Tone, useToast } from './ui';

const PLATFORMS: [string, string][] = [['99acres', '99acres'], ['nobroker', 'NoBroker'], ['housing', 'Housing.com'], ['magicbricks', 'MagicBricks'], ['facebook', 'Facebook'], ['other', 'Another site']];
const SIZES = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', '5 BHK'];
const FURNISHING: [string, string][] = [['unfurnished', 'Unfurnished'], ['semi-furnished', 'Semi-furnished'], ['fully-furnished', 'Fully furnished']];
const CITIES = ['Pune', 'Goa'];

type F = Record<string, any>;
/** "3 BHK" has 3 bedrooms, "1 RK" has none. */
const bedroomsOf = (size?: string) => { const m = /^(\d+)\s*(BHK|RK)/i.exec(size ?? ''); return m ? (m[2].toUpperCase() === 'RK' ? 0 : Number(m[1])) : ''; };
const whole = (n: unknown) => (typeof n === 'number' ? String(Math.round(n)) : (n ?? ''));
/** Used when the owner has not written a headline. */
const headline = (f: F) => f.title?.trim() || `${f.configuration} ${f.society?.trim() ? `at ${f.society.trim()}` : `in ${f.locality?.trim() || f.city?.trim() || 'the city'}`}`;
const num = (v: string) => (v === '' ? undefined : Number(v));

/** Only the fields the API accepts (the listing may carry extra imported fields we must not send back). */
function toPayload(f: F) {
  const out: F = {
    title: headline(f), summary: f.summary || null, description: f.description || null,
    location: { city: f.city, locality: f.locality, society: f.society || null, pincode: f.pincode?.trim() || null, pin: f.pin },
    unit: { configuration: f.configuration, bedrooms: num(f.bedrooms), bathrooms: num(f.bathrooms), carpetAreaSqft: num(f.carpet), furnishing: f.furnishing },
    rental: { expectedRent: num(f.rent), securityDeposit: num(f.deposit), availableFrom: f.availableFrom || undefined, negotiable: !!f.negotiable },
    contact: { name: f.contactName, phone: f.phone, publishPhone: !!f.publishPhone },
    flatNumber: f.flatNumber || null,
    portalLinks: (f.portals ?? []).filter((p: F) => p.url?.trim()).map((p: F) => ({ platform: p.platform, url: p.url.trim() })),
  };
  const strip = (o: F): F => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(typeof v === 'number' && Number.isNaN(v))).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) ? strip(v) : v]));
  return strip(out);
}

/** Only what changed. A rent-only edit must not carry the title or phone, or a new rent would wait for a review. */
function changedOnly(now: F, before: F): F {
  const out: F = {};
  for (const [k, v] of Object.entries(now)) {
    const b = before[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'pin') { // a pin is one value
      const sub = changedOnly(v, (b && typeof b === 'object' ? b : {}) as F);
      if (Object.keys(sub).length) out[k] = sub;
    } else if (JSON.stringify(v) !== JSON.stringify(b)) out[k] = v;
  }
  return out;
}

/** The form edits the first video only. Other videos (and titles) are kept; clearing the field removes the first one. */
function videosChange(f: F, existing: { youtubeId: string; title?: string }[]) {
  const yt = youtubeId(f.video ?? '');
  const first = existing[0]?.youtubeId ?? null;
  if (yt === first) return undefined;
  return yt ? [{ youtubeId: yt }, ...existing.slice(1)] : existing.slice(1);
}

function fromListing(l: F, saved = false): F {
  return {
    title: l.title ?? '', summary: l.summary ?? '', description: l.description ?? '',
    city: l.location?.city ?? '', locality: l.location?.locality ?? '', society: l.location?.society ?? '', pincode: l.location?.pincode ?? '', pin: l.location?.pin ?? null,
    configuration: l.unit?.configuration ?? (saved ? '' : '2 BHK'), bedrooms: l.unit?.bedrooms ?? (saved ? '' : bedroomsOf(l.unit?.configuration ?? '2 BHK')), bathrooms: l.unit?.bathrooms ?? '', carpet: whole(l.unit?.carpetAreaSqft),
    furnishing: l.unit?.furnishing ?? (saved ? '' : 'semi-furnished'),
    rent: l.rental?.expectedRent ?? '', deposit: l.rental?.securityDeposit ?? '', availableFrom: l.rental?.availableFrom ?? '', negotiable: !!l.rental?.negotiable,
    contactName: l.contact?.name ?? '', phone: l.contact?.phone ?? '', publishPhone: !!l.contact?.publishPhone,
    portals: [...(l.portalLinks ?? []), ...Array(Math.max(0, 2 - (l.portalLinks ?? []).length)).fill({ platform: 'nobroker', url: '' })].map((p: F) => ({ ...p })),
    flatNumber: l.flatNumber ?? '', video: l.videos?.[0]?.youtubeId ? `https://youtu.be/${l.videos[0].youtubeId}` : '',
  };
}

/** Same rule as submitListing: drafts, rejected ones, a change that was sent back, and paused or rented imports that were never approved. */
const canSubmit = (l: F) => ['draft', 'rejected'].includes(l.status) || l.edit === 'sent_back' || (['paused', 'rented'].includes(l.status) && !l.publishedAt);
/** Tenants know an approved version, so a change waits beside it. */
const isApproved = (l: F) => !!l.publishedAt && ['published', 'paused', 'rented'].includes(l.status);
const savedWords = (l: F) => {
  if (l.edit) return l.edit === 'waiting' ? 'Saved. We read the change before tenants see it.' : 'Saved. Send it again when it is ready.';
  if (l.status === 'draft') return 'Draft saved. You can come back to it any time.';
  return l.status === 'rejected' ? 'Saved. Send it again when it is ready.' : 'Saved.';
};

/** The home as tenants will meet it in a list. */
function card(l: F, url: string) {
  const u = l.unit ?? {}, monthly = monthlyOf(l.rental ?? {}), carpet = u.carpetWithBalconiesSqft ?? u.carpetAreaSqft;
  return homes(homeCard({ url, photo: l.photos[0]?.url ?? null, alt: '', name: l.title, area: areaOf(u), areaNote: carpet ? undefined : 'super built-up', rent: monthly, detail: cardLine(place(l), perSqft(monthly, carpet), u.furnishing, l.rental?.availableFrom), save: false }));
}

type Msg = { tone: Tone; title: string; text: string };
const FAILED = 'That did not work';

export function Editor({ id: initialId, me }: { id?: string; me: Me }) {
  const [id, setId] = useState(initialId);
  const [step, setStep] = useState(0);
  const [f, setF] = useState<F>(fromListing({ title: '', unit: {}, location: { city: 'Pune' }, contact: { name: me.name ?? '' } }));
  const [listing, setListing] = useState<F | null>(null);
  const [base, setBase] = useState<F | null>(null); // the saved form values, to send only what changed
  const [msg, setMsg] = useState<Msg | null>(null);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [uploads, setUploads] = useState<{ src: string; done: boolean }[]>([]);
  const [over, setOver] = useState(false);
  const put = (k: string) => (v: unknown) => setF({ ...f, [k]: v });
  const text = (k: string) => ({ value: f[k], onValue: put(k) });
  const bad = (m: string, title = FAILED) => (setMsg({ tone: 'wrong', title, text: m }), window.scrollTo(0, 0));
  const setPortal = (i: number, patch: F) => setF({ ...f, portals: f.portals.map((p: F, j: number) => (j === i ? { ...p, ...patch } : p)) });
  const go = (n: number) => (setStep(n), window.scrollTo(0, 0));

  useEffect(() => {
    if (!initialId) return;
    api('GET', `/api/listings/${initialId}`).then((l) => (setListing(l), setF(fromListing(l, !!l.publishedAt)), setBase(fromListing(l, true)))) // our guesses only fill a home that was never live: on an approved one, a saved guess would wait for a review
     .catch((e) => bad(e.message, 'We could not open this listing'));
  }, [initialId]);

  async function save(): Promise<F | undefined> {
    setBusy(true); setMsg(null);
    try {
      let l: F;
      if (id && base && listing) {
        const p = changedOnly(toPayload(f), toPayload(base));
        if (f.video !== base.video) {
          const v = videosChange(f, listing.videos ?? []); // only when the field was edited since the last save
          if (v) p.videos = v;
        }
        l = Object.keys(p).length ? await api('PATCH', `/api/listings/${id}`, p) : listing; // nothing changed: no request
      } else {
        const p = toPayload(f);
        const yt = youtubeId(f.video ?? '');
        if (yt) p.videos = [{ youtubeId: yt }];
        l = id ? await api('PATCH', `/api/listings/${id}`, p) : await api('POST', '/api/listings', p);
      }
      setId(l.id); setListing(l); setBase({ ...f });
      if (!id) history.replaceState(null, '', `#/edit/${l.id}`);
      return l;
    } catch (e: any) {
      bad(e.detail?.[0] ? `${e.detail[0].path?.join('.')}: ${e.detail[0].message}` : e.message, 'Your changes are not saved yet');
    } finally { setBusy(false); }
  }
  const next = async () => { if (await save()) go(step + 1); };
  const keep = async () => { const l = await save(); if (l) toast.say(savedWords(l)); };

  async function addFiles(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? []).filter((x) => x.type.startsWith('image/'));
    if (!list.length || busy) return;
    const lid = id ?? (await save())?.id;
    if (!lid) return;
    setBusy(true); setMsg(null);
    const waiting = list.map((file) => ({ src: URL.createObjectURL(file), done: false }));
    setUploads(waiting);
    let failure = '';
    try {
      for (const [i, file] of list.entries()) {
        const blob = await shrink(file);
        await api('POST', `/api/listings/${lid}/photos?room=other`, undefined, blob);
        waiting[i] = { ...waiting[i], done: true };
        setUploads([...waiting]);
      }
    } catch (e: any) { failure = e.message; }
    // Photos accepted before a failure are on the server: always show them, and keep the original error.
    const reloadError = await reload(lid);
    for (const w of waiting) URL.revokeObjectURL(w.src);
    setUploads([]);
    if (failure || reloadError) bad(failure || reloadError);
    setBusy(false);
  }
  /** Reload the listing; returns an error text (also when the change itself went through) or ''. */
  async function reload(lid: string) {
    try { setListing(await api('GET', `/api/listings/${lid}`)); return ''; } catch (e: any) { return `Saved, but the page could not reload (${e.message}). Reload the page to see the latest.`; }
  }
  async function photoAction(fn: () => Promise<unknown>) {
    setMsg(null);
    let failure = '';
    try { await fn(); } catch (e: any) { failure = e.message; }
    const reloadError = await reload(id!);
    if (failure || reloadError) bad(failure || reloadError);
  }
  const removePhoto = (pid: string) => photoAction(() => api('DELETE', `/api/listings/${id}/photos/${pid}`));
  const tagPhoto = (pid: string, room: string) => photoAction(() => api('PATCH', `/api/listings/${id}/photos/${pid}`, { room }));
  async function submit() {
    setBusy(true); setMsg(null);
    try {
      setListing(await api('POST', `/api/listings/${id}/submit`));
      setSent(true); window.scrollTo(0, 0);
    } catch (e: any) { bad(e.detail?.missing ? `It still needs ${missingWords(e.detail.missing)}.` : e.message); } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <div class="eml-split eml-hello"><div class="eml-stack words"><h1 class="eml-title">Sent. We will read it</h1><p class="eml-lead">{listing?.edit ? 'Your change takes over once a person has checked it. Until then the earlier version stays.' : `${listing?.title} goes live once a person has checked it. You will see its door open under My homes.`}</p>
        <div class="eml-row"><Button variant="primary" size="lg" href="#/">Go to my homes</Button><Button size="lg" href={`/l/${listing?.slug}/preview`}>See the page</Button></div></div><Figure svg={stamp()} /></div>
    );
  }

  // An empty form would take typing that the loaded home then replaces, or be saved over a home that did not load.
  if (initialId && !listing) {
    return (
      <div class="eml-under" aria-busy={!msg}>{msg ? <EmptyState level="h1" art={door('shut')} title={msg.title} action={<Button href="#/">Go to my homes</Button>}>{msg.text}</EmptyState>
        : <><h1 class="eml-sr">Edit your home</h1><span class="eml-sr" role="status">Loading</span><DoorsSkeleton /></>}</div>
    );
  }

  const live = listing?.status === 'published', approved = !!listing && isApproved(listing);
  const photos: any[] = listing?.photos ?? [];
  const lowDeposit = Number(f.deposit) > 0 && Number(f.deposit) < Number(f.rent);
  const balconied = listing?.unit?.carpetWithBalconiesSqft; // imported homes carry this figure; it is the one tenants see
  const ready = !!listing && !listing.missing.length && canSubmit(listing);
  const group = (title: string, note: string, body: preact.ComponentChildren) => (
    <section><div><h2 class="eml-heading">{title}</h2>{note && <p class="eml-soft">{note}</p>}</div>{body}</section>
  );
  const area = balconied ?? Number(f.carpet), monthly = monthlyOf({ ...listing?.rental, expectedRent: Number(f.rent) || null });
  const rate = perSqft(monthly, area);
  const fair = <FairRent city={f.city} bedrooms={f.bedrooms} locality={f.locality} furnishing={f.furnishing} rent={Number(f.rent)} />;

  return (
    <div class="eml-add">
      <div class="eml-stack eml-intro"><h1 class="eml-title">{initialId ? 'Edit your home' : 'Add a home'}</h1><Steps items={['The home', 'Photos', 'Check and send']} current={step} /></div>
      <div class="eml-stack">
        {msg && <Notice tone={msg.tone} title={msg.title}>{msg.text}</Notice>}
        {(listing?.status === 'rejected' || listing?.edit === 'sent_back') && listing.reviewNote && <Notice tone="wrong" title="From the reviewer">{listing.reviewNote}</Notice>}
        {approved && step === 0 && <Notice title={live ? 'This home is live' : 'This home is approved'}>Rent, deposit and the ready date change at once. We read any other change first, and tenants see the earlier version until then.{live && ' To hide something right away, pause the home.'}</Notice>}
        {approved && step === 1 && <Notice title="New photos wait too">Tenants see the earlier photos until we have read the change, also the ones you remove here.</Notice>}
      </div>

      {step === 0 && (
        <div class="eml-split form"><div class="eml-parts">
          {group('Where it is', '', <div class="eml-form"><TextField label="City" list={CITIES} {...text('city')} /><TextField label="Area" placeholder="Hinjewadi Phase 3" {...text('locality')} />
            <TextField label="Society or building" {...text('society')} /><TextField label="Pin code" inputMode="numeric" maxLength={6} placeholder="411057" {...text('pincode')} error={f.pincode && !/^\d{6}$/.test(f.pincode.trim()) ? 'A pin code has six digits.' : undefined} />
            {me.map && <div class="full"><PinField key={listing?.id} value={f.pin} city={f.city} onValue={put('pin')} /></div>}
            <div class="full"><TextField label="Flat number" note="Private" placeholder="Only you and the reviewer see this" {...text('flatNumber')} /></div></div>)}
          {group('The home', '', <>
            <Choice label="Size" options={SIZES.includes(f.configuration) || !f.configuration ? SIZES : [...SIZES, f.configuration]} value={f.configuration} onValue={(v) => setF({ ...f, configuration: v, bedrooms: bedroomsOf(v) })} />
            <Choice label="Furnishing" options={FURNISHING} value={f.furnishing} onValue={put('furnishing')} />
            {bedroomsOf(f.configuration) === '' && <div class="eml-form pair"><NumberField label="Bedrooms" {...text('bedrooms')} /></div>}
            <div class="eml-form pair">{balconied
              ? <TextField label="Carpet with balconies" suffix="sq ft" disabled value={sqft(balconied)!.replace(' sq ft', '')} onValue={() => {}} />
              : <NumberField label="Carpet area" suffix="sq ft" {...text('carpet')} />}<NumberField label="Bathrooms" {...text('bathrooms')} /></div></>)}
          {group('The terms', '', <>
            <div class="eml-form pair"><MoneyField label="Monthly rent" {...text('rent')} /><MoneyField label="Deposit" {...text('deposit')} error={lowDeposit ? 'Lower than one month of rent. Check the zeros.' : undefined} /><TextField label="Ready from" type="date" {...text('availableFrom')} /></div>
            <Checkbox label="The rent can be discussed" checked={f.negotiable} onValue={put('negotiable')} /><div class="eml-phone-only">{fair}</div></>)}
          {group('In your words', '', <>
            <TextField label="Headline" note="Optional" placeholder={headline({ ...f, title: '' })} maxLength={120} {...text('title')} />
            <TextField label="One line about it" note={`${(f.summary ?? '').length} of 200`} maxLength={200} placeholder="Third floor, two balconies, a fitted kitchen" {...text('summary')} />
            <TextField label="Describe the home" multiline hint="Leave a blank line between paragraphs." {...text('description')} />
            <TextField label="YouTube video" note="Optional" type="url" placeholder="https://youtu.be/" {...text('video')} error={f.video && !youtubeId(f.video) ? 'This does not look like a YouTube link.' : undefined} /></>)}
          {group('How tenants reach you', 'Show your phone number, or link your listing on another site. At least one.', <>
            <div class="eml-form"><TextField label="Your name" note="Private" {...text('contactName')} /><TextField label="Phone number" note={f.publishPhone ? 'Shown' : 'Private'} type="tel" placeholder="+919800000000" hint="With the country code, no spaces" {...text('phone')} /></div>
            <Checkbox label="Show my phone number on the page" hint="Leave it off to be reached only through your listings elsewhere." checked={f.publishPhone} onValue={put('publishPhone')} />
            {f.portals.map((p: F, i: number) => <div class="eml-form" key={i}><SelectField label={i ? 'And on' : 'Also listed on'} options={PLATFORMS} value={p.platform} onValue={(platform) => setPortal(i, { platform })} /><TextField label="Link to that listing" type="url" placeholder="https://" value={p.url} onValue={(url) => setPortal(i, { url })} /></div>)}</>)}
        </div>
          <aside class="eml-stick eml-wide-only eml-preview" aria-label="Your home, counted"><section><div class="draw"><TileFloor sqft={area} /><CoinPile rupees={monthly ?? 0} stack={20} room={20} /></div>
            <p class="count"><span>{area ? sqft(area) : 'Size not set'}</span><span>{monthly ? `${inr(monthly)} a month` : 'Rent not set'}</span></p><p class="eml-soft">{rate ? `That is ${inr(rate)} a sq ft. ` : ''}{tileKey(area ?? 0)} {coinKey(monthly ?? 0)}</p></section>
            <section class="eml-stack tight"><h2 class="eml-subheading">A fair rent</h2>{fair}</section></aside></div>
      )}

      {step === 1 && (
        <div class="eml-stack">
          <label class={`eml-drop${over ? ' over' : ''}`} onDragEnter={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}><Figure svg={frames(Math.min(3, photos.length))} /><span class="words"><span class="eml-heading">{photos.length ? 'Add more photos' : 'Add photos'}</span><span class="eml-soft">Choose several at once, or drop them here. A listing needs at least 3.</span><span class="eml-btn" aria-hidden="true"><Icon name="photo" />Choose photos</span></span>
            <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { const el = e.currentTarget; addFiles(el.files).then(() => { el.value = ''; }); }} /></label>
          {(photos.length > 0 || uploads.length > 0) && <ul class="eml-shots">
            {photos.map((p, i) => (
              <li class="eml-shot" key={p.id}><div class="eml-photo"><img src={p.url} alt={p.alt ?? ''} /></div>{i === 0 && <span class="eml-tag">Cover</span>}<IconButton icon="trash" label={`Remove photo ${i + 1}`} onClick={() => removePhoto(p.id)} />
                <span class="eml-control"><select class="eml-input" aria-label={`Room in photo ${i + 1}`} value={p.room ?? 'other'} onChange={(e) => tagPhoto(p.id, e.currentTarget.value)}>{Object.entries(ROOMS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><span class="eml-suffix"><Icon name="down" size={18} /></span></span></li>
            ))}
            {uploads.map((u, i) => <li class="eml-shot waiting" key={u.src}><div class="eml-photo"><img src={u.src} alt="" /></div><span class="eml-hint">{u.done ? 'Added' : i === uploads.findIndex((x) => !x.done) ? 'Uploading' : 'Waiting'}</span></li>)}</ul>}
          {uploads.length > 0
            ? <Notice title={`Uploading ${plural(uploads.length, 'photo')}`}>{uploads.filter((u) => u.done).length} of {uploads.length} done. Keep this page open.</Notice>
            : <Notice tone={photos.length >= 3 ? 'good' : 'info'}>{photos.length >= 3 ? `${photos.length} photos. The first one is the cover, so lead with the brightest room.` : `Add ${plural(3 - photos.length, 'more photo')} to go on. A listing needs at least 3.`}</Notice>}
        </div>
      )}

      {step === 2 && listing && (
        <div class="eml-stack"><div dangerouslySetInnerHTML={{ __html: card(listing, live && !listing.edit ? `/l/${listing.slug}` : `/l/${listing.slug}/preview`) }} />
          <div class="eml-columns"><section><h2 class="eml-heading">What tenants will see</h2><Facts rows={[
            ['Where', [place(listing), listing.location?.pincode].filter(Boolean).join(', ')], ['On the map', !me.map ? null : !listing.location?.pin ? 'Not set, so only in the list' : listing.location.pin.about ? 'An area of about 300 m' : 'A pin at the gate'], ['Home', [listing.unit?.configuration, listing.unit?.furnishing].filter(Boolean).join(', ')],
            ['Rent', listing.rental?.expectedRent != null ? `${inr(listing.rental.expectedRent)} a month` : 'Not set'], ['Deposit', listing.rental?.securityDeposit != null ? inr(listing.rental.securityDeposit) : 'Not set'],
            ['Ready from', listing.rental?.availableFrom ? longDate(listing.rental.availableFrom) : 'Not set'], ['Photos', String(photos.length)], ['Your phone number', listing.contact?.publishPhone ? 'Shown, as you chose' : 'Not shown'],
          ]} /></section>
          <section><h2 class="eml-heading">What stays private</h2><Facts rows={[
            ['Flat number', listing.flatNumber ? 'Only the reviewer' : 'Not given'], ['Your phone number', listing.contact?.publishPhone ? null : 'Only the reviewer'], ['Your email', 'Only the reviewer'],
          ]} /></section>
          <section class="eml-stack tight">{listing.missing.length ? <Notice title="Not ready yet">It still needs {missingWords(listing.missing)}.</Notice>
              : canSubmit(listing) ? <Notice tone="good" title="Ready to send">We check it by hand. Nothing is posted elsewhere and nobody is contacted for you.</Notice>
              : <Notice title={listing.edit ? 'Your change is with the reviewer' : live ? 'This home is live' : listing.status === 'submitted' ? 'Already in review' : 'Saved'}>{listing.edit ? 'There is nothing to send. The earlier version stays until a person has read the change.' : listing.status === 'submitted' ? 'You will see it go live under My homes once it is approved.' : 'There is nothing to send.'}</Notice>}
            {listing.status === 'rented' && !listing.edit && canSubmit(listing) && <p class="eml-soft">This home is marked rented. Send it only when you want to rent it out again.</p>}</section></div></div>
      )}

      <div class="eml-dock"><div>{step > 0 && <Button size="lg" icon="left" disabled={busy} onClick={() => go(step - 1)}>Back</Button>}</div>
        <div class="eml-row">
          {step === 0 && <Button variant="plain" size="lg" disabled={busy} onClick={keep}>{!listing || listing.status === 'draft' ? 'Save draft' : 'Save'}</Button>}
          {step === 0 && <Button variant="primary" size="lg" busy={busy} onClick={next}>Continue</Button>}
          {step === 1 && <Button variant="primary" size="lg" busy={busy} onClick={next}>Continue</Button>}
          {step === 2 && (listing && canSubmit(listing) ? <Button variant="primary" size="lg" busy={busy} disabled={!ready} onClick={submit}>Send for review</Button> : <Button variant="primary" size="lg" href="#/">Go to my homes</Button>)}
        </div></div>
      {toast.said && <Toast said={toast.said} onDone={toast.clear} />}
    </div>
  );
}

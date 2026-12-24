import { useEffect, useState } from 'preact/hooks';
import { type Me, api, shrink, youtubeId } from './api';

const ROOMS = ['living', 'bedroom', 'kitchen', 'bathroom', 'balcony', 'view', 'entry', 'other'];
const PLATFORMS = ['99acres', 'magicbricks', 'nobroker', 'housing', 'facebook', 'other'];
const CONFIG = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', '5 BHK'];

type F = Record<string, any>;
const num = (v: string) => (v === '' ? undefined : Number(v));

/** Only the fields the API accepts (the listing may carry extra imported fields we must not send back). */
function toPayload(f: F) {
  const out: F = {
    title: f.title, summary: f.summary || null, description: f.description || null,
    location: { city: f.city, locality: f.locality, society: f.society || null },
    unit: { configuration: f.configuration, bedrooms: num(f.bedrooms), bathrooms: num(f.bathrooms), carpetAreaSqft: num(f.carpet), furnishing: f.furnishing },
    rental: { expectedRent: num(f.rent), securityDeposit: num(f.deposit), availableFrom: f.availableFrom || undefined, negotiable: !!f.negotiable },
    contact: { name: f.contactName, phone: f.phone, publishPhone: !!f.publishPhone },
    flatNumber: f.flatNumber || null,
    portalLinks: (f.portals ?? []).filter((p: F) => p.url?.trim()).map((p: F) => ({ platform: p.platform, url: p.url.trim() })),
  };
  const strip = (o: F): F => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(typeof v === 'number' && Number.isNaN(v))).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) ? strip(v) : v]));
  return strip(out);
}

/** Only what changed. A rent-only edit must not carry the title or phone, or a live listing would go back to review. */
function changedOnly(now: F, before: F): F {
  const out: F = {};
  for (const [k, v] of Object.entries(now)) {
    const b = before[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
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
    city: l.location?.city ?? '', locality: l.location?.locality ?? '', society: l.location?.society ?? '',
    configuration: l.unit?.configuration ?? (saved ? '' : '2 BHK'), bedrooms: l.unit?.bedrooms ?? '', bathrooms: l.unit?.bathrooms ?? '', carpet: l.unit?.carpetAreaSqft ?? '',
    furnishing: l.unit?.furnishing ?? (saved ? '' : 'semi-furnished'),
    rent: l.rental?.expectedRent ?? '', deposit: l.rental?.securityDeposit ?? '', availableFrom: l.rental?.availableFrom ?? '', negotiable: !!l.rental?.negotiable,
    contactName: l.contact?.name ?? '', phone: l.contact?.phone ?? '', publishPhone: !!l.contact?.publishPhone,
    portals: [...(l.portalLinks ?? []), ...Array(Math.max(0, 2 - (l.portalLinks ?? []).length)).fill({ platform: 'nobroker', url: '' })].map((p: F) => ({ ...p })),
    flatNumber: l.flatNumber ?? '', video: l.videos?.[0]?.youtubeId ? `https://youtu.be/${l.videos[0].youtubeId}` : '',
  };
}

/** Same rule as submitListing: drafts, rejected ones, and paused or rented imports that were never approved. */
const canSubmit = (l: F) => ['draft', 'rejected'].includes(l.status) || (['paused', 'rented'].includes(l.status) && !l.publishedAt);

export function Editor({ id: initialId, me }: { id?: string; me: Me }) {
  const [id, setId] = useState(initialId);
  const [step, setStep] = useState(0);
  const [f, setF] = useState<F>(fromListing({ title: '', unit: {}, location: { city: 'Pune' }, contact: { name: me.name ?? '' } }));
  const [listing, setListing] = useState<F | null>(null);
  const [base, setBase] = useState<F | null>(null); // the saved form values, to send only what changed
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const note = (kind: string, text: string) => setMsg({ kind, text });
  const setPortal = (i: number, patch: F) => setF({ ...f, portals: f.portals.map((p: F, j: number) => (j === i ? { ...p, ...patch } : p)) });

  useEffect(() => {
    if (!initialId) return;
    api('GET', `/api/listings/${initialId}`).then((l) => (setListing(l), setF(fromListing(l)), setBase(fromListing(l, true)))).catch((e) => note('bad', e.message));
  }, [initialId]);

  async function save(): Promise<string | undefined> {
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
      return l.id;
    } catch (e: any) {
      note('bad', e.detail?.[0] ? `${e.detail[0].path?.join('.')}: ${e.detail[0].message}` : e.message);
    } finally { setBusy(false); }
  }
  const next = async () => { if (await save()) setStep(step + 1); };

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const lid = id ?? (await save());
    if (!lid) return;
    setBusy(true); setMsg(null);
    let failure = '';
    try {
      for (const file of Array.from(files)) {
        const blob = await shrink(file);
        await api('POST', `/api/listings/${lid}/photos?room=${ROOMS[ROOMS.length - 1]}`, undefined, blob);
      }
    } catch (e: any) { failure = e.message; }
    // Photos accepted before a failure are on the server: always show them, and keep the original error.
    const reloadError = await reload(lid);
    if (failure) note('bad', failure);
    else if (reloadError) note('bad', reloadError);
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
    if (failure) note('bad', failure);
    else if (reloadError) note('bad', reloadError);
  }
  const removePhoto = (pid: string) => photoAction(() => api('DELETE', `/api/listings/${id}/photos/${pid}`));
  const tagPhoto = (pid: string, room: string) => photoAction(() => api('PATCH', `/api/listings/${id}/photos/${pid}`, { room }));
  async function suggest() {
    try {
      const q = new URLSearchParams({ city: f.city, bedrooms: String(f.bedrooms || f.configuration?.[0] || 2), locality: f.locality, furnishing: f.furnishing });
      setHint(await api('GET', `/api/suggest-rent?${q}`));
    } catch (e: any) { note('bad', e.message); }
  }
  async function submit() {
    setBusy(true);
    try {
      const l = await api('POST', `/api/listings/${id}/submit`);
      setListing(l); note('ok', 'Sent for review. You will see it go live here once it is approved.');
    } catch (e: any) { note('bad', e.detail?.missing ? `Still missing: ${e.detail.missing.join(', ')}` : e.message); } finally { setBusy(false); }
  }

  return (
    <div class="stack">
      <h1>{initialId ? 'Edit property' : 'Add a property'}</h1>
      <ol class="steps">{['Details', 'Photos', 'Review'].map((s, i) => <li class={i === step ? 'on' : ''} key={s}>{i + 1}. {s}</li>)}</ol>
      {listing?.status === 'rejected' && <div class="notice bad">Reviewer note: {listing.reviewNote}</div>}
      {listing?.status === 'published' && <div class="notice">This listing is live. Rent, deposit and availability change at once; other edits send it back to review.</div>}
      {msg && <div class={`notice ${msg.kind}`}>{msg.text}</div>}

      {step === 0 && (
        <div class="card"><div class="form">
          <label class="full">Headline<input value={f.title} onInput={set('title')} placeholder="2 BHK semi-furnished in Baner" /></label>
          <label>City<input value={f.city} onInput={set('city')} /></label>
          <label>Area / locality<input value={f.locality} onInput={set('locality')} /></label>
          <label class="full">Society or building<input value={f.society} onInput={set('society')} /></label>
          <label>Type<select value={f.configuration} onChange={set('configuration')}>{CONFIG.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Furnishing<select value={f.furnishing} onChange={set('furnishing')}><option>unfurnished</option><option>semi-furnished</option><option>fully-furnished</option></select></label>
          <label>Bedrooms<input type="number" min="0" value={f.bedrooms} onInput={set('bedrooms')} /></label>
          <label>Bathrooms<input type="number" min="0" value={f.bathrooms} onInput={set('bathrooms')} /></label>
          <label>Carpet area (sq ft)<input type="number" min="0" value={f.carpet} onInput={set('carpet')} /></label>
          <label>Available from<input type="date" value={f.availableFrom} onInput={set('availableFrom')} /></label>
          <label>Monthly rent (₹)<input type="number" min="0" value={f.rent} onInput={set('rent')} /></label>
          <label>Security deposit (₹)<input type="number" min="0" value={f.deposit} onInput={set('deposit')} /></label>
          <div class="full row"><button class="btn small" type="button" onClick={suggest}>Suggest a rent range</button>
            {hint && <span class="hint">{hint.count ? `₹${hint.low.toLocaleString('en-IN')} to ₹${hint.high.toLocaleString('en-IN')} (median ₹${hint.median.toLocaleString('en-IN')}), from ${hint.count} EML listing${hint.count > 1 ? 's' : ''}, ${hint.confidence} confidence. ${hint.basis}` : hint.note}</span>}</div>
          <label class="check"><input type="checkbox" checked={f.negotiable} onChange={set('negotiable')} /> Rent is negotiable</label><span />
          <label class="full">One-line summary<small>{(f.summary ?? '').length}/200</small><input maxLength={200} value={f.summary} onInput={set('summary')} /></label>
          <label class="full">Description<small>Plain text. Leave a blank line between paragraphs.</small><textarea value={f.description} onInput={set('description')} /></label>
          <label class="full">YouTube walkthrough link (optional)<input value={f.video} onInput={set('video')} placeholder="https://youtu.be/..." /></label>
          <h3 class="full">Contact (private)</h3>
          <label>Your name<input value={f.contactName} onInput={set('contactName')} /></label>
          <label>Phone<small>Digits, with country code, e.g. +919800000000</small><input value={f.phone} onInput={set('phone')} /></label>
          <h3 class="full">Where tenants can reach you</h3>
          <p class="hint full">Show your phone number, or link your listing on a portal (99acres, NoBroker, MagicBricks, Housing, Facebook). At least one is needed to submit.</p>
          {f.portals.map((p: F, i: number) => (
            <div class="full row" key={i}>
              <select aria-label="Portal" value={p.platform} onChange={(e: any) => setPortal(i, { platform: e.target.value })}>{PLATFORMS.map((x) => <option key={x}>{x}</option>)}</select>
              <input style="flex:1;min-width:200px" aria-label="Listing link" placeholder="https://…" value={p.url} onInput={(e: any) => setPortal(i, { url: e.target.value })} />
            </div>
          ))}
          <label class="check full"><input type="checkbox" checked={f.publishPhone} onChange={set('publishPhone')} /> Show my phone number on the public page (otherwise tenants reach you through the portals you choose)</label>
          <label class="full">Flat number<small>Never shown publicly.</small><input value={f.flatNumber} onInput={set('flatNumber')} /></label>
        </div></div>
      )}

      {step === 1 && (
        <div class="card stack">
          <label class="drop">Choose photos (you can select many at once). They are shrunk on your device before upload.
            <input type="file" accept="image/*" multiple disabled={busy} onChange={(e: any) => addFiles(e.target.files)} /></label>
          <div class="photos">{listing?.photos?.map((p: any) => <div class="photo" key={p.id}><img src={p.url} alt={p.alt ?? ''} /><button class="btn small danger" onClick={() => removePhoto(p.id)}>✕</button><select aria-label="Room" value={p.room ?? 'other'} onChange={(ev: any) => tagPhoto(p.id, ev.target.value)}>{ROOMS.map((r) => <option key={r}>{r}</option>)}</select></div>)}</div>
          <p class="hint">At least 3 photos. Living room, bedroom, kitchen and bathroom sell a home fastest.</p>
        </div>
      )}

      {step === 2 && listing && (
        <div class="card stack">
          <h3>{listing.title}</h3>
          <p class="muted">{[listing.location?.society, listing.location?.locality, listing.location?.city].filter(Boolean).join(', ')} · ₹{listing.rental?.expectedRent?.toLocaleString('en-IN')}/month · {listing.photos.length} photos</p>
          {listing.missing.length ? <div class="notice bad">Still missing: {listing.missing.join(', ')}</div> : <div class="notice ok">Everything needed is filled in.</div>}
          {listing.status === 'rented' && canSubmit(listing) && <p class="muted">This home is marked rented. Submit it only when you want to rent it out again.</p>}
          <p>After you submit, it is checked by hand. Nothing is posted to portals and nobody is contacted for you.</p>
          <div class="row"><button class="btn primary" disabled={busy || listing.missing.length > 0 || !canSubmit(listing)} onClick={submit}>Submit for review</button>
            <a class="btn" href="#/">Back to my listings</a></div>
        </div>
      )}

      <div class="spread">
        <button class="btn" disabled={step === 0 || busy} onClick={() => setStep(step - 1)}>Back</button>
        <div class="row">
          {step < 2 && <button class="btn" disabled={busy} onClick={save}>Save draft</button>}
          {step < 2 && <button class="btn primary" disabled={busy || f.title.length < 5} onClick={next}>Save and continue</button>}
        </div>
      </div>
    </div>
  );
}

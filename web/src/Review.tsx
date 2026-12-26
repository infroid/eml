import { useState } from 'preact/hooks';
import { PORTALS, inr, longDate, measures, plural, roomName, sqft } from '../../design/html';
import { missingWords } from './Dashboard';
import { changesOf } from './changes';
import { Button, Dialog, Facts, Gallery, Icon, More, Notice, Table, TextField } from './ui';

const list = (a?: unknown[]) => a?.filter(Boolean).join(', ');

/** What was looked for before the admin opened the home. */
export const Checks = ({ checks, missing }: { checks: { ok: boolean; text: string }[]; missing: string[] }) => (
  <ul class="eml-checks">{[...checks, ...(missing.length ? [{ ok: false, text: `Not complete: it needs ${missingWords(missing)}` }] : [])].map((c) => <li key={c.text} class={c.ok ? undefined : 'wrong'}><Icon name={c.ok ? 'check' : 'alert'} size={18} />{c.text}</li>)}</ul>
);

/** Asks for the words the owner will read. Used to send a home back and to take one down. */
export function NoteDialog({ title, text, label, empty, optional, action, onClose, onSend }: { title: string; text: string; label: string; empty: string; optional?: boolean; action: string; onClose: () => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  return (
    <Dialog title={title} onClose={onClose} actions={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => (note.trim() || optional ? onSend(note.trim()) : setTried(true))}>{action}</Button></>}>
      <p class="eml-soft">{text}</p>
      <TextField label={label} note={optional ? 'Optional' : undefined} multiline maxLength={optional === undefined ? 1000 : 600} value={note} onValue={setNote} error={tried && !optional && !note.trim() ? empty : undefined} />
    </Dialog>
  );
}

const Links = ({ items }: { items: [string, string][] }) => <>{items.map(([label, href], i) => <span key={href}>{i > 0 && ', '}<a class="eml-link" href={href} target="_blank" rel="noopener">{label}</a></span>)}</>;

function PublicPart({ l }: { l: any }) {
  const u = l.unit ?? {}, r = l.rental ?? {};
  return (
    <section class="eml-stack tight"><h2 class="eml-heading">What becomes public</h2>
      {l.summary && <p class="eml-copy">{l.summary}</p>}
      <Facts rows={[
        ['Where', list([l.location?.society, l.location?.locality, l.location?.city, l.location?.pincode])],
        ['On the map', l.location?.pin ? <><Links items={[[l.location.pin.about ? 'The house' : 'The gate', `https://www.google.com/maps/search/?api=1&query=${l.location.pin.lat},${l.location.pin.lng}`]]} />{l.location.pin.about && ', shown only as an area of about 300 m'}</> : null],
        ['Home', list([u.configuration, u.furnishing, u.bathrooms != null && plural(u.bathrooms, 'bathroom')])],
        u.carpetWithBalconiesSqft ? ['Carpet with balconies', sqft(u.carpetWithBalconiesSqft)] : ['Carpet area', sqft(u.carpetAreaSqft)],
        ['Rent', r.expectedRent != null && `${inr(r.expectedRent)} a month`], ['Deposit', r.securityDeposit != null && inr(r.securityDeposit)], ['Ready from', r.availableFrom && longDate(r.availableFrom)],
        ['Phone number', l.contact?.publishPhone ? `${l.contact.phone}, the owner chose to show it` : 'Not shown'],
        ['Also listed on', l.portalLinks?.length ? <Links items={l.portalLinks.map((p: any) => [PORTALS[p.platform] ?? 'Another site', p.url])} /> : null],
        ['Videos', l.videos?.length ? <Links items={l.videos.map((v: any, i: number) => [`Video ${i + 1}`, `https://youtu.be/${v.youtubeId}`])} /> : null],
      ]} />
      {l.description && <p class="eml-copy eml-words">{l.description}</p>}
      {(l.highlights?.length > 0 || l.amenities?.unit?.length > 0 || l.amenities?.society?.length > 0) && <More title="Highlights and amenities"><Facts rows={[['Highlights', list(l.highlights)], ['In the home', list(l.amenities?.unit)], ['In the society', list(l.amenities?.society)]]} /></More>}</section>
  );
}

/** One home that waits: a new one, or a change to an approved one. */
export function Review({ l, busy, onApprove, onSendBack }: { l: any; busy: boolean; onApprove: () => void; onSendBack: (note: string) => void }) {
  const [asking, setAsking] = useState(false);
  const changes = changesOf(l);
  const old = new Set(l.live?.photos.map((p: any) => p.id));
  const open = l.status === 'published';
  const phone = l.contact?.publishPhone && !l.live?.contact?.publishPhone;
  return (
    <>
      <div class="eml-stack tight eml-intro"><a class="eml-link eml-back" href="#/admin">Everything that waits</a><h1 class="eml-title">{l.title}</h1>
        <p class="eml-lead">{l.edit ? `A change to ${open ? 'a live home' : 'an approved home that is off the site'}.` : 'A new home from its owner.'} Sent by {l.ownerEmail}.</p><Checks checks={l.checks} missing={l.missing} /></div>
      {l.edit && <section class="eml-changes"><h2 class="eml-heading eml-gap">What changes</h2>
        <Table caption="What changes" columns={['What', open ? 'Tenants see now' : 'Now', 'If you approve']} rows={changes.map((c) => ({ key: c.key, cells: [<b>{c.label}</b>, <span class="eml-words eml-soft">{c.was}</span>, <span class="eml-words">{c.now}</span>] }))} /></section>}
      <Gallery photos={l.photos.map((p: any, i: number) => ({ src: p.url, alt: `${l.live && !old.has(p.id) ? 'New: ' : ''}${p.alt || roomName(p.room) || `Photo ${i + 1}`}` }))} />
      <div class="eml-under" dangerouslySetInnerHTML={{ __html: measures(l.unit ?? {}, l.rental ?? {}) }} />
      <div class="eml-split form eml-section"><div class="eml-stack wide">
        <PublicPart l={l} />
        <section class="eml-stack tight"><h2 class="eml-heading">What stays private</h2><Facts rows={[['Flat number', l.flatNumber ?? 'Not given'], ['Phone number', l.contact?.publishPhone ? null : (l.contact?.phone ?? 'Not given')], ['Owner’s email', l.ownerEmail], ['Notes', l.notes ?? 'None']]} /></section></div>
        <aside class="eml-stick eml-box eml-stack"><h2 class="eml-heading">{l.edit ? 'Approve this change?' : 'Ready to go live?'}</h2>
          <p>{phone ? `The owner chose to show the phone number ${l.contact.phone}. Approving agrees to that.` : l.edit ? (open ? 'Until you decide, tenants see the earlier version.' : 'The home stays off the site until its owner opens it.') : 'The phone number stays private.'}</p>
          {l.missing.length > 0 && <Notice title="Not complete">Send it back. It still needs {missingWords(l.missing)}.</Notice>}
          <div class="eml-stack tight"><Button variant="primary" size="lg" wide icon="check" busy={busy} disabled={l.missing.length > 0} onClick={onApprove}>{l.edit ? 'Approve the change' : 'Approve and publish'}</Button><Button size="lg" wide disabled={busy} onClick={() => setAsking(true)}>Send back with a note</Button><Button size="lg" wide href={`/l/${l.slug}/preview`} target="_blank">See the full page</Button></div></aside></div>
      {asking && <NoteDialog title="Send it back?" label="What should they fix?" empty="Write a line first. The owner needs to know what to change." action="Send back" onClose={() => setAsking(false)}
        text={l.edit && open ? `The live version of ${l.live.title} stays as it is. The owner sees your note and can send the change again.` : `${l.title} stays off the site. The owner sees your note and can send it again.`}
        onSend={(note) => (setAsking(false), onSendBack(note))} />}
    </>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { type Me, api } from './api';

const LABEL: Record<string, string> = { draft: 'Draft', submitted: 'In review', published: 'Live', rejected: 'Needs changes', paused: 'Paused', rented: 'Rented' };

export function Dashboard({ me }: { me: Me }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => api<any[]>('GET', '/api/listings').then(setItems).catch((e) => setErr(e.message));
  useEffect(() => void load(), []);
  const act = async (id: string, path: string, body?: unknown) => {
    try { await api('POST', `/api/listings/${id}/${path}`, body ?? {}); await load(); } catch (e: any) { setErr(e.message); }
  };
  const canList = me.canList || me.role === 'admin';
  return (
    <div class="stack">
      <div class="spread"><h1>My listings</h1>{canList && <a class="btn primary" href="#/new">Add a property</a>}</div>
      {!canList && <div class="notice">Listing is invite-only for now. You are signed in as {me.email}; ask Aman to enable your account.</div>}
      {err && <div class="notice bad">{err}</div>}
      {items?.length === 0 && canList && <div class="card empty muted">Nothing yet. Add your first property: it takes about five minutes.</div>}
      {items?.map((l) => (
        <div class="card stack" key={l.id}>
          <div class="spread">
            <div><span class={`pill ${l.status}`}>{LABEL[l.status] ?? l.status}</span>
              <h3 style="margin-top:8px">{l.title}</h3>
              <span class="muted">{[l.location?.society, l.location?.locality, l.location?.city].filter(Boolean).join(', ')} · {l.rental?.expectedRent ? `₹${l.rental.expectedRent.toLocaleString('en-IN')}/month` : 'rent not set'} · {l.photos.length} photos</span></div>
            <div class="row">
              <a class="btn small" href={`#/edit/${l.id}`}>Edit</a>
              <a class="btn small" href={l.status === 'published' ? `/l/${l.slug}` : `/l/${l.slug}/preview`}>{l.status === 'published' ? 'View' : 'Preview'}</a>
              {l.status === 'published' && <button class="btn small" onClick={() => act(l.id, 'availability', { to: 'paused' })}>Pause</button>}
              {l.status === 'published' && <button class="btn small" onClick={() => act(l.id, 'availability', { to: 'rented' })}>Mark rented</button>}
              {(l.status === 'paused' || l.status === 'rented') && l.publishedAt && <button class="btn small" onClick={() => act(l.id, 'availability', { to: 'available' })}>Re-open</button>}
            </div>
          </div>
          {l.status === 'rejected' && <div class="notice bad">Reviewer note: {l.reviewNote}</div>}
          {l.status === 'submitted' && <div class="notice ok">Sent for review. It goes live once it is approved.</div>}
          {l.confirmDue && (
            <div class="notice spread">Is this still available? Listings are checked every 30 days.
              <button class="btn small primary" onClick={() => act(l.id, 'confirm')}>Yes, still available</button></div>
          )}
        </div>
      ))}
    </div>
  );
}

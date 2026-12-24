import { useEffect, useState } from 'preact/hooks';
import { api } from './api';

const NAMES: Record<string, string> = { workerRequests: 'Worker requests', d1RowsRead: 'D1 rows read', d1RowsWritten: 'D1 rows written', kvReads: 'KV reads', kvWrites: 'KV writes' };

export function Admin() {
  const [queue, setQueue] = useState<any[] | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [usage, setUsage] = useState<any>(null);
  const [err, setErr] = useState('');
  const load = async () => {
    try {
      setQueue(await api('GET', '/api/admin/queue'));
      setUsers(await api('GET', '/api/admin/users'));
      setUsage(await api('GET', '/api/admin/usage'));
    } catch (e: any) { setErr(e.message); }
  };
  useEffect(() => void load(), []);
  // Show the error, and reload so a stale queue (another admin acted, or the owner edited) is replaced by the current one.
  const act = async (fn: () => Promise<unknown>) => {
    setErr('');
    try { await fn(); } catch (e: any) { setErr(e.message); }
    load();
  };
  // Approval names the exact version on screen; if the owner changed it since, the server refuses.
  const approve = (l: any) => act(() => api('POST', `/api/admin/listings/${l.id}/approve`, { revision: l.updatedAt }));
  const reject = async (id: string) => {
    const note = prompt('What should the owner fix?');
    if (note) await act(() => api('POST', `/api/admin/listings/${id}/reject`, { note }));
  };
  const toggle = (u: any) => act(() => api('POST', `/api/admin/users/${u.id}/can-list`, { value: !u.can_list }));
  return (
    <div class="stack">
      <h1>Review</h1>
      {err && <div class="notice bad">{err}</div>}
      <h2>Waiting for approval</h2>
      {queue?.length === 0 && <div class="card muted">Queue is empty.</div>}
      {queue?.map((l) => (
        <div class="card stack" key={l.id}>
          <div class="spread"><div><h3>{l.title}</h3><span class="muted">{l.ownerEmail} · ₹{l.rental?.expectedRent?.toLocaleString('en-IN')} · {l.photos.length} photos</span></div>
            <div class="row"><a class="btn small" href={`/l/${l.slug}/preview`} target="_blank" rel="noopener">See the full page</a><button class="btn primary small" onClick={() => approve(l)}>Approve and publish</button><button class="btn danger small" onClick={() => reject(l.id)}>Send back</button></div></div>
          <p>{l.summary}</p>
          <div class="photos">{l.photos.map((p: any) => <div class="photo" key={p.id}><img src={p.url} alt={p.alt ?? ''} loading="lazy" /><span>{p.room}</span></div>)}</div>
          <div class={l.contact?.publishPhone ? 'notice' : 'muted'}>{l.contact?.publishPhone ? `Owner chose to publish the phone number ${l.contact.phone} on the public page. Approving agrees to that.` : 'Phone number stays private.'}</div>
          <details open><summary>What becomes public (the full page shows everything)</summary>
            <dl>
              <dt>Where</dt><dd>{[l.location?.society, l.location?.locality, l.location?.city, l.location?.pincode].filter(Boolean).join(', ') || '—'}</dd>
              <dt>Home</dt><dd>{[l.unit?.configuration, l.unit?.bedrooms != null && `${l.unit.bedrooms} bed`, l.unit?.bathrooms != null && `${l.unit.bathrooms} bath`, l.unit?.carpetAreaSqft && `${l.unit.carpetAreaSqft} sq ft`, l.unit?.furnishing].filter(Boolean).join(' · ') || '—'}</dd>
              <dt>Rent</dt><dd>₹{l.rental?.expectedRent?.toLocaleString('en-IN')} · deposit ₹{l.rental?.securityDeposit?.toLocaleString('en-IN')} · from {l.rental?.availableFrom ?? '—'}</dd>
              <dt>Highlights</dt><dd>{l.highlights?.join(', ') || '—'}</dd>
              <dt>Amenities</dt><dd>{[...(l.amenities?.unit ?? []), ...(l.amenities?.society ?? [])].join(', ') || '—'}</dd>
              <dt>Videos</dt><dd>{l.videos?.map((v: any) => v.youtubeId).join(', ') || '—'}</dd>
              <dt>Portal links</dt><dd>{l.portalLinks?.map((p: any) => `${p.platform}: ${p.url}`).join(' · ') || '—'}</dd>
            </dl>
            <p style="white-space:pre-wrap">{l.description}</p>
          </details>
          <details><summary>Private fields (not shown publicly)</summary><p>Flat number: {l.flatNumber ?? '—'}<br />Notes: {l.notes ?? '—'}<br />Phone: {l.contact?.phone ?? '—'}</p></details>
        </div>
      ))}
      <h2>Free-tier use today</h2>
      <div class="card stack">
        {!usage?.configured && <p class="muted">{usage?.note ?? 'Loading…'}</p>}
        {usage?.lines?.map((l: any) => (
          <div key={l.metric}><div class="spread"><span>{NAMES[l.metric]}</span><span class="muted">{l.used === null ? 'unavailable' : `${l.used.toLocaleString('en-IN')} of ${l.limit.toLocaleString('en-IN')} (${l.pct}%)`}</span></div>
            <div class="meter"><i class={l.status === 'warn' ? 'warn' : l.status === 'over' ? 'over' : ''} style={`width:${Math.min(100, l.pct ?? 0)}%`} /></div></div>
        ))}
        {usage?.errors?.length > 0 && <p class="muted">Could not read: {usage.errors.join('; ')}</p>}
        {usage?.configured && <p class="hint">{usage.note}</p>}
      </div>
      <h2>People</h2>
      <div class="card"><table><thead><tr><th>Email</th><th>Role</th><th>May list</th></tr></thead><tbody>
        {users.map((u) => <tr key={u.id}><td>{u.email}</td><td>{u.role}</td><td><label class="check"><input type="checkbox" checked={!!u.can_list} onChange={() => toggle(u)} /> {u.can_list ? 'Yes' : 'No'}</label></td></tr>)}
      </tbody></table></div>
    </div>
  );
}

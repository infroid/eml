// What a signed-in admin sees and does on the web, beside the review queue (listings.ts) and people (users.ts).
import { type Actor, type Env, HttpError } from '../env';
import { assertHumanAdmin } from '../permissions';
import { likeAny, now } from '../util';
import { APPROVED, LAY_OVER, deleteBytes, settlePhotos } from './edits';
import { CONFIRM_EVERY_DAYS, type ListingRow } from './listings';
import { PAGE } from './users';

/** Every home, removed ones last. The words are the approved ones where there are any. */
export async function allHomes(env: Env, actor: Actor, f: { q?: string; page?: number }) {
  assertHumanAdmin(actor);
  const find = likeAny(['l.title', 'l.society', 'l.locality', 'l.city', 'l.slug', 'u.email', 'u.name'], f.q);
  const { results } = await env.DB.prepare(
    `SELECT l.id, l.slug, l.title, l.society, l.locality, l.city, l.status, l.edit_state, l.published_at, u.email, u.name, u.disabled
     FROM listings l JOIN users u ON u.id = l.owner_id WHERE ${find.sql} ORDER BY l.status = 'archived', l.updated_at DESC, l.id LIMIT ? OFFSET ?`,
  )
    .bind(...find.args, PAGE + 1, ((f.page ?? 1) - 1) * PAGE)
    .all<ListingRow & { email: string; name: string | null; disabled: number }>();
  return {
    hasMore: results.length > PAGE,
    results: results.slice(0, PAGE).map((r) => ({
      id: r.id, slug: r.slug, title: r.title, place: [r.society, r.locality, r.city].filter(Boolean).join(', '),
      status: r.status, edit: r.edit_state, publishedAt: r.published_at, ownerEmail: r.email, ownerName: r.name, ownerBlocked: !!r.disabled,
    })),
  };
}

/** Off the site at once, photos included. Like a send-back: the owner reads the reason, fixes it and sends it again. */
export async function takeDown(env: Env, actor: Actor, id: string, reason: string) {
  assertHumanAdmin(actor);
  const note = reason.trim().slice(0, 1000);
  if (!note) throw new HttpError(400, 'invalid_input', 'Say why, so the owner knows what to fix');
  const t = now();
  // With nothing live any more there is one version again: the owner's latest, a waiting edit included.
  const [res, , gone] = await env.DB.batch([
    env.DB.prepare(`UPDATE listings SET ${LAY_OVER}, status = 'rejected', review_note = ?1, updated_at = ?2 WHERE id = ?3 AND ${APPROVED}`).bind(note, t, id),
    env.DB.prepare("INSERT INTO audit (at, actor_id, via, action, listing_id, detail) SELECT ?, ?, ?, 'take_down', ?, ? WHERE changes() > 0").bind(t, actor.id, actor.via, id, JSON.stringify({ note })),
    ...settlePhotos(env, id, true),
  ]);
  if (!res.meta.changes) {
    const there = await env.DB.prepare('SELECT status FROM listings WHERE id = ?').bind(id).first<{ status: string }>();
    if (!there) throw new HttpError(404, 'not_found', 'Listing not found');
    throw new HttpError(409, 'bad_state', 'This home is not on the site, so there is nothing to take down');
  }
  await deleteBytes(env, id, gone);
  return { ok: true };
}

/** Live homes whose owner last said "still free" 30 days ago or more, the longest silent first. */
export async function overdueHomes(env: Env) {
  const cutoff = new Date(Date.now() - CONFIRM_EVERY_DAYS * 86_400_000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT l.id, l.slug, l.title, u.email, COALESCE(l.last_confirmed_at, l.published_at) AS since FROM listings l JOIN users u ON u.id = l.owner_id
     WHERE l.status = 'published' AND COALESCE(l.last_confirmed_at, l.published_at) < ? ORDER BY since LIMIT 100`,
  )
    .bind(cutoff)
    .all<{ id: string; slug: string; title: string; email: string; since: string }>();
  return results;
}

export async function dailyCheck(env: Env, actor: Actor) {
  assertHumanAdmin(actor);
  const last = await env.DB.prepare("SELECT at FROM audit WHERE action = 'tick' ORDER BY id DESC LIMIT 1").first<{ at: string }>();
  return { lastRun: last?.at ?? null, overdue: await overdueHomes(env) };
}

interface HistoryRow { id: number; at: string; via: string; action: string; note: string | null; who: string | null; person: string | null; listing_id: string | null; title: string | null; slug: string | null }

/** Who did what, newest first. Agreements are between an owner and their tenants, so they are left out. The same thing done to the same home several times in a row (ten photos) is one line. */
export async function history(env: Env, actor: Actor, before?: number) {
  assertHumanAdmin(actor);
  const detail = (key: string) => `CASE WHEN json_valid(a.detail) THEN json_extract(a.detail, '$.${key}') END`;
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.at, a.via, a.action, ${detail('note')} AS note, me.email AS who, them.email AS person, a.listing_id, l.title, l.slug
     FROM audit a LEFT JOIN users me ON me.id = a.actor_id LEFT JOIN users them ON them.id = ${detail('user')} LEFT JOIN listings l ON l.id = a.listing_id
     WHERE a.id < ? AND a.action NOT LIKE 'rental:%' AND ${detail('failed')} IS NULL ORDER BY a.id DESC LIMIT ?`,
  )
    .bind(before ?? Number.MAX_SAFE_INTEGER, PAGE + 1)
    .all<HistoryRow>();
  const page = results.slice(0, PAGE);
  const lines: { id: number; at: string; who: string | null; via: string; action: string; times: number; note: string | null; person: string | null; home: { title: string; slug: string } | null }[] = [];
  let last: HistoryRow | undefined;
  for (const r of page) {
    const same = last && r.listing_id && last.action === r.action && last.listing_id === r.listing_id && last.who === r.who && last.via === r.via && !r.note;
    if (same) lines[lines.length - 1].times++;
    else lines.push({ id: r.id, at: r.at, who: r.who, via: r.via, action: r.action, times: 1, note: r.note, person: r.person, home: r.title != null ? { title: r.title, slug: r.slug! } : null });
    last = r;
  }
  return { results: lines, next: results.length > PAGE ? page[page.length - 1].id : null };
}

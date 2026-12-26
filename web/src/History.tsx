import { useEffect, useState } from 'preact/hooks';
import { plural } from '../../design/html';
import { api } from './api';
import { when } from './changes';
import { Button } from './ui';

interface Line { id: number; at: string; who: string | null; via: string; action: string; times: number; note: string | null; person: string | null; home: { title: string; slug: string } | null }

const photos = (n: number) => (n === 1 ? 'a photo' : plural(n, 'photo'));
/** What happened, with {home} and {person} where the names go. */
const SAY: Record<string, (l: Line) => string> = {
  create: () => 'added {home}', edit: () => 'changed {home}', edit_waits: () => 'changed {home}, which waits for approval', edit_back_to_review: () => 'changed {home}, which went back to review', discard_edit: () => 'dropped the change to {home}',
  add_photo: (l) => `added ${photos(l.times)} to {home}`, delete_photo: (l) => `removed ${photos(l.times)} from {home}`, edit_photo: (l) => `changed the words on ${photos(l.times)} of {home}`,
  submit: () => 'sent {home} for review', approve: () => 'approved {home}', approve_edit: () => 'approved the change to {home}', reject: () => 'sent {home} back', send_back_edit: () => 'sent the change to {home} back',
  'availability:available': () => 'opened {home} again', 'availability:paused': () => 'paused {home}', 'availability:rented': () => 'marked {home} rented', confirm: () => 'said that {home} is still free', archive: () => 'removed {home}', move_in_steps: () => 'changed the steps for moving in and out of {home}',
  take_down: () => 'took {home} down', offline_blocked: () => 'took {home} offline by blocking its owner', block: () => 'blocked {person}', unblock: () => 'unblocked {person}',
  make_admin: () => 'made {person} an admin', remove_admin: () => 'removed {person} as an admin', make_partner: () => 'made {person} a partner broker', remove_partner: () => 'removed {person} as a partner broker', partner_services: () => 'changed the services and fees of {person}', admin_restored: () => 'became an admin again, from the site’s settings', auto_pause: () => 'paused {home}, nobody had confirmed it', tick: () => 'ran the daily check',
};

function Sentence({ l }: { l: Line }) {
  const said = SAY[l.action]?.(l) ?? `${l.action.replace(/[_:]/g, ' ')} {home}`;
  const [before, after = ''] = said.split(/\{home\}|\{person\}/);
  const name = said.includes('{person}') ? <b>{l.person ?? 'a removed account'}</b> : said.includes('{home}') ? (l.home ? <a class="eml-link" href={`/l/${l.home.slug}/preview`} target="_blank" rel="noopener">{l.home.title}</a> : 'a home') : null;
  return <span><b>{l.who ?? (l.via === 'system' ? 'EaseMyLease' : 'A removed account')}</b>{l.via === 'mcp' ? ', through their AI, ' : ' '}{before}{name}{after}.{l.note && <span class="eml-hint">“{l.note}”</span>}</span>;
}

const FIRST = 10;
/** Who did what, newest first. `version` changes when something was done on this page. */
export function History({ version }: { version: number }) {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState('');
  const load = (before?: number) => api<{ results: Line[]; next: number | null }>('GET', `/api/admin/history${before ? `?before=${before}` : ''}`)
    .then((r) => (setLines((was) => (before && was ? [...was, ...r.results] : r.results)), setNext(r.next), setErr(''))).catch((e) => setErr(e.message));
  useEffect(() => void load(), [version]);
  const shown = all ? lines : lines?.slice(0, FIRST);
  const more = all ? next : lines && (lines.length > FIRST || next);
  return (
    <section class="eml-section"><h2 class="eml-heading eml-gap">Who did what</h2>
      {err && <p class="eml-error" role="alert">The history did not load. {err}</p>}
      {shown?.length ? <ol class="eml-log">{shown.map((l) => <li key={l.id}><Sentence l={l} /><time dateTime={l.at}>{when(l.at)}</time></li>)}</ol> : !err && <p class="eml-soft">{lines ? 'Nothing has happened yet.' : 'Loading'}</p>}
      {more && <div class="eml-under"><Button onClick={() => (all ? void load(next!) : setAll(true))}>Show older</Button></div>}</section>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { api } from './api';
import { Checkbox, More, Notice, Table, Toast, useToast } from './ui';

type Ways = { email: boolean; whatsapp: boolean };
interface Choices extends Ways { on: Ways; hasNumber: boolean }

/** How a person wants to hear that something waits for them. The way in shows only once a way is switched on. */
export function MyMessages() {
  const [c, setC] = useState<Choices | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => void api<Choices>('GET', '/api/me/messages').then(setC).catch((e) => setErr(e.message)), []);
  const save = async (change: Partial<Ways>, said: string) => {
    if (!c) return;
    setBusy(true); setErr(''); toast.clear();
    setC({ ...c, ...change });
    try { setC(await api<Choices>('PUT', '/api/me/messages', change)); toast.say(said); } catch (e: any) { setC({ ...c }); setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div class="eml-stack">
      <div class="eml-stack tight eml-intro"><h1 class="eml-title">Messages</h1><p class="eml-lead">We write when something here waits for you: a short line and a link. Never advertising.</p></div>
      {err && <Notice tone="wrong" title="That did not work">{err}</Notice>}
      {!c ? !err && <p class="eml-soft" role="status">Loading</p> : !c.on.email && !c.on.whatsapp ? <p>We do not send messages yet. What waits for you is on your pages here.</p> : <>
        {c.on.email && <Checkbox label="Email me" hint="To the address you sign in with." checked={c.email} disabled={busy} onValue={(email) => void save({ email }, email ? 'We email you when something waits.' : 'No more emails.')} />}
        {c.on.whatsapp && <Checkbox label="Yes, EaseMyLease may write to me on WhatsApp" checked={c.whatsapp} disabled={busy || (!c.hasNumber && !c.whatsapp)}
          hint={c.hasNumber ? 'To the mobile number in your details. Untick it at any time to stop.' : 'Add your mobile number under My details first.'} onValue={(whatsapp) => void save({ whatsapp }, whatsapp ? 'We write to you on WhatsApp too.' : 'No more WhatsApp messages.')} />}
        {c.on.whatsapp && !c.hasNumber && <p><a class="eml-link" href="#/me">Go to my details</a></p>}</>}
      {toast.said && <Toast said={toast.said} onDone={toast.clear} />}
    </div>
  );
}

interface Way { on: boolean; today: number; failed: number; limit: number }
interface Status { email: Way; whatsapp: Way; texts: { to: string; subject: string; line: string; template: string }[] }
const GUIDE = 'https://github.com/infroid/eml/blob/master/docs/messages.md';
const wayLine = (w: Way) => (w.on ? `On. ${w.today} of ${w.limit} sent today${w.failed ? `, ${w.failed} of them failed` : ''}.` : 'Off. Nothing is sent, and nothing is kept to be sent later.');

/** For the admin page: which way is on, and every text people could get. */
export function MessageStatus() {
  const [s, setS] = useState<Status | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => void api<Status>('GET', '/api/admin/messages').then(setS).catch((e) => setErr(e.message)), []);
  return (
    <section class="eml-section"><h2 class="eml-heading eml-gap">Messages</h2>
      {err && <p class="eml-error" role="alert">This did not load. {err}</p>}
      {!s ? !err && <p class="eml-soft">Loading</p> : <div class="eml-stack">
        <div class="eml-stack tight"><p><b>Email.</b> {wayLine(s.email)}</p><p><b>WhatsApp.</b> {wayLine(s.whatsapp)}</p>
          {!(s.email.on && s.whatsapp.on) && <p><a class="eml-link" href={GUIDE} target="_blank" rel="noopener">How to switch them on, and what it costs</a></p>}</div>
        <More title={`All ${s.texts.length} messages people can get`}><Table caption="Every message" columns={['Who gets it', 'What it says']} rows={s.texts.map((t) => ({ key: t.template, cells: [t.to, <><b>{t.subject}</b><span class="eml-hint">{t.line.replace('{home}', '[the home]')}</span></>] }))} /></More></div>}
    </section>
  );
}

// Daily free-tier check. The limits are per Cloudflare account, and EML shares the account with
// foundation.infroid.in for now, so we read ACCOUNT-WIDE numbers from Cloudflare's GraphQL Analytics API
// (what the dashboard shows). Without CF_API_TOKEN the check says "not configured" and never pretends.
import type { Env } from '../env';

export const FREE_LIMITS = {
  workerRequests: 100_000, // per day (Workers Free)
  d1RowsRead: 5_000_000, // per day
  d1RowsWritten: 100_000, // per day
  kvReads: 100_000, // per day
  kvWrites: 1_000, // per day
} as const;
export const WARN_AT = 0.7; // Aman's upgrade trigger: sustained 70% of any daily cap

export interface UsageLine {
  metric: keyof typeof FREE_LIMITS;
  used: number | null; // null = could not be read
  limit: number;
  pct: number | null;
  status: 'ok' | 'warn' | 'over' | 'unknown';
}

const ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';

async function gql(env: Env, query: string, variables: Record<string, unknown>) {
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { accountTag: env.CF_ACCOUNT_ID, ...variables } }),
  });
  const j = (await r.json()) as any;
  if (!r.ok || j.errors?.length) throw new Error(j.errors?.[0]?.message ?? `HTTP ${r.status}`);
  return j.data?.viewer?.accounts?.[0] ?? {};
}

const line = (metric: UsageLine['metric'], used: number | null): UsageLine => {
  const limit = FREE_LIMITS[metric];
  if (used === null) return { metric, used, limit, pct: null, status: 'unknown' };
  const pct = used / limit;
  return { metric, used, limit, pct: Math.round(pct * 1000) / 10, status: pct >= 1 ? 'over' : pct >= WARN_AT ? 'warn' : 'ok' };
};

/** Queries are best-effort and independent: if one dataset name or field has changed, the others still report. */
export async function checkUsage(env: Env, at = new Date()) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) {
    return { configured: false, ok: true, note: 'Set CF_API_TOKEN (Account Analytics: Read) and CF_ACCOUNT_ID to enable the account-wide check.', lines: [] as UsageLine[] };
  }
  const day = at.toISOString().slice(0, 10); // Cloudflare resets at 00:00 UTC
  const start = `${day}T00:00:00Z`;
  const end = at.toISOString();
  const errors: string[] = [];
  const attempt = async (name: string, fn: () => Promise<number>) => {
    try {
      return await fn();
    } catch (e) {
      errors.push(`${name}: ${(e as Error).message}`);
      return null;
    }
  };
  const [reqs, rowsRead, rowsWritten, kvReads, kvWrites] = await Promise.all([
    attempt('workers', async () => {
      const a = await gql(env, `query($accountTag:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$accountTag}){workersInvocationsAdaptive(limit:10000,filter:{datetime_geq:$s,datetime_leq:$e}){sum{requests}}}}}`, { s: start, e: end });
      return (a.workersInvocationsAdaptive ?? []).reduce((n: number, g: any) => n + (g.sum?.requests ?? 0), 0);
    }),
    attempt('d1 rows read', async () => {
      const a = await gql(env, `query($accountTag:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$accountTag}){d1AnalyticsAdaptiveGroups(limit:10000,filter:{datetime_geq:$s,datetime_leq:$e}){sum{rowsRead}}}}}`, { s: start, e: end });
      return (a.d1AnalyticsAdaptiveGroups ?? []).reduce((n: number, g: any) => n + (g.sum?.rowsRead ?? 0), 0);
    }),
    attempt('d1 rows written', async () => {
      const a = await gql(env, `query($accountTag:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$accountTag}){d1AnalyticsAdaptiveGroups(limit:10000,filter:{datetime_geq:$s,datetime_leq:$e}){sum{rowsWritten}}}}}`, { s: start, e: end });
      return (a.d1AnalyticsAdaptiveGroups ?? []).reduce((n: number, g: any) => n + (g.sum?.rowsWritten ?? 0), 0);
    }),
    ...(['read', 'write'] as const).map((action) =>
      attempt(`kv ${action}`, async () => {
        const a = await gql(env, `query($accountTag:String!,$d:Date!,$t:String!){viewer{accounts(filter:{accountTag:$accountTag}){kvOperationsAdaptiveGroups(limit:100,filter:{date_geq:$d,date_leq:$d,actionType:$t}){sum{requests}}}}}`, { d: day, t: action });
        return (a.kvOperationsAdaptiveGroups ?? []).reduce((n: number, g: any) => n + (g.sum?.requests ?? 0), 0);
      }),
    ),
  ]);
  const lines = [line('workerRequests', reqs), line('d1RowsRead', rowsRead), line('d1RowsWritten', rowsWritten), line('kvReads', kvReads), line('kvWrites', kvWrites)];
  const worst = lines.some((l) => l.status === 'over') ? 'over' : lines.some((l) => l.status === 'warn') ? 'warn' : 'ok';
  return {
    configured: true,
    day,
    ok: worst === 'ok' && errors.length === 0,
    worst,
    lines,
    errors,
    note: 'Account-wide, so it includes foundation.infroid.in. Limits reset at 00:00 UTC. Metric names are from Cloudflare docs, unverified against a live account.',
  };
}

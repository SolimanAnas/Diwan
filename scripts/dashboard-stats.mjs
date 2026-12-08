// Read-only stats feed for Diwan_Control_Panel.html (http://127.0.0.1:3099/stats).
//   node scripts/dashboard-stats.mjs              # production Neon (from .env.neon)
//   DASH_DB=local node scripts/dashboard-stats.mjs  # the local database in .env
// Binds to loopback only, runs SELECTs only, never prints the connection string.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const postgres = createRequire(`${root}packages/db/package.json`)('postgres');

function envFile(name) {
  const out = {};
  for (const line of readFileSync(`${root}${name}`, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const local = process.env.DASH_DB === 'local';
const env = envFile(local ? '.env' : '.env.neon');
const url = process.env.DATABASE_URL ?? env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;
if (!url) throw new Error('No database URL found.');
const host = new URL(url).hostname;
const sql = postgres(url, { max: 1, idle_timeout: 20, connect_timeout: 15, onnotice: () => {} });

async function stats() {
  const [u] = await sql`
    select count(*)::int total,
      count(*) filter (where email_verified)::int verified,
      count(*) filter (where created_at >= date_trunc('day', now()))::int today,
      count(*) filter (where created_at >= now() - interval '7 days')::int last_7d,
      count(*) filter (where created_at >= now() - interval '30 days')::int last_30d,
      max(created_at) latest
    from users`;
  const [s] = await sql`
    select count(distinct user_id)::int signed_in,
      count(*)::int sessions,
      count(distinct user_id) filter (where updated_at >= now() - interval '24 hours')::int active_24h,
      count(distinct user_id) filter (where updated_at >= now() - interval '15 minutes')::int active_15m
    from sessions where expires_at > now()`;
  const [c] = await sql`
    select (select count(*) from poems where is_published)::int poems,
           (select count(*) from verses v join poems p on p.id = v.poem_id where p.is_published)::int verses`;
  return {
    at: new Date().toISOString(),
    database: local ? 'local' : 'production',
    host,
    users: u,
    sessions: s,
    library: c,
  };
}

createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  if (req.url?.split('?')[0] !== '/stats') {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = JSON.stringify(await stats());
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
  } catch (e) {
    res
      .writeHead(500, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ error: String(e.message ?? e) }));
  }
}).listen(3099, '127.0.0.1', () =>
  console.info(
    `Diwan stats feed on http://127.0.0.1:3099/stats (${local ? 'local' : 'production'} db @ ${host})`,
  ),
);

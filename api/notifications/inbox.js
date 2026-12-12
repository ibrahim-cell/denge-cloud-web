const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://cwnydectkrthlcbvhdhh.supabase.co').replace(/\/$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function reply(res, status, payload) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', 'https://denge-cloud.vercel.app');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return reply(res, 405, { ok: false, error: 'method_not_allowed' });
  const missing = ['SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].filter(key => !process.env[key]);
  if (missing.length) return reply(res, 503, { ok: false, error: 'server_not_configured', missing });
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return reply(res, 401, { ok: false, error: 'authentication_required' });
  try {
    const userResponse = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + match[1] },
      signal: AbortSignal.timeout(10000)
    });
    if (!userResponse.ok) return reply(res, 401, { ok: false, error: 'invalid_session' });
    const user = await userResponse.json();
    if (!user || !user.id) return reply(res, 401, { ok: false, error: 'invalid_session' });
    const query = new URLSearchParams({
      select: 'release_id,title,body,deep_link,created_at,sent_at',
      status: 'eq.sent',
      order: 'created_at.desc',
      limit: '40'
    });
    const releasesResponse = await fetch(SUPABASE_URL + '/rest/v1/denge_push_releases?' + query.toString(), {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY,
        'Content-Type': 'application/json'
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!releasesResponse.ok) return reply(res, 502, { ok: false, error: 'release_history_unavailable' });
    const rows = await releasesResponse.json();
    const items = (Array.isArray(rows) ? rows : []).filter(row =>
      row && row.release_id && !/test/i.test(String(row.release_id))
    );
    return reply(res, 200, { ok: true, items });
  } catch (error) {
    console.error('Notification inbox fetch failed:', error && error.message ? error.message : 'unknown');
    return reply(res, 502, { ok: false, error: 'notification_inbox_unavailable' });
  }
}

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://cwnydectkrthlcbvhdhh.supabase.co').replace(/\/$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function reply(res, status, payload) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify(payload));
}

function requiredConfig() {
  return ['SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].filter((key) => !process.env[key]);
}

function serviceHeaders(extra = {}) {
  return {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY,
    'Content-Type': 'application/json',
    ...extra
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', 'https://denge-cloud.vercel.app');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return reply(res, 405, { ok: false, error: 'method_not_allowed' });

  const missing = requiredConfig();
  if (missing.length) return reply(res, 503, { ok: false, error: 'server_not_configured', missing });

  const authorization = String(req.headers.authorization || '');
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return reply(res, 401, { ok: false, error: 'authentication_required' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (_) { body = null; }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reply(res, 400, { ok: false, error: 'invalid_json' });
  }

  const token = String(body.fcmToken || body.token || '').trim();
  const action = body.action === 'unregister' ? 'unregister' : 'register';
  if (!token || token.length > 2048) return reply(res, 400, { ok: false, error: 'invalid_fcm_token' });

  try {
    const userResponse = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + match[1] },
      signal: AbortSignal.timeout(10000)
    });
    if (!userResponse.ok) return reply(res, 401, { ok: false, error: 'invalid_session' });
    const user = await userResponse.json();
    if (!user || !user.id) return reply(res, 401, { ok: false, error: 'invalid_session' });

    if (action === 'unregister') {
      const query = '?fcm_token=eq.' + encodeURIComponent(token) + '&user_id=eq.' + encodeURIComponent(user.id);
      const deleted = await fetch(SUPABASE_URL + '/rest/v1/denge_push_devices' + query, {
        method: 'DELETE',
        headers: serviceHeaders({ Prefer: 'return=minimal' }),
        signal: AbortSignal.timeout(10000)
      });
      if (!deleted.ok) return reply(res, 502, { ok: false, error: 'device_unregister_failed' });
      return reply(res, 200, { ok: true, action: 'unregistered' });
    }

    const record = {
      user_id: user.id,
      fcm_token: token,
      platform: 'android',
      app_version: String(body.appVersion || '').slice(0, 40) || null,
      updated_at: new Date().toISOString()
    };
    const saved = await fetch(SUPABASE_URL + '/rest/v1/denge_push_devices?on_conflict=fcm_token', {
      method: 'POST',
      headers: serviceHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(record),
      signal: AbortSignal.timeout(10000)
    });
    if (!saved.ok) {
      const detail = await saved.text();
      console.error('FCM device registration failed:', saved.status, detail.slice(0, 300));
      return reply(res, 502, { ok: false, error: 'device_registration_failed' });
    }
    return reply(res, 200, { ok: true, action: 'registered', platform: 'android' });
  } catch (error) {
    console.error('FCM device registration error:', error && error.message ? error.message : 'unknown');
    return reply(res, 502, { ok: false, error: 'registration_service_unavailable' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') return res.status(405).end(JSON.stringify({ ok: false, error: 'method_not_allowed' }));
  const names = ['SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'FCM_PROJECT_ID', 'FCM_SERVICE_ACCOUNT_JSON', 'DENGE_RELEASE_ADMIN_TOKEN'];
  const missing = names.filter((name) => !process.env[name]);
  return res.status(200).end(JSON.stringify({
    ok: missing.length === 0,
    provider: 'firebase-cloud-messaging',
    target: 'android',
    configured: missing.length === 0,
    missing
  }));
}

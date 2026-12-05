export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') return res.status(405).end(JSON.stringify({ ok: false, error: 'method_not_allowed' }));

  const webRequired = ['SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'DENGE_RELEASE_ADMIN_TOKEN'];
  const pushRequired = ['FCM_PROJECT_ID', 'FCM_SERVICE_ACCOUNT_JSON'];
  const missingWeb = webRequired.filter((name) => !process.env[name]);
  const missingPush = pushRequired.filter((name) => !process.env[name]);
  const webConfigured = missingWeb.length === 0;
  const pushConfigured = missingPush.length === 0;

  return res.status(200).end(JSON.stringify({
    ok: webConfigured,
    provider: 'firebase-cloud-messaging',
    target: 'android',
    webConfigured,
    pushConfigured,
    notificationCenter: webConfigured,
    androidPush: pushConfigured,
    missingWeb,
    missingPush
  }));
}

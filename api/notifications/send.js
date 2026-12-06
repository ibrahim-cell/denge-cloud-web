import { createSign, timingSafeEqual } from 'node:crypto';

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://cwnydectkrthlcbvhdhh.supabase.co').replace(/\/$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const FCM_PROJECT_ID = process.env.FCM_PROJECT_ID || '';
const FCM_SERVICE_ACCOUNT_JSON = process.env.FCM_SERVICE_ACCOUNT_JSON || '';

function reply(res, status, payload) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify(payload));
}

function serviceHeaders(extra = {}) {
  return {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: 'Bearer ' + SUPABASE_SERVICE_ROLE_KEY,
    'Content-Type': 'application/json',
    ...extra
  };
}

function safePath(value) {
  const input = String(value || '/').trim();
  if (!input.startsWith('/') || input.startsWith('//') || input.includes('\\')) return '/';
  return input.slice(0, 500);
}

function isAdmin(req) {
  const expected = process.env.DENGE_RELEASE_ADMIN_TOKEN || '';
  const provided = String(req.headers['x-denge-admin-token'] || (req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function getFcmAccessToken() {
  let account;
  try { account = JSON.parse(FCM_SERVICE_ACCOUNT_JSON || '{}'); }
  catch (_) { throw new Error('FCM_SERVICE_ACCOUNT_JSON is not valid JSON'); }
  if (!account.client_email || !account.private_key) throw new Error('FCM service account is incomplete');

  const now = Math.floor(Date.now() / 1000);
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3500
  });
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + '.' + signer.sign(String(account.private_key).replace(/\\n/g, '\n'), 'base64url');

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }),
    signal: AbortSignal.timeout(15000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    console.error('Google OAuth token request failed:', response.status, payload.error || 'unknown');
    throw new Error('Unable to authorize Firebase Cloud Messaging');
  }
  return payload.access_token;
}

async function updateRelease(releaseId, values) {
  const response = await fetch(
    SUPABASE_URL + '/rest/v1/denge_push_releases?release_id=eq.' + encodeURIComponent(releaseId),
    {
      method: 'PATCH',
      headers: serviceHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify(values),
      signal: AbortSignal.timeout(10000)
    }
  );
  if (!response.ok) throw new Error('Unable to update release dispatch state');
}

async function sendToDevice(accessToken, fcmToken, title, body, releaseId, url, category = 'app') {
  const allowed = ['app', 'system', 'security', 'financial'];
  const safeCategory = allowed.includes(String(category)) ? String(category) : 'app';
  const response = await fetch('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(FCM_PROJECT_ID) + '/messages:send', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json; charset=utf-8'
    },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        android: { priority: 'HIGH' },
        data: {
          releaseId: String(releaseId),
          url: String(url || '/'),
          type: 'denge_notification',
          category: safeCategory,
          title: String(title),
          body: String(body)
        }
      }
    }),
    signal: AbortSignal.timeout(15000)
  });
  const payload = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true };
  const errorText = JSON.stringify(payload);
  const invalid = /UNREGISTERED|registration-token-not-registered|NOT_FOUND/.test(errorText);
  return { ok: false, invalid, code: payload.error && payload.error.status ? payload.error.status : 'FCM_ERROR' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return reply(res, 405, { ok: false, error: 'method_not_allowed' });
  if (!isAdmin(req)) return reply(res, 401, { ok: false, error: 'admin_authentication_required' });
  if (!SUPABASE_SERVICE_ROLE_KEY) return reply(res, 503, { ok: false, error: 'release_store_not_configured' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (_) { body = null; }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(res, 400, { ok: false, error: 'invalid_json' });

  const releaseId = String(body.releaseId || '').trim();
  const title = String(body.title || '').trim().slice(0, 80);
  const messageBody = String(body.body || '').trim().slice(0, 240);
  const url = safePath(body.url || '/');
  const category = ['app', 'system', 'security', 'financial'].includes(String(body.category || 'app'))
    ? String(body.category || 'app') : 'app';
  if (!/^[A-Za-z0-9._:-]{5,100}$/.test(releaseId) || !title || !messageBody) {
    return reply(res, 400, { ok: false, error: 'release_id_title_and_body_required' });
  }

  let releaseClaimed = false;
  let sentCount = 0;
  let failedCount = 0;
  let targetCount = 0;
  let pushStatus = 'not_configured';

  try {
    // Claim the release before attempting FCM. The same persisted record feeds
    // the in-app announcement center, even when no Android device is registered.
    const priorResponse = await fetch(
      SUPABASE_URL + '/rest/v1/denge_push_releases?release_id=eq.' + encodeURIComponent(releaseId) + '&select=release_id,status,sent_count,failed_count&limit=1',
      { headers: serviceHeaders(), signal: AbortSignal.timeout(10000) }
    );
    if (!priorResponse.ok) throw new Error('Unable to check duplicate release');
    const priorRows = await priorResponse.json();
    if (priorRows.length) {
      const previous = priorRows[0];
      const retryable = body.retryFailed === true && previous.status === 'failed' && Number(previous.sent_count || 0) === 0;
      if (!retryable) {
        return reply(res, 200, {
          ok: true, duplicate: true, webPublished: previous.status === 'sent',
          releaseId, status: previous.status,
          message: 'This release has already been processed; it will not be sent again.'
        });
      }
      await updateRelease(releaseId, {
        status: 'sending', title, body: messageBody, deep_link: url,
        failed_count: 0, target_count: 0
      });
      releaseClaimed = true;
    } else {
      const claim = await fetch(SUPABASE_URL + '/rest/v1/denge_push_releases', {
        method: 'POST',
        headers: serviceHeaders({ Prefer: 'return=minimal' }),
        body: JSON.stringify({
          release_id: releaseId, title, body: messageBody, deep_link: url,
          status: 'sending', target_count: 0, sent_count: 0, failed_count: 0
        }),
        signal: AbortSignal.timeout(10000)
      });
      if (claim.status === 409) return reply(res, 200, { ok: true, duplicate: true, releaseId });
      if (!claim.ok) throw new Error('Unable to reserve release id for duplicate protection');
      releaseClaimed = true;
    }

    const missingPushConfig = ['FCM_PROJECT_ID', 'FCM_SERVICE_ACCOUNT_JSON'].filter((key) => !process.env[key]);
    if (missingPushConfig.length) {
      pushStatus = 'not_configured';
    } else {
      try {
        const devicesResponse = await fetch(
          SUPABASE_URL + '/rest/v1/denge_push_devices?select=id,fcm_token&platform=eq.android&limit=1000',
          { headers: serviceHeaders(), signal: AbortSignal.timeout(12000) }
        );
        if (!devicesResponse.ok) throw new Error('Unable to load registered Android devices');
        const devices = await devicesResponse.json();
        targetCount = Array.isArray(devices) ? devices.length : 0;

        if (!targetCount) {
          pushStatus = 'no_devices';
        } else {
          const accessToken = await getFcmAccessToken();
          const invalidTokens = [];
          for (const device of devices) {
            try {
              const result = await sendToDevice(accessToken, device.fcm_token, title, messageBody, releaseId, url, category);
              if (result.ok) sentCount += 1;
              else {
                failedCount += 1;
                if (result.invalid) invalidTokens.push(device.fcm_token);
              }
            } catch (error) {
              failedCount += 1;
              console.warn('FCM device delivery failed:', error && error.message ? error.message : 'unknown');
            }
          }
          if (invalidTokens.length) {
            for (const token of invalidTokens) {
              await fetch(SUPABASE_URL + '/rest/v1/denge_push_devices?fcm_token=eq.' + encodeURIComponent(token), {
                method: 'DELETE', headers: serviceHeaders({ Prefer: 'return=minimal' }),
                signal: AbortSignal.timeout(8000)
              }).catch(() => {});
            }
          }
          pushStatus = sentCount === targetCount ? 'sent' : sentCount > 0 ? 'partial' : 'failed';
        }
      } catch (error) {
        pushStatus = 'error';
        failedCount = Math.max(failedCount, targetCount || 0);
        console.error('FCM delivery could not complete:', error && error.message ? error.message : 'unknown');
      }
    }

    // "sent" means the release is published to the in-app inbox. Push delivery
    // is reported independently so web users still see the release if FCM is down.
    await updateRelease(releaseId, {
      status: 'sent',
      target_count: targetCount,
      sent_count: sentCount,
      failed_count: failedCount,
      sent_at: new Date().toISOString()
    });
    return reply(res, 200, {
      ok: true, webPublished: true, releaseId,
      targetCount, sentCount, failedCount, pushStatus,
      duplicateProtection: 'release_id'
    });
  } catch (error) {
    console.error('Release publication failed:', error && error.message ? error.message : 'unknown');
    if (releaseClaimed) {
      try {
        await updateRelease(releaseId, {
          status: 'failed',
          sent_count: sentCount,
          failed_count: Math.max(failedCount, 1),
          target_count: targetCount,
          sent_at: null
        });
      } catch (_) {}
    }
    return reply(res, 502, { ok: false, error: 'release_publication_failed' });
  }
}

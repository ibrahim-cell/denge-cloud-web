/* Denge Cloud — dependency-free Supabase Auth + PostgREST client.
 * Local-first: app writes stay in localStorage; authenticated writes queue
 * and sync through an RLS-protected, revisioned RPC when online.
 */
(function () {
  'use strict';

  const cfg = window.DENGE_CLOUD_CONFIG || {};
  const URL = String(cfg.url || '').replace(/\/$/, '');
  const KEY = String(cfg.apiKey || cfg.publishableKey || '');
  const AUTH_KEY = 'denge-cloud-session-v1';
  const TAB_AUTH_KEY = 'denge-cloud-session-tab-v1';
  const REMEMBER_KEY = 'denge-cloud-remember-v1';
  const ACTIVE_USER_KEY = 'denge-cloud-active-user-v1';
  const BASE_PREFIX = 'denge-cloud-base-v1:';
  const LOCAL_PREFIX = 'denge-cloud-local-v1:';
  const PENDING_PREFIX = 'denge-cloud-pending-v1:';
  const SYNC_PREFS_KEY = 'denge-cloud-sync-preferences-v1';
  const RETRY_PREFIX = 'denge-cloud-retry-v1:';
  const MAX_AUTO_RETRIES = 6;
  const configured = /^https:\/\//i.test(URL) && KEY.length > 10;

  const LANG = {
    tr: {
      notConfigured:'Supabase bağlantı ayarı bekleniyor.',
      signedOut:'Bulut hesabına giriş yapılmadı.',
      sending:'Değişiklikler buluta gönderiliyor…',
      synced:'Tüm veriler eşitlendi.',
      queued:'Değişiklikler beklemede.',
      retryScheduled:'Eşitleme başarısız. {minutes} dakika sonra yeniden denenecek ({count}/6).',
      retryPaused:'Otomatik denemeler durduruldu. Veriler cihazda korunuyor; Şimdi eşitle ile yeniden deneyebilirsin.',
      autoSyncDisabled:'Otomatik eşitleme kapalı. Değişiklikler bu cihazda korunuyor.',
      pending:'Kaydedildi; buluta gönderilmek üzere sırada.',
      checking:'Bulut hesabındaki veriler kontrol ediliyor…',
      loaded:'Bulut verileri yüklendi ve eşitlendi.',
      remote:'Diğer cihazdaki değişiklikler alındı.',
      offline:'Çevrimdışısın. Veriler cihazda güvenle saklanıyor.',
      offlinePending:'Çevrimdışısın. Kayıt cihazda saklandı; bağlantı gelince eşitlenecek.',
      connectionBack:'Bağlantı geri geldi; eşitleme başlıyor.',
      onlineReady:'İnternet bağlantısı hazır.',
      confirmation:'Doğrulama e-postası gönderildiyse önce e-postanı onayla, ardından giriş yap.',
      signedOutLocal:'Oturum kapatıldı. Bu cihazdaki verilerin korundu.',
      loginRequired:'Önce Denge Cloud hesabına giriş yap.',
      offlineLogin:'Şu anda çevrimdışısın. Bağlantı gelince otomatik eşitlenecek.',
      storageFull:'Cihaz depolama alanı dolu olabilir. Yedek alıp alan açın.',
      syncFailed:'Bulut eşitlemesi tamamlanamadı.',
      genericError:'Eşitleme sırasında bir hata oluştu. Lütfen bağlantınızı kontrol edip yeniden deneyin.',
      invalidApiKey:'Supabase API anahtarı geçersiz. Uygulama bağlantı ayarını kontrol edin.',
      invalidLogin:'E-posta veya şifre hatalı.',
      emailUnconfirmed:'E-posta adresinizi doğrulamanız gerekiyor.',
      emailExists:'Bu e-posta adresiyle kayıtlı bir hesap zaten var.',
      permissionDenied:'Bulut verilerine erişim izni yok. Veritabanı güvenlik ayarlarını kontrol edin.',
      timeout:'Sunucu yanıt vermedi. Lütfen yeniden deneyin.',
      sessionExpired:'Oturum süresi doldu. Lütfen yeniden giriş yapın.'
    },
    en: {
      notConfigured:'Supabase connection is not configured.',
      signedOut:'You are not signed in to Denge Cloud.',
      sending:'Uploading changes to the cloud…',
      synced:'All data is synchronized.',
      queued:'Changes are waiting to sync.',
      retryScheduled:'Sync failed. Retrying in {minutes} minutes ({count}/6).',
      retryPaused:'Automatic retries are paused. Your data is safe on this device; use Sync now to try again.',
      autoSyncDisabled:'Automatic sync is off. Changes are saved locally on this device.',
      pending:'Saved locally and queued for cloud sync.',
      checking:'Checking your cloud account data…',
      loaded:'Cloud data loaded and synchronized.',
      remote:'Changes from another device were received.',
      offline:'You are offline. Your data is safely stored on this device.',
      offlinePending:'You are offline. This change is saved locally and will sync when connected.',
      connectionBack:'Connection restored; synchronization is starting.',
      onlineReady:'Internet connection is available.',
      confirmation:'If a confirmation email was sent, verify your email address before signing in.',
      signedOutLocal:'Signed out. Data on this device has been preserved.',
      loginRequired:'Sign in to your Denge Cloud account first.',
      offlineLogin:'You are offline. Automatic sync will resume when connected.',
      storageFull:'Device storage may be full. Back up your data and free some space.',
      syncFailed:'Cloud synchronization could not be completed.',
      genericError:'An error occurred during synchronization. Check your connection and try again.',
      invalidApiKey:'The Supabase API key is invalid. Check the app connection settings.',
      invalidLogin:'The email address or password is incorrect.',
      emailUnconfirmed:'Please confirm your email address.',
      emailExists:'An account with this email address already exists.',
      permissionDenied:'Access to cloud data was denied. Check the database security settings.',
      timeout:'The server did not respond. Please try again.',
      sessionExpired:'Your session has expired. Please sign in again.'
    }
  };
  function currentLanguage() {
    try {
      const bridge=getBridge();
      const appData=bridge&&typeof bridge.getData==='function'?bridge.getData():null;
      if(appData&&appData.settings&&appData.settings.language==='en')return 'en';
      const raw=localStorage.getItem('denge-v3');
      if(raw){const parsed=JSON.parse(raw);if(parsed.settings&&parsed.settings.language==='en')return 'en';}
    } catch (_) {}
    return 'tr';
  }
  function text(key) { const lang=currentLanguage(); return (LANG[lang]||LANG.tr)[key]||LANG.tr[key]||key; }
  function localizeError(error) {
    const raw=String(error&&error.message?error.message:error||'');
    const normalized=raw.toLowerCase();
    let key='genericError';
    if(/invalid api.?key|no api key found|api key is invalid/.test(normalized))key='invalidApiKey';
    else if(/invalid login credentials|invalid credentials/.test(normalized))key='invalidLogin';
    else if(/email not confirmed|email unconfirmed/.test(normalized))key='emailUnconfirmed';
    else if(/user already registered|already registered|email already exists/.test(normalized))key='emailExists';
    else if(/permission denied|row.level security|violates row-level security|not allowed to access/.test(normalized))key='permissionDenied';
    else if(/zaman aşımı|timeout|timed out|aborterror/.test(normalized))key='timeout';
    else if(/jwt expired|token has expired|invalid jwt|refresh token/.test(normalized))key='sessionExpired';
    else if(/failed to fetch|networkerror|load failed|fetch failed|network request failed|connection refused/.test(normalized))key='genericError';
    if(currentLanguage()==='en'&&key==='genericError'&&raw)return raw;
    return text(key);
  }

  let session = readJson(AUTH_KEY, null);
  if (!session) { try { const rawSession = sessionStorage.getItem(TAB_AUTH_KEY); session = rawSession ? JSON.parse(rawSession) : null; } catch (_) { session = null; } }
  let rememberSession = readJson(REMEMBER_KEY, true) !== false;
  let baseSnapshot = null;
  let baseRevision = 0;
  let pushTimer = null;
  let pollTimer = null;
  let retryTimer = null;
  let retryDelay = 3000;
  let autoRetryCount = 0;
  let syncPrefs = { autoSync: false, retryMinutes: 15 };
  let syncing = false;
  let pushPromise = null;
  let initialized = false;
  let suppressLocal = false;
  let currentUserId = session && session.user ? session.user.id : null;

  const status = {
    configured,
    userEmail: session && session.user ? session.user.email || '' : '',
    userId: currentUserId,
    state: configured ? (navigator.onLine ? 'signedOut' : 'offline') : 'notConfigured',
    message: configured ? text('signedOut') : text('notConfigured'),
    lastSyncAt: '',
    pending: false,
    online: navigator.onLine,
    lastBackupAt: '',
    backupStatus: 'waiting',
    backupError: ''
  };

  function readJson(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (_) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { setStatus('error', text('storageFull')); return false; }
  }
  function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
  function normalizeSyncPreferences(value) {
    const source = value && typeof value === 'object' ? value : {};
    const retryMinutes = [5, 15, 30].includes(Number(source.retryMinutes)) ? Number(source.retryMinutes) : 15;
    return { autoSync: source.autoSync === true, retryMinutes };
  }
  syncPrefs = normalizeSyncPreferences(readJson(SYNC_PREFS_KEY, syncPrefs));
  function retryKey(uid) { return RETRY_PREFIX + String(uid || ''); }
  function readRetryState(uid) { return readJson(retryKey(uid), { count: 0, nextAt: 0 }); }
  function resetRetryState(uid) {
    autoRetryCount = 0;
    if (uid) writeJson(retryKey(uid), { count: 0, nextAt: 0 });
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  }
  function getSyncPreferences() { return Object.assign({}, syncPrefs); }
  function updateSyncPreferences(patch) {
    syncPrefs = normalizeSyncPreferences(Object.assign({}, syncPrefs, patch || {}));
    writeJson(SYNC_PREFS_KEY, syncPrefs);
    const uid = session && session.user ? session.user.id : null;
    if (!syncPrefs.autoSync) {
      if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (uid && readJson(pendingKey(uid), null)) setStatus('queued', text('autoSyncDisabled'));
    } else {
      resetRetryState(uid);
      if (uid && readJson(pendingKey(uid), null) && navigator.onLine) schedulePush();
      else startPolling();
    }
    notify();
    return getSyncPreferences();
  }
  function scheduleAutoRetry(cause) {
    const uid = session && session.user ? session.user.id : null;
    if (!syncPrefs.autoSync || !uid || !navigator.onLine || !configured) return false;
    const retry = readRetryState(uid);
    autoRetryCount = Number(retry.count) || 0;
    if (autoRetryCount >= MAX_AUTO_RETRIES && Number(retry.nextAt) <= Date.now()) {
      setStatus('queued', text('retryPaused'));
      return false;
    }
    autoRetryCount = Math.min(autoRetryCount, MAX_AUTO_RETRIES - 1);
    let delay;
    if (Number(retry.nextAt) > Date.now()) {
      delay = Number(retry.nextAt) - Date.now();
    } else {
      autoRetryCount = Math.min(autoRetryCount + 1, MAX_AUTO_RETRIES);
      delay = Math.min(syncPrefs.retryMinutes * 60000 * Math.pow(2, autoRetryCount - 1), 60 * 60000);
      writeJson(retryKey(uid), { count: autoRetryCount, nextAt: Date.now() + delay });
    }
    if (retryTimer) clearTimeout(retryTimer);
    const statusText = text('retryScheduled')
      .replace('{minutes}', String(Math.max(1, Math.ceil(delay / 60000))))
      .replace('{count}', String(autoRetryCount));
    setStatus('queued', cause ? statusText + ' ' + localizeError(cause) : statusText);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      const currentUid = session && session.user ? session.user.id : null;
      if (!currentUid || currentUid !== uid || !navigator.onLine || !syncPrefs.autoSync) return;
      const state = readRetryState(uid);
      state.nextAt = 0;
      writeJson(retryKey(uid), state);
      const queued = readJson(pendingKey(uid), null);
      if (queued) pushLatest().catch(handleSyncError);
      else bootstrapAccount().catch(handleSyncError);
    }, delay);
    return true;
  }
  function stableValue(value) {
    if (Array.isArray(value)) return value.map(stableValue);
    if (value && typeof value === 'object') {
      const sorted = {};
      Object.keys(value).sort().forEach(key => { sorted[key] = stableValue(value[key]); });
      return sorted;
    }
    return value;
  }
  function same(a, b) {
    try { return JSON.stringify(stableValue(a)) === JSON.stringify(stableValue(b)); } catch (_) { return false; }
  }
  function setStatus(state, message) {
    status.state = state;
    status.message = message;
    status.online = navigator.onLine;
    status.userEmail = session && session.user ? session.user.email || '' : '';
    status.userId = session && session.user ? session.user.id : null;
    notify();
  }
  function notify() {
    try { if (typeof window.__dengeCloudStateChanged === 'function') window.__dengeCloudStateChanged(getStatus()); }
    catch (_) { /* UI notifications must never interrupt bookkeeping. */ }
  }
  function getStatus() {
    return Object.assign({}, status, {
      configured,
      online: navigator.onLine,
      userEmail: session && session.user ? session.user.email || '' : '',
      userId: session && session.user ? session.user.id : null
    });
  }
  function cleanPayload(source) {
    const out = clone(source || {});
    if (out.settings) {
      // Security PIN hashes remain device-local; profile identity and photo sync per account.
      delete out.settings.pin;
      delete out.settings.security;
    }
    delete out.migration;
    return out;
  }

  const TOMBSTONE_COLLECTIONS = ['transactions', 'debts', 'goals', 'recurring', 'accounts', 'creditPlans'];
  function applyDeletionTombstones(source) {
    const out = clone(source || {});
    const map = out._denge_deleted && typeof out._denge_deleted === 'object' ? out._denge_deleted : {};
    for (const collection of TOMBSTONE_COLLECTIONS) {
      const deleted = map[collection] && typeof map[collection] === 'object' ? map[collection] : {};
      if (Array.isArray(out[collection])) {
        out[collection] = out[collection].filter(item =>
          !item || item.id == null || !Object.prototype.hasOwnProperty.call(deleted, String(item.id))
        );
      }
    }
    out._denge_deleted = map;
    return out;
  }
  function mergeDeletionMetadata(target, source) {
    const out = clone(target || {});
    const a = out._denge_deleted && typeof out._denge_deleted === 'object' ? out._denge_deleted : {};
    const b = source && source._denge_deleted && typeof source._denge_deleted === 'object' ? source._denge_deleted : {};
    const combined = {};
    for (const collection of TOMBSTONE_COLLECTIONS) {
      const markers = Object.assign({}, a[collection] || {}, b[collection] || {});
      // A record present in the authoritative source without a tombstone is a
      // deliberate recovery/resurrection. Do not let stale device tombstones
      // erase records restored from a verified backup.
      const sourceItems = Array.isArray(source && source[collection]) ? source[collection] : [];
      const sourceDeleted = b[collection] && typeof b[collection] === 'object' ? b[collection] : {};
      sourceItems.forEach(item => {
        if (!item || item.id == null) return;
        const id = String(item.id);
        if (!Object.prototype.hasOwnProperty.call(sourceDeleted, id)) delete markers[id];
      });
      combined[collection] = markers;
    }
    out._denge_deleted = combined;
    return applyDeletionTombstones(out);
  }
  function inferDeletedFromBase(_base, remoteSource) {
    // The server persists explicit tombstones. Never infer deletion from a
    // record missing in a remote full snapshot: that snapshot may come from
    // a stale tab/device and absence alone is ambiguous.
    const remote = cleanPayload(remoteSource || {});
    remote._denge_deleted = remote._denge_deleted && typeof remote._denge_deleted === 'object'
      ? remote._denge_deleted : {};
    return applyDeletionTombstones(remote);
  }

  function hasMeaningfulLocal(d) {
    if (!d) return false;
    if ((d.transactions || []).length || (d.debts || []).length || (d.goals || []).length || (d.recurring || []).length) return true;
    if ((d.creditPlans || []).length) return true;
    if (Object.keys(d.budgets || {}).length) return true;
    if ((d.accounts || []).some(a => !['Nakit', 'Banka', 'Kredi Kartı'].includes(a.name) || Number(a.openingBalance || 0) !== 0)) return true;
    const defaults = ['Maaş|Ek Gelir|Yatırım|Freelance|Diğer', 'Market|Fatura|Ulaşım|Yemek|Alışveriş|Eğlence|Sağlık|Diğer'];
    const cats = d.categories || {};
    return (cats.income || []).join('|') !== defaults[0] || (cats.expense || []).join('|') !== defaults[1] || !!(d.settings && (String(d.settings.profileName || '').trim() || String(d.settings.profilePhoto || '').trim()));
  }
  function preserveProfileSettings(target, fallback) {
    const out = clone(target || {});
    const primary = out.settings && typeof out.settings === 'object' ? out.settings : (out.settings = {});
    const secondary = fallback && fallback.settings && typeof fallback.settings === 'object' ? fallback.settings : {};
    ['profileName', 'profilePhoto'].forEach(key => {
      if (!String(primary[key] || '').trim() && String(secondary[key] || '').trim()) primary[key] = secondary[key];
    });
    return out;
  }
  function getBridge() { return window.__dengeCloudBridge || null; }
  function currentLocal() {
    const b = getBridge();
    return cleanPayload(b && typeof b.getData === 'function' ? b.getData() : {});
  }
  function applyLocal(payload, preserveDeviceSettings, deviceSettings) {
    const b = getBridge();
    if (!b || typeof b.setData !== 'function') throw new Error('Denge veri köprüsü henüz hazır değil.');
    suppressLocal = true;
    try { b.setData(clone(payload), { preserveDeviceSettings: preserveDeviceSettings !== false, deviceSettings: deviceSettings || null }); }
    finally { suppressLocal = false; }
  }
  function baseKey(uid) { return BASE_PREFIX + uid; }
  function localKey(uid) { return LOCAL_PREFIX + uid; }
  function pendingKey(uid) { return PENDING_PREFIX + uid; }
  function loadBase(uid) {
    const saved = readJson(baseKey(uid), null);
    if (saved && Number.isFinite(Number(saved.revision)) && saved.payload) {
      baseRevision = Number(saved.revision);
      baseSnapshot = clone(saved.payload);
      return true;
    }
    baseRevision = 0;
    baseSnapshot = null;
    return false;
  }
  function saveBase(uid, revision, payload) {
    baseRevision = Number(revision || 0);
    baseSnapshot = clone(payload || {});
    writeJson(baseKey(uid), { revision: baseRevision, payload: baseSnapshot });
  }
  function authHeaders(extra) {
    const headers = Object.assign({ apikey: KEY, 'Content-Type': 'application/json' }, extra || {});
    if (session && session.access_token) headers.Authorization = 'Bearer ' + session.access_token;
    return headers;
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const duration = Number(timeoutMs || 18000);
    if (typeof AbortController === 'undefined') return fetch(url, options || {});
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), duration);
    const requestOptions = Object.assign({}, options || {}, { signal: controller.signal });
    try {
      return await fetch(url, requestOptions);
    } catch (error) {
      if (error && error.name === 'AbortError') {
        const timeoutError = new Error('Bağlantı zaman aşımına uğradı. Sunucu yanıt vermedi.');
        timeoutError.name = 'TimeoutError';
        throw timeoutError;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  async function parseResponse(response) {
    const bodyText = await response.text();
    let body = null;
    if (bodyText) { try { body = JSON.parse(bodyText); } catch (_) { body = { message: bodyText }; } }
    if (!response.ok) {
      const message = body && (body.msg || body.message || body.error_description || body.error) || ('İstek başarısız (' + response.status + ').');
      const err = new Error(String(message));
      err.status = response.status;
      err.body = body;
      throw err;
    }
    return body;
  }
  async function authRequest(path, body, bearer) {
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (bearer) headers.Authorization = 'Bearer ' + bearer;
    const res = await fetchWithTimeout(URL + '/auth/v1/' + path, { method: 'POST', headers, body: JSON.stringify(body || {}) }, 18000);
    return parseResponse(res);
  }
  function persistSession(next) {
    const previousSession = session;
    session = next || null;
    if (session) {
      if (rememberSession) {
        writeJson(AUTH_KEY, session);
        try { sessionStorage.removeItem(TAB_AUTH_KEY); } catch (_) {}
      } else {
        try { localStorage.removeItem(AUTH_KEY); sessionStorage.setItem(TAB_AUTH_KEY, JSON.stringify(session)); } catch (_) {}
      }
    } else {
      try { localStorage.removeItem(AUTH_KEY); } catch (_) {}
      try { sessionStorage.removeItem(TAB_AUTH_KEY); } catch (_) {}
    }
    currentUserId = session && session.user ? session.user.id : null;
    status.userId = currentUserId;
    status.userEmail = session && session.user ? session.user.email || '' : '';
    // Keep the Android FCM device registration aligned with the signed-in session.
    // The native bridge stores the access token only when Remember Me is enabled.
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setPushAccessToken === 'function') {
        if (session && session.access_token) {
          window.AndroidBridge.setPushAccessToken(session.access_token, !!rememberSession);
        } else if (previousSession && previousSession.access_token
            && typeof window.AndroidBridge.unregisterPushToken === 'function') {
          window.AndroidBridge.unregisterPushToken(previousSession.access_token);
        }
      }
    } catch (_) {}
  }
  async function refreshSession() {
    if (!session || !session.refresh_token) return null;
    const expiry = Number(session.expires_at || 0) * 1000;
    if (expiry && expiry - Date.now() > 90000) return session;
    const result = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
    const next = Object.assign({}, result, { user: result.user || session.user });
    if (!next.expires_at && next.expires_in) next.expires_at = Math.floor(Date.now() / 1000) + Number(next.expires_in);
    persistSession(next);
    return session;
  }
  async function apiFetch(path, options, retry) {
    if (!configured) throw new Error('Önce cloud-config.js dosyasına Supabase ayarları girilmeli.');
    await refreshSession();
    const opts = Object.assign({ method: 'GET' }, options || {});
    opts.headers = authHeaders(opts.headers || {});
    const response = await fetchWithTimeout(URL + path, opts, 18000);
    if (response.status === 401 && !retry && session && session.refresh_token) {
      const result = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      const next = Object.assign({}, result, { user: result.user || session.user });
      if (!next.expires_at && next.expires_in) next.expires_at = Math.floor(Date.now() / 1000) + Number(next.expires_in);
      persistSession(next);
      return apiFetch(path, options, true);
    }
    return parseResponse(response);
  }

  function backupKey(uid) { return 'denge-cloud-backup-v1:' + String(uid || ''); }
  let backupPromise = null;
  async function ensureDailyBackup() {
    const uid = session && session.user ? session.user.id : null;
    if (!uid || !navigator.onLine || !configured) return false;
    if (backupPromise) return backupPromise;
    const day = new Date().toISOString().slice(0, 10);
    if (readJson(backupKey(uid), '') === day) return true;
    const run = (async () => {
      try {
        const snapshot = currentLocal();
        if (snapshot.settings) delete snapshot.settings.profilePhoto;
        delete snapshot.migration;
        const payload = { app: 'Denge', schemaVersion: 2, exportedAt: new Date().toISOString(), data: snapshot };
        await apiFetch('/rest/v1/denge_backup_snapshots?on_conflict=user_id,snapshot_date', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ user_id: uid, snapshot_date: day, payload })
        });
        const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        await apiFetch('/rest/v1/denge_backup_snapshots?snapshot_date=lt.' + cutoff, {
          method: 'DELETE', headers: { Prefer: 'return=minimal' }
        });
        writeJson(backupKey(uid), day);
        status.lastBackupAt = new Date().toISOString();
        status.backupStatus = 'saved';
        status.backupError = '';
        notify();
        return true;
      } catch (error) {
        status.backupStatus = 'error';
        status.backupError = localizeError(error);
        notify();
        console.warn('Denge otomatik bulut yedeği oluşturulamadı:', error);
        return false;
      }
    })();
    backupPromise = run;
    try { return await run; } finally { if (backupPromise === run) backupPromise = null; }
  }

  // Three-way merge: preserve changes made on either device; deletions are
  // respected when the other device has not edited the same record.
  function mergeValue(base, local, remote) {
    if (same(local, base)) return clone(remote);
    // Remote==base does not make the entire local snapshot authoritative:
    // a stale local array may omit newer records, so merge IDs instead.
    if (same(local, remote)) return clone(local);

    if (Array.isArray(local) && Array.isArray(remote)) {
      if (local.every(v => v == null || typeof v !== 'object') && remote.every(v => v == null || typeof v !== 'object')) {
        const b = Array.isArray(base) ? base : [];
        const bs = new Set(b.map(String));
        const ls = new Set(local.map(String));
        const rs = new Set(remote.map(String));
        const removed = new Set([...bs].filter(v => !ls.has(v) || !rs.has(v)));
        const added = [...remote, ...local].filter(v => !bs.has(String(v)) && !removed.has(String(v)));
        const kept = [...remote, ...local, ...b].filter(v => bs.has(String(v)) && !removed.has(String(v)));
        const all = [...kept, ...added];
        return all.filter((v, i) => all.findIndex(x => String(x) === String(v)) === i);
      }
      const idArray = arr => arr.every(v => v && typeof v === 'object' && v.id !== undefined);
      if (idArray(local) && idArray(remote) && (!base || Array.isArray(base))) {
        const bArr = Array.isArray(base) ? base : [];
        const bm = new Map(bArr.map(v => [String(v.id), v]));
        const lm = new Map(local.map(v => [String(v.id), v]));
        const rm = new Map(remote.map(v => [String(v.id), v]));
        const ids = [...new Set([...remote.map(v => String(v.id)), ...local.map(v => String(v.id)), ...bArr.map(v => String(v.id))])];
        const merged = [];
        for (const id of ids) {
          const b = bm.get(id), l = lm.get(id), r = rm.get(id);
          if (b) {
            if (!l && !r) continue;
            // A missing item in one device snapshot is not a deletion.
            // Deletions are represented by explicit _denge_deleted tombstones
            // and are applied after the merge.
            if (!l) { if (r) merged.push(clone(r)); continue; }
            if (!r) { merged.push(clone(l)); continue; }
            merged.push(mergeValue(b, l, r));
          } else if (l && r) merged.push(mergeValue({}, l, r));
          else merged.push(clone(l || r));
        }
        return merged;
      }
      // Unknown array shape: retain both distinct entries without duplication.
      return [...clone(remote), ...clone(local).filter(v => !remote.some(r => same(r, v)))];
    }
    if (local && remote && typeof local === 'object' && typeof remote === 'object' && !Array.isArray(local) && !Array.isArray(remote)) {
      const bObj = base && typeof base === 'object' && !Array.isArray(base) ? base : {};
      const out = {};
      const keys = new Set([...Object.keys(bObj), ...Object.keys(local), ...Object.keys(remote)]);
      for (const key of keys) {
        const hasL = Object.prototype.hasOwnProperty.call(local, key);
        const hasR = Object.prototype.hasOwnProperty.call(remote, key);
        const hasB = Object.prototype.hasOwnProperty.call(bObj, key);
        if (!hasL && !hasR) continue;
        if (!hasL) {
          if (hasB && same(remote[key], bObj[key])) continue;
          out[key] = clone(remote[key]);
          continue;
        }
        if (!hasR) {
          if (hasB && same(local[key], bObj[key])) continue;
          out[key] = clone(local[key]);
          continue;
        }
        out[key] = mergeValue(hasB ? bObj[key] : undefined, local[key], remote[key]);
      }
      return out;
    }
    // Simultaneous edits to the exact same scalar field: local value wins.
    return clone(local);
  }

  async function fetchRemoteRow() {
    const uid = session && session.user && session.user.id;
    if (!uid) throw new Error('Oturum bulunamadı.');
    const q = '/rest/v1/denge_cloud_state?select=revision,payload,updated_at&user_id=eq.' + encodeURIComponent(uid) + '&limit=1';
    const rows = await apiFetch(q, { method: 'GET', headers: { Accept: 'application/json' } });
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  }
  async function rpcSave(payload) {
    return apiFetch('/rest/v1/rpc/denge_sync_state', {
      method: 'POST', body: JSON.stringify({ p_base_revision: baseRevision, p_payload: payload })
    });
  }
  function deviceOnlySettings() {
    const b = getBridge();
    const full = b && typeof b.getData === 'function' ? b.getData() : {};
    const settings = full && full.settings ? full.settings : {};
    return {
      security: !!settings.security,
      pin: settings.pin || '',
      profilePhoto: settings.profilePhoto || ''
    };
  }
  function readUserLocal(uid) {
    const saved = readJson(localKey(uid), null);
    if (!saved) return null;
    // Support caches written by the earlier 1.1.0 preview as plain payloads.
    if (saved.payload && typeof saved.payload === 'object') {
      return { payload: saved.payload, deviceSettings: saved.deviceSettings || null };
    }
    return { payload: saved, deviceSettings: null };
  }
  function saveUserLocal(uid) {
    if (!uid) return;
    writeJson(localKey(uid), {
      payload: currentLocal(),
      deviceSettings: deviceOnlySettings(),
      savedAt: new Date().toISOString()
    });
  }
  function switchLocalUser(nextUid) {
    const previousUid = localStorage.getItem(ACTIVE_USER_KEY);
    if (previousUid !== nextUid) {
      if (previousUid) saveUserLocal(previousUid);
      const target = readUserLocal(nextUid);
      const b = getBridge();
      const fallback = b && typeof b.defaultData === 'function' ? b.defaultData() : {};
      // On the first account login, preserve the user's pre-login local data
      // when no per-user cache exists. After a sign-out, restore that user's
      // device cache rather than leaking the previous account's records.
      if (target) applyLocal(target.payload, false, target.deviceSettings);
      else if (previousUid) applyLocal(fallback, false);
    }
    localStorage.setItem(ACTIVE_USER_KEY, nextUid);
  }
  function storePending(uid, payload) {
    writeJson(pendingKey(uid), { payload: clone(payload), savedAt: new Date().toISOString() });
    status.pending = true;
  }
  function clearPending(uid) {
    try { localStorage.removeItem(pendingKey(uid)); } catch (_) {}
    status.pending = false;
  }
  function schedulePush() {
    if (!syncPrefs.autoSync || !session || !session.user || !navigator.onLine || !configured || suppressLocal) return;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushLatest().catch(handleSyncError), 850);
  }
  async function pushLatest(force = false) {
    if ((!force && !syncPrefs.autoSync) || !session || !session.user || !navigator.onLine || !configured) return;
    if (pushPromise) {
      await pushPromise;
      const uid = session && session.user ? session.user.id : null;
      const queued = uid ? readJson(pendingKey(uid), null) : null;
      if (queued && !same(currentLocal(), baseSnapshot)) return pushLatest(force);
      return;
    }
    const uid = session.user.id;
    const run = (async () => {
      const execute = async () => {
        syncing = true;
        try {
          setStatus('syncing', text('sending'));

          // Tabs share localStorage but keep separate in-memory revision state.
          // Refresh the server revision after acquiring the cross-tab lock so
          // a second open tab does not repeatedly submit an obsolete revision.
          const latestRow = await fetchRemoteRow();
          if (latestRow && Number(latestRow.revision || 0) > baseRevision) {
            const remote = inferDeletedFromBase(baseSnapshot || {}, latestRow.payload || {});
            const latestLocal = currentLocal();
            const merged = preserveProfileSettings(
              mergeDeletionMetadata(mergeValue(baseSnapshot || {}, latestLocal, remote), remote),
              latestLocal
            );
            saveBase(uid, Number(latestRow.revision || 0), remote);
            if (!same(latestLocal, merged)) applyLocal(merged, true);
            saveUserLocal(uid);
            if (same(merged, remote)) {
              clearPending(uid);
              resetRetryState(uid);
              status.lastSyncAt = latestRow.updated_at || new Date().toISOString();
              setStatus('synced', text('synced'));
              startPolling();
              return;
            }
            storePending(uid, merged);
          }

          let attempts = 0;
          while (attempts < 3) {
          attempts++;
          const local = currentLocal();
          const result = await rpcSave(local);
          if (result && (result.status === 'saved' || result.status === 'inserted')) {
            const serverPayload = cleanPayload(result.payload || local);
            saveBase(uid, Number(result.revision || 0), serverPayload);
            const latestRaw = currentLocal();
            // The RPC may append records that were missing from this device's
            // snapshot. Merge against the just-confirmed server payload before
            // deciding whether the outbox is clear; tombstone-only merging here
            // caused a permanent mismatch and repeated identical 200 writes.
            const newest = mergeDeletionMetadata(
              mergeValue(serverPayload, latestRaw, serverPayload),
              serverPayload
            );
            if (!same(latestRaw, newest)) applyLocal(newest, true);
            if (same(newest, serverPayload)) {
              clearPending(uid);
              resetRetryState(uid);
              status.lastSyncAt = new Date().toISOString();
              saveUserLocal(uid);
              ensureDailyBackup();
              if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
              retryDelay = 3000;
              setStatus('synced', text('synced'));
              startPolling();
              return;
            }
            storePending(uid, newest);
            continue;
          }
          if (result && result.status === 'conflict') {
            const remote = inferDeletedFromBase(baseSnapshot || {}, result.payload || {});
            const latestLocal = currentLocal();
            const previousBase = baseSnapshot || {};
            const merged = mergeDeletionMetadata(mergeValue(previousBase, latestLocal, remote), remote);
            saveBase(uid, Number(result.revision || 0), remote);
            applyLocal(merged, true);
            storePending(uid, merged);
            continue;
          }
          throw new Error(result && result.message ? localizeError(result.message) : text('syncFailed'));
        }
        setStatus('queued', text('queued'));
        scheduleAutoRetry();
        } finally {
          syncing = false;
        }
      };
      // Web Locks serialize cloud writes across browser tabs on supported
      // browsers. The server-side revision check remains the final safeguard.
      if (navigator.locks && typeof navigator.locks.request === 'function') {
        return navigator.locks.request('denge-cloud-sync-v1:' + uid, { mode: 'exclusive' }, execute);
      }
      return execute();
    })();
    pushPromise = run;
    try { await run; }
    finally { if (pushPromise === run) pushPromise = null; }
  }
  function handleSyncError(error) {
    status.pending = !!(session && session.user);
    if (!navigator.onLine) setStatus('offline', text('offlinePending'));
    else {
      setStatus('queued', text('queued'));
      scheduleAutoRetry(error);
    }
  }
  async function bootstrapAccount() {
    if (!syncPrefs.autoSync) {
      const uid = session && session.user ? session.user.id : null;
      if (uid && readJson(pendingKey(uid), null)) setStatus('queued', text('autoSyncDisabled'));
      else setStatus('synced', text('autoSyncDisabled'));
      return;
    }
    if (!session || !session.user || !navigator.onLine) {
      setStatus('offline', text('offline'));
      return;
    }
    const uid = session.user.id;
    switchLocalUser(uid);
    loadBase(uid);
    setStatus('syncing', text('checking'));
    try {
      // A pending outbox snapshot is newer than the per-user cache. Recover it
      // before consulting Supabase, otherwise a relaunch can replace a local
      // change (for example a refund) with an older cached snapshot.
      const pendingEnvelope = readJson(pendingKey(uid), null);
      const current = currentLocal();
      const bridge = getBridge();
      const recovery = bridge && typeof bridge.recoverPendingSnapshot === 'function'
        ? bridge.recoverPendingSnapshot(current, pendingEnvelope)
        : {
            found: !!pendingEnvelope,
            valid: !pendingEnvelope || !!(pendingEnvelope.payload &&
              Array.isArray(pendingEnvelope.payload.accounts) &&
              Array.isArray(pendingEnvelope.payload.transactions)),
            payload: pendingEnvelope && pendingEnvelope.payload
              ? cleanPayload(pendingEnvelope.payload) : current
          };
      if (recovery.found) {
        if (!recovery.valid) {
          throw new Error('Bekleyen yerel eşitleme paketi okunamadı. Veri kaybını önlemek için eski bulut verisi uygulanmadı.');
        }
        const recovered = mergeDeletionMetadata(cleanPayload(recovery.payload), recovery.payload);
        applyLocal(recovered, true);
        saveUserLocal(uid);
        status.pending = true;
      }
      const local = currentLocal();
      const row = await fetchRemoteRow();
      if (!row) {
        baseRevision = 0;
        baseSnapshot = {};
        storePending(uid, local);
        await pushLatest();
        return;
      }
      const remote = inferDeletedFromBase(baseSnapshot || {}, row.payload || {});
      const hasBase = baseSnapshot && baseRevision > 0;
      const localWithMarkers = mergeDeletionMetadata(local, remote);
      let merged;
      if (hasBase) merged = mergeValue(baseSnapshot, localWithMarkers, remote);
      else if (hasMeaningfulLocal(localWithMarkers)) merged = mergeValue({}, localWithMarkers, remote);
      else merged = clone(remote);
      merged = mergeDeletionMetadata(merged, remote);
      merged = preserveProfileSettings(merged, local);
      // Recover the display name from Supabase Auth metadata when older cloud
      // payloads were saved before profile fields were synchronized.
      merged.settings = Object.assign({}, merged.settings || {});
      if (!String(merged.settings.profileName || '').trim()) {
        const metadata = session.user.user_metadata || {};
        const authName = String(metadata.full_name || metadata.display_name || metadata.name || '').trim();
        if (authName) merged.settings.profileName = authName;
      }
      saveBase(uid, Number(row.revision || 0), remote);
      applyLocal(merged, true);
      saveUserLocal(uid);
      if (!same(merged, remote)) {
        storePending(uid, merged);
        const retry = readRetryState(uid);
        if (syncPrefs.autoSync && (Number(retry.count) > 0 || Number(retry.nextAt) > Date.now())) scheduleAutoRetry();
        else if (syncPrefs.autoSync) await pushLatest();
        else setStatus('queued', text('autoSyncDisabled'));
      } else {
        clearPending(uid);
        status.lastSyncAt = row.updated_at || new Date().toISOString();
        setStatus('synced', text('loaded'));
        ensureDailyBackup();
        startPolling();
      }
    } catch (error) { handleSyncError(error); }
  }
  async function pollRemote(force) {
    if ((!force && !syncPrefs.autoSync) || syncing || !session || !session.user || !navigator.onLine || !configured) return;
    try {
      await refreshSession();
      const row = await fetchRemoteRow();
      if (!row || Number(row.revision || 0) <= baseRevision) return;
      const uid = session.user.id;
      const local = currentLocal();
      const remote = inferDeletedFromBase(baseSnapshot || {}, row.payload || {});
      const localWithMarkers = mergeDeletionMetadata(local, remote);
      let merged = mergeDeletionMetadata(mergeValue(baseSnapshot || {}, localWithMarkers, remote), remote);
      merged = preserveProfileSettings(merged, local);
      saveBase(uid, Number(row.revision || 0), remote);
      applyLocal(merged, true);
      saveUserLocal(uid);
      if (!same(merged, remote)) {
        storePending(uid, merged);
        schedulePush();
      } else {
        clearPending(uid);
        status.lastSyncAt = row.updated_at || new Date().toISOString();
        setStatus('synced', text('remote'));
        ensureDailyBackup();
      }
    } catch (error) { handleSyncError(error); }
  }
  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    if (syncPrefs.autoSync && session && session.user) pollTimer = setInterval(pollRemote, 30000);
  }
  function resumeSync() {
    if (!syncPrefs.autoSync || !session || !session.user || !navigator.onLine || !configured) return;
    const uid = session.user.id;
    if (readJson(pendingKey(uid), null)) pushLatest().catch(handleSyncError);
    else pollRemote();
  }
  async function activateSession(next) {
    if (!next || !next.access_token || !next.user || !next.user.id) throw new Error('Sunucudan geçerli oturum alınamadı.');
    if (!next.expires_at && next.expires_in) next.expires_at = Math.floor(Date.now() / 1000) + Number(next.expires_in);
    persistSession(next);
    await bootstrapAccount();
  }
  async function signIn(email, password, remember) {
    if (!configured) throw new Error('Bulut bağlantısı henüz yapılandırılmadı.');
    if (!navigator.onLine) throw new Error('Giriş yapmak için internet bağlantısı gerekiyor.');
    rememberSession = remember !== false;
    writeJson(REMEMBER_KEY, rememberSession);
    const result = await authRequest('token?grant_type=password', { email: String(email).trim(), password: String(password) });
    await activateSession(result);
    try { localStorage.removeItem('denge-cloud-logout-lock-v1'); } catch (_) {}
    return getStatus();
  }
  async function signUp(email, password, username, remember) {
    if (!configured) throw new Error('Bulut bağlantısı henüz yapılandırılmadı.');
    if (!navigator.onLine) throw new Error('Hesap oluşturmak için internet bağlantısı gerekiyor.');
    if (String(password).length < 8) throw new Error('Şifre en az 8 karakter olmalı.');
    rememberSession = remember !== false;
    writeJson(REMEMBER_KEY, rememberSession);
    const redirect = encodeURIComponent(window.location.origin + '/');
    const result = await authRequest('signup?redirect_to=' + redirect, {
      email: String(email).trim(),
      password: String(password),
      data: { display_name: String(username || '').trim(), full_name: String(username || '').trim() }
    });
    if (result && result.access_token && result.user) {
      await activateSession(result);
      try { localStorage.removeItem('denge-cloud-logout-lock-v1'); } catch (_) {}
      return { confirmationRequired: false, status: getStatus() };
    }
    setStatus('confirmation', text('confirmation'));
    return { confirmationRequired: true, status: getStatus() };
  }
  async function resetPassword(email) {
    if (!configured) throw new Error('Bulut bağlantısı henüz yapılandırılmadı.');
    if (!navigator.onLine) throw new Error('Şifre sıfırlamak için internet bağlantısı gerekiyor.');
    await authRequest('recover?redirect_to=' + encodeURIComponent(window.location.origin + '/'), { email: String(email).trim() });
    return true;
  }
  async function signOut() {
    const uid = session && session.user ? session.user.id : null;
    if (uid) {
      saveUserLocal(uid);
      try {
        const b = getBridge();
        if (b && typeof b.defaultData === 'function') applyLocal(b.defaultData(), false);
      } catch (_) { /* Keep the current local view if reset is unavailable. */ }
    }
    try {
      if (session && session.access_token && configured && navigator.onLine) {
        await authRequest('logout', {}, session.access_token);
      }
    } catch (_) { /* Local sign-out must still work when the network is unavailable. */ }
    persistSession(null);
    try { localStorage.removeItem(ACTIVE_USER_KEY); } catch (_) {}
    // Explicit sign-out stays locked across reloads until authenticated again.
    try { localStorage.setItem('denge-cloud-logout-lock-v1', '1'); } catch (_) {}
    if (pollTimer) clearInterval(pollTimer);
    if (pushTimer) clearTimeout(pushTimer);
    setStatus('signedOut', text('signedOutLocal'));
  }
  async function syncNow() {
    if (!session || !session.user) throw new Error(text('loginRequired'));
    if (!navigator.onLine) throw new Error(text('offlineLogin'));
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    resetRetryState(session.user.id);
    await pushLatest(true);
    const uid = session.user.id;
    const queued = readJson(pendingKey(uid), null);
    if (queued) throw new Error(text('syncFailed'));
    await pollRemote(true);
    if (status.pending) throw new Error(text('syncFailed'));
    await ensureDailyBackup();
    return getStatus();
  }
  async function restoreAuthoritative(payload) {
    if (!session || !session.user) throw new Error(text('loginRequired'));
    if (!navigator.onLine) throw new Error(text('offlineLogin'));
    if (!configured) throw new Error(text('notConfigured'));
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    if (pushPromise) await pushPromise;
    const uid = session.user.id;
    const desired = cleanPayload(payload || {});
    if (!Array.isArray(desired.transactions) || !Array.isArray(desired.accounts)) {
      throw new Error('Yedek içeriği doğrulanamadı; mevcut veriler korundu.');
    }
    setStatus('syncing', 'Yedek Supabase’e yetkili olarak yazılıyor…');
    clearPending(uid);
    let saved = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const latest = await fetchRemoteRow();
      baseRevision = Number(latest && latest.revision || 0);
      baseSnapshot = latest && latest.payload ? cleanPayload(latest.payload) : {};
      const result = await apiFetch('/rest/v1/rpc/denge_restore_state', {
        method: 'POST', body: JSON.stringify({ p_base_revision: baseRevision, p_payload: desired })
      });
      if (result && (result.status === 'saved' || result.status === 'inserted')) {
        // The restore RPC canonicalizes the backup (including deletion metadata
        // and tombstone filtering). Verify the persisted row against that exact
        // server-accepted payload, not the pre-canonicalized client input.
        const acceptedPayload = result.payload ? cleanPayload(result.payload) : null;
        const check = await fetchRemoteRow();
        if (!acceptedPayload || !check || !check.payload ||
            Number(check.revision || 0) < Number(result.revision || baseRevision) ||
            !same(cleanPayload(check.payload), acceptedPayload)) {
          throw new Error('Yedek sunucuya yazıldı ancak doğrulama eşleşmedi. Otomatik eşitleme beklemeye alındı.');
        }
        const verifiedPayload = cleanPayload(check.payload);
        saveBase(uid, Number(check.revision || 0), verifiedPayload);
        suppressLocal = true;
        try {
          const bridge = getBridge();
          if (!bridge || typeof bridge.setData !== 'function') throw new Error('Uygulama veri köprüsü hazır değil.');
          bridge.setData(clone(verifiedPayload), { preserveDeviceSettings: true, authoritativeRestore: true });
        } finally { suppressLocal = false; }
        clearPending(uid);
        saveUserLocal(uid);
        status.lastSyncAt = check.updated_at || new Date().toISOString();
        resetRetryState(uid);
        setStatus('synced', 'Yedek buluta kaydedildi ve doğrulandı.');
        startPolling();
        saved = true;
        break;
      }
      if (!result || result.status !== 'conflict') {
        throw new Error(result && result.message ? localizeError(result.message) : text('syncFailed'));
      }
    }
    if (!saved) throw new Error('Bulut verisi eşzamanlı değişti. Yedek uygulanmadı; tekrar deneyin.');
    return getStatus();
  }

  function localSave(data) {
    if (suppressLocal || !session || !session.user) return;
    const uid = session.user.id;
    const payload = cleanPayload(data);
    const queued = readJson(pendingKey(uid), null);
    if (queued && same(payload, queued.payload)) {
      saveUserLocal(uid);
      return;
    }
    if (baseSnapshot && same(payload, baseSnapshot)) {
      if (queued) clearPending(uid);
      saveUserLocal(uid);
      setStatus('synced', text('synced'));
      resetRetryState(uid);
      return;
    }
    resetRetryState(uid);
    storePending(uid, payload);
    // Keep the per-user local snapshot in lockstep with the durable outbox.
    // On next launch this cache must not silently revert a just-saved entry.
    saveUserLocal(uid);
    if (!syncPrefs.autoSync) {
      setStatus('queued', text('autoSyncDisabled'));
      return;
    }
    setStatus(navigator.onLine ? 'queued' : 'offline', navigator.onLine
      ? text('pending')
      : text('offlinePending'));
    schedulePush();
  }
  async function init() {
    if (initialized) return;
    initialized = true;
    if (!configured) { setStatus('notConfigured', text('notConfigured')); return; }
    if (!session) { setStatus(navigator.onLine ? 'signedOut' : 'offline', navigator.onLine ? text('signedOut') : text('offline')); return; }
    try {
      await refreshSession();
      await bootstrapAccount();
      if (syncPrefs.autoSync) startPolling();
    } catch (error) {
      if (error && (error.status === 400 || error.status === 401)) {
        persistSession(null);
        setStatus('signedOut', text('sessionExpired'));
      } else handleSyncError(error);
    }
  }

  window.addEventListener('online', function () {
    status.online = true;
    retryDelay = 3000;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    if (session && session.user && syncPrefs.autoSync) { resetRetryState(session.user.id); setStatus('syncing', text('connectionBack')); resumeSync(); }
    else if (!session || !session.user) setStatus('signedOut', text('onlineReady'));
  });
  window.addEventListener('offline', function () {
    status.online = false;
    setStatus('offline', text('offline'));
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') resumeSync();
  });
  window.addEventListener('focus', resumeSync);
  window.addEventListener('pageshow', resumeSync);

  window.DengeCloud = {
    init,
    signIn,
    signUp,
    resetPassword,
    signOut,
    syncNow,
    restoreAuthoritative,
    localSave,
    getStatus,
    getAccessToken: () => session && session.access_token ? session.access_token : '',
    getSyncPreferences,
    updateSyncPreferences,
    getLocalizedError: localizeError,
    refreshLanguage: () => { const state=status.state; const keys={notConfigured:'notConfigured',signedOut:'signedOut',offline:'offline',syncing:'checking',synced:'synced',queued:'queued',confirmation:'confirmation',error:'genericError'}; setStatus(state,text(keys[state]||'checking')); },
    isConfigured: () => configured
  };
})();

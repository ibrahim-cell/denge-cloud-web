# Denge Android FCM push notifications

This repository contains the Vercel server endpoints. The Android APK must also include Firebase Messaging and register its FCM token; publishing this repository alone does not modify an already-installed APK.

## 1. Supabase database

Run `supabase/notifications-schema.sql` once in Supabase Dashboard → SQL Editor. The tables intentionally have RLS enabled and no client policies. Only the Vercel server with the Supabase service-role key can read or write FCM tokens and release de-duplication records.

## 2. Vercel environment variables

Add these to the `denge-cloud` project for Production (and Preview if needed), then redeploy:

- `SUPABASE_URL`: `https://cwnydectkrthlcbvhdhh.supabase.co`
- `SUPABASE_ANON_KEY`: the existing public Supabase anon/publishable key from `public/cloud-config.js`
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase Dashboard → Project Settings → API Keys → service_role / secret key. Store as Sensitive. Never add it to the app or GitHub.
- `FCM_PROJECT_ID`: Firebase project ID used by the Android app.
- `FCM_SERVICE_ACCOUNT_JSON`: the full Firebase service-account JSON downloaded from Firebase Console → Project settings → Service accounts. Store as Sensitive. Never commit this file or its private key.
- `DENGE_RELEASE_ADMIN_TOKEN`: a random secret of at least 32 bytes. Store as Sensitive and use it only from a trusted admin environment.

Check readiness with `GET /api/notifications/status`. It returns only missing variable names, never secret values.

## 3. Android APK integration required

In the Android Studio project:

1. Add the Firebase Android app with the exact applicationId/package name used by the APK and add its `google-services.json`.
2. Add Firebase Messaging SDK and the Google Services Gradle plugin.
3. Create the Android notification channel with ID `denge_updates` (Android 8+), label it “Denge Güncellemeleri”, and request Android 13+ `POST_NOTIFICATIONS` permission at runtime.
4. Implement `FirebaseMessagingService` to receive token refreshes. On first registration and every token refresh, POST `{ "fcmToken": "...", "appVersion": "..." }` to `/api/notifications/register` with the signed-in user's Supabase access token in `Authorization: Bearer ...`.
5. Handle notification taps with a PendingIntent that opens the Denge activity and routes to the supplied `url`.

The APK source is not in this web repository, so these Android steps cannot be completed by a Vercel deployment.

## 4. Send one release

POST to `/api/notifications/send` from a trusted server/admin environment:

```json
{
  "releaseId": "denge-1.2.0",
  "title": "Denge güncellendi",
  "body": "Yeni özellikler ve iyileştirmeler kullanıma hazır.",
  "url": "/"
}
```

Send `Authorization: Bearer <DENGE_RELEASE_ADMIN_TOKEN>` (or `x-denge-admin-token`). The same `releaseId` is processed only once. A duplicate request returns the saved status without sending again. A failed release can be retried with `"retryFailed": true` only when no device received the first attempt.

## Endpoints

- `GET /api/notifications/status` — checks server configuration without revealing values.
- `POST /api/notifications/register` — registers or unregisters an authenticated user's Android FCM token.
- `POST /api/notifications/send` — admin-only release broadcast with release-id de-duplication.

FCM uses the HTTP v1 API and a short-lived OAuth 2.0 access token minted from the service account.

# Denge release notifications

For every meaningful feature, UX improvement, bug fix, or new version that has actually been deployed, add one JSON file in this folder and push it to `main`.

Example filename: `2026-12-04-notification-center.json`

```json
{
  "release_id": "denge-notification-center-2026-12-04",
  "title": "Denge'ye yeni özellik eklendi",
  "body": "Bildirim Merkezi artık ödeme, bütçe, hedef ve güncelleme bildirimlerini tek yerde topluyor.",
  "url": "/"
}
```

Rules:
- Use a unique `release_id` containing only letters, numbers, dots, colons, or hyphens.
- Keep the title within 80 characters and the body within 240 characters.
- Use an internal path beginning with `/` for `url`.
- Create the file only after the feature or fix has passed its checks and is live in production. Do not announce a queued or failed deployment.
- The GitHub Actions workflow sends one Android push per release ID. The app also imports sent release announcements into the in-app Notification Center.

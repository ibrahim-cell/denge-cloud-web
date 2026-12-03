# Denge Cloud — Vite geçişi

## Yapı

- `index.html`: Vite HTML giriş noktası.
- `src/main.js`: uygulamanın modül giriş noktası; stilleri ve mevcut uygulama çalışma zamanını bağlar.
- `src/styles/app.css`: mevcut arayüz stilleri (işlev/renk davranışı değiştirilmeden ayrıştırıldı).
- `src/app/legacy-runtime.js`: mevcut finansal uygulama motorunun geçiş uyumluluğu katmanı. Veri modeli ve işlem hesaplama mantığı ilk aşamada aynen korunur.
- `public/`: WebView, PWA ve çalışma zamanının doğrudan URL ile kullandığı statik dosyalar. `cloud-config.js`, `cloud-sync.js`, `export-tools.js`, `service-worker.js` ve marka varlıkları burada kalır.

## Komutlar

- `npm install`
- `npm run dev`
- `npm run check`
- `npm run build`
- `npm run preview`

Üretim çıktısı `dist/` klasörüne yazılır. Vercel bu klasörü yayınlar.

## Uyumluluk korumaları

- Finansal veri anahtarı `denge-v3` değiştirilmez.
- Supabase / Cloud eşitleme köprüsü ve classic script yükleme sırası korunur.
- Android WebView'in beklediği `window.__dengeHandleWidgetAction`, `window.__dengeAndroidBiometricResult`, `window.__dengeAndroidNotificationPermissionResult` ve `AndroidBridge` entegrasyonları korunur.
- Service Worker aynı kök URL'den kaydedilir; üretilen Vite JS/CSS varlıkları ilk başarılı açılışta Service Worker tarafından dinamik olarak önbelleğe alınır.
- Android native projesinin web uygulaması kaynağı olarak uzaktaki Production URL'sini kullanma davranışı değiştirilmez.

## Sonraki refaktör

Ana finansal çalışma zamanı ilk geçişte tek uyumluluk modülünde tutulur. Build doğrulandıktan sonra hesaplar, işlemler, transferler, borç/alacak, raporlar ve ayarlar modülleri; paylaşılan veri/olay sözleşmeleri ve regresyon testleri eklenerek kademeli ayrıştırılmalıdır. Bu ilk geçişte işlevleri ayrı dosyalara taşımak için geniş ölçekli yeniden yazım yapılmaz.

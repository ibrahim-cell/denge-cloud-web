# Denge Cloud — Vite geçişi

## Yapı

- `index.html`: Vite HTML giriş noktası.
- `src/main.js`: uygulamanın modül giriş noktası; stilleri ve mevcut uygulama çalışma zamanını bağlar.
- `src/styles/app.css`: mevcut arayüz stilleri (işlev/renk davranışı değiştirilmeden ayrıştırıldı).
- `src/app/legacy-runtime.js`: uygulama arayüzü ve geçiş uyumluluğu. Sabit uygulama kabuğu, alt menü ve hızlı işlem düğmesi yeniden oluşturulmaz; her render'da yalnızca ana içerik alanı güncellenir.
- `src/app/finance-core.js`: tarihsel hesap bakiyesi, kredi limiti geçmişi ve borç/faiz hesapları için saf hesaplama fonksiyonları.
- `src/app/modal-accessibility.js`: dinamik pencerelerde erişilebilir dialog adları, başlangıç odağı ve Tab odak tuzağı.
- `public/`: WebView, PWA ve çalışma zamanının doğrudan URL ile kullandığı statik dosyalar. `cloud-config.js`, `cloud-sync.js`, `export-tools.js`, `service-worker.js` ve marka varlıkları burada kalır. `public/index.html` kullanılmaz; tek HTML giriş noktası kökteki `index.html` dosyasıdır.

## Komutlar

- `npm install`
- `npm run dev`
- `npm test` — finans hesaplama regresyon testleri
- `npm run check` — JavaScript sözdizimi ve testler
- `npm run build` — testleri geçmeden Vite üretim çıktısını oluşturmaz
- `npm run preview`

Üretim çıktısı `dist/` klasörüne yazılır. Vercel bu klasörü yayınlar.

## Uyumluluk korumaları

- Finansal veri anahtarı `denge-v3` değiştirilmez.
- Supabase / Cloud eşitleme köprüsü ve classic script yükleme sırası korunur.
- Android WebView'in beklediği `window.__dengeHandleWidgetAction`, `window.__dengeAndroidBiometricResult`, `window.__dengeAndroidNotificationPermissionResult` ve `AndroidBridge` entegrasyonları korunur.
- Service Worker aynı kök URL'den kaydedilir; üretilen Vite JS/CSS varlıkları ilk başarılı açılışta Service Worker tarafından dinamik olarak önbelleğe alınır.
- Android native projesinin web uygulaması kaynağı olarak uzaktaki Production URL'sini kullanma davranışı değiştirilmez.

## Tek HTML giriş noktası ve CI

`index.html` Vite'ın tek HTML girişidir. `public/` yalnızca doğrudan yayınlanacak statik varlıkları içerir; aynı uygulama HTML'inin ikinci kopyası tutulmaz. Pull request ve `main` güncellemelerinde `Verify Vite build and finance tests` iş akışı `npm run check` ve `npm run build` komutlarını çalıştırır.

## Sonraki refaktör

Ana finansal çalışma zamanı ilk geçişte tek uyumluluk modülünde tutulur. Build doğrulandıktan sonra hesaplar, işlemler, transferler, borç/alacak, raporlar ve ayarlar modülleri; paylaşılan veri/olay sözleşmeleri ve regresyon testleri eklenerek kademeli ayrıştırılmalıdır. Bu ilk geçişte işlevleri ayrı dosyalara taşımak için geniş ölçekli yeniden yazım yapılmaz.

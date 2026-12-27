# Denge Cloud — geliştirme ve yayın rehberi

## Teknoloji

- Vite 8
- Vanilla JavaScript ES modules
- CSS
- Supabase Auth + PostgREST (RLS korumalı istemci erişimi)
- Vercel Functions (bildirim uç noktaları)
- PWA Service Worker

## Yerel geliştirme

Node.js 22 ve npm kullan:

    npm install
    npm run dev

## Kontrol ve derleme

    npm run check
    npm run build
    npm run preview

npm run check tüm uygulama, public ve API JavaScript dosyalarında sözdizimi kontrolü yapar; ardından finans, mutabakat, hesap yaşam döngüsü ve veri güvenliği testlerini çalıştırır.

Üretim çıktısı dist/ klasörüdür. Vercel ayarları vercel.json içinde tanımlıdır.

## Kaynak yapısı

- index.html: tek HTML giriş noktası.
- src/main.js: stil ve uygulama modüllerini başlatır.
- src/app/legacy-runtime.js: mevcut uygulama arayüzü ve geriye dönük veri uyumluluğu.
- src/app/finance-core.js: hesap bakiyesi, tarihli bakiye, kredi kartı, kredi anaparası ve YS bakiye hesaplamaları.
- src/app/reconciliation-core.js: YS mutabakat sınıflandırması, satır özeti ve kapatma koşulları.
- src/app/data-safety.js: JSON yedeği, geri yükleme doğrulaması, çevrimdışı kayıt kuyruğu ve bulut çakışması.
- src/app/account-lifecycle.js: hesap kapatma ve yeni işlem uygunluğu.
- src/app/modal-accessibility.js ve keyboard-viewport.js: modal erişilebilirliği ve mobil klavye görünümü.
- src/styles/: uygulamanın tek kaynak CSS dosyaları.
- public/cloud-config.js: tarayıcı için public Supabase URL ve publishable/anon key.
- public/cloud-sync.js: oturum, cihaz yerel verisi, bulut eşitleme ve çakışma çözümü.
- public/export-tools.js: Excel/CSV raporları ve dosya indirme araçları.
- public/service-worker.js: PWA önbelleği ve push bildirimleri.
- public/site.webmanifest ve public/assets/brand/: PWA manifesti ve dağıtılan marka varlıkları.
- api/notifications/: Vercel bildirim API uç noktaları.
- supabase/migrations/: geçmişi korunan SQL şema değişiklikleri.
- tests/: finans ve veri bütünlüğü regresyon testleri.

## Veri güvenliği kuralları

1. Bakiye tek kaynak olarak açılış bakiyesi ve işlem defterinden hesaplanır.
2. Transfer tek kayıtla hem kaynak hem hedef hesabı etkiler.
3. YS Nakit, YS Cüzdan ve Ana Nakit birbirine karıştırılmaz.
4. Mutabakat başlangıç bakiyesi önceki işlemlere ikinci kez eklenmez.
5. Hesap kapatma eski işlemleri ve borç kayıtlarını silmez.
6. Yedek dışa aktarma, PIN ve oturum sırlarını içermez.
7. Senkronizasyon yalnızca açık silme tombstone kayıtlarına göre silme uygular; eksik/eski cihaz anlık görüntüsü otomatik toplu silme sebebi değildir.

## Yayın

main dalına gönderilen değişiklikler Vercel üretim dağıtımını tetikler. Bu projede ayrıca preview dağıtımı oluşturulmaz. Veritabanı migration'ları frontend kod yayını sırasında kendiliğinden çalıştırılmaz.

Supabase istemci ayarlarında yalnızca public publishable/anon key kullanılmalıdır. Service-role/secret anahtarlar yalnızca sunucu ortamında tutulur.

# Denge Cloud — Vercel yayın ayarları

Bu depo Vite kullanır. Vercel proje ayarları:

- Framework Preset: Other
- Root Directory: repository root
- Build Command: npm run build
- Output Directory: dist
- Install Command: npm install
- Node.js: 22.x

Aynı ayarlar vercel.json içinde tanımlıdır. HTML giriş noktası yalnızca kökteki index.html; dağıtılan dosyalar Vite tarafından dist/ altına hazırlanır.

## Supabase istemci yapılandırması

public/cloud-config.js yalnızca Project URL ve tarayıcıda kullanılabilen publishable/anon key değerlerini içerir. Service-role key, veritabanı parolası veya başka bir sunucu sırrı buraya konulmamalıdır.

## Yayın güvenliği

Frontend yayını Supabase verilerini temizlemez veya migration çalıştırmaz. Şema değişikliği gerekiyorsa ayrıca incelenmiş ve sürümlenmiş bir migration olarak uygulanır. Kullanıcılar, hesaplar, işlemler, bulut anlık görüntüleri ve migration geçmişi rutin kod yayınının dışında tutulur.

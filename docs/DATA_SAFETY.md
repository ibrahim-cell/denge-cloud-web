# Denge Veri Güvenliği (Aşama 3)

Bu modül, yedekleme/geri yükleme doğrulaması, bulut çakışmalarının üç yönlü çözümü, silme tombstone'ları ve çevrimdışı kayıt kuyruğu için saf yardımcı fonksiyonlar sağlar. DOM veya `localStorage` bağımlılığı yoktur.

## Yedek ve geri yükleme

- `createBackupPayload(data, meta)`: Denge yedeği üretir; PIN, güvenlik ayarları ve profil fotoğrafı dışa aktarılmaz. Migration meta verisi de çıkarılır.
- `validateBackupPayload(raw)`: JSON, Denge ve Fix Finans yedek biçimlerini doğrular.
- `sanitizeBackupData(payload)`: Eski Fix Finans kayıtlarını dönüştürür, hesap/işlem alanlarını normalize eder.
- `analyzeRestoreIntegrity(data)`: Yetim transferleri, eksik hesap bağlantılarını ve bulunamayan borç kayıtlarını raporlar.

Geri yükleme akışı, yedek doğrulamasından sonra ilişki analizini çalıştırır. Sorunlar raporlanır; yedek verisi otomatik olarak sessizce silinmez.

## Bulut çakışması

- `mergeValue(base, local, remote)`: Üç yönlü alan ve kayıt birleştirmesi yapar.
- `resolveCloudConflict(base, local, remote)`: Birleşim sonrasında tombstone metadata'sını birleştirir ve silinen kayıtları sonuçtan çıkarır.

İki cihazın farklı yeni kayıtları korunur. Aynı kaydın farklı alanlardaki değişiklikleri birleştirilir; çakışan skaler alanlarda yerel değer tercih edilir. Silme tombstone'u, diğer cihazdaki düzenlemeye karşı kazanır.

## Silme ve düzenleme bütünlüğü

- `markDeleted(data, collection, id)`: Kaydı tombstone olarak işaretler.
- `planAccountDeletion(data, accountName)` ve `applyAccountDeletion(...)`: Hesaba bağlı işlemleri planlar ve siler; varsayılan olarak `type: "debt"` işlemlerini korur. Transfer kaydı tombstone olarak kaldırılır.
- `validateTransactionEdit(before, after, accountNames)`: Transfer tutarı/hesap çiftini doğrular ve mevcut borç işlemindeki `debtId` bağlantısının değiştirilmesini engeller.

## Çevrimdışı kuyruk

- `createOfflineQueue()`: Yerel kuyruk oluşturur; `flush(true, pushFn)` çevrimiçi olduğunda sıradaki kayıtları gönderir.
- `offlineSaveScenario(...)`: Yerel değişikliği her durumda üretir; çevrimdışıyken kuyruğa ekler, çevrimiçiyken uzak depoya senkronlar.

Bu kuyruk modülü saf bir yardımcı/senaryo katmanıdır. Uygulamanın gerçek kalıcı yerel depolaması ve bulut bağlantısının yaşam döngüsü çağıran katman tarafından yönetilir.

## Test

`npm test` komutu Node.js test runner ile `tests/**/*.test.js` senaryolarını çalıştırır. Veri güvenliği paketi yedek round-trip, bozuk JSON, orphan ilişkiler, alan birleştirme, tombstone önceliği, hesap silme, borç bağlantısı kilidi ve çevrimdışı flush davranışlarını kapsar.

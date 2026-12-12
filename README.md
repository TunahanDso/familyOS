# İkimiz

Türkçe kişisel ve ortak takvim. Google hesabıyla giriş yapılır. Yeni planlar kişisel alana kaydedilir. Ortak alana katılanlar yalnızca açıkça paylaşılan planları görebilir. Her planı kendi yazarı düzenler. Ortak alan kapatıldığında, kayıtlar yazarlarının takviminde kalır.

Gün, hafta, ay ve görev görünümleri dersler, sınavlar, ödevler, görevler ve ortak planlar için kullanılabilir. Haftalık tekrarlar başlangıç ve bitiş tarihleri arasında gösterilir. Tekrarlanan plan silindiğinde veya düzenlendiğinde işlem tüm seriye uygulanır.

## Yerel geliştirme ve test

Node.js 22.12 veya üzeri ve Firestore Emulator için JDK 21 gerekir.

1. `npm ci` ile bağımlılıkları kur.
2. `.env.example` dosyasını `.env.local` olarak kopyala.
3. Bir terminalde `npx firebase emulators:start --only auth,firestore --project demo-familyos` komutunu çalıştır.
4. Başka bir terminalde `npm run dev` komutunu çalıştır.
5. `npm test` takvim testlerini, `npm run test:rules` erişim kuralları testlerini çalıştırır. Kuralları test ederken aynı porttaki geliştirme emülatörünü durdur.

## Firebase Hosting

Proje `familyos-6a0dc`, hedef [Firebase Hosting](https://familyos-6a0dc.web.app). Uygulama web yapılandırmasını Firebase Hosting'in `/__/firebase/init.json` adresinden alır. Firebase Console üzerinden web uygulaması kaydedilir ve Authentication bölümünde Google sağlayıcısı etkinleştirilir.

`npx firebase login` ile oturum aç. `npm run build` sonrasında `npx firebase deploy --only firestore:rules,hosting --project familyos-6a0dc` ile yayınla. Bu kurulum Firebase Spark üzerinde statik Hosting, Authentication ve Firestore kullanır.

## PWA kurulumu

- **iOS Safari** · Paylaş → Ana Ekrana Ekle
- **Android Chrome** · Menü → Uygulamayı yükle
- **Windows Edge veya Chrome** · Adres çubuğundaki uygulama kurma simgesi veya tarayıcı menüsü

Çevrimdışı önbellek uygulamanın arayüz dosyalarını içerir. Google oturumu ve takvim verileri bağlantı gerektirir.

## Cloudflare geçişi

Cloudflare Worker ve SQLite Durable Object, Firebase Authentication ve Firestore ile değiştirildi. Eski oturum anahtarları Cloudflare sürümüne aittir. Eski kurulumda kullanıcı verisi varsa her kullanıcı kendi hesabında **Planlarımı JSON indir** ile yedek alabilir. Mevcut SQLite kayıtlarının veya eski hesapların otomatik aktarımı bu sürümün parçası değildir.

## Yaşam alanları

Ana sayfa kişisel ve ortak planları, dersleri, önemli günleri ve son anıları gösterir. Akademi, Kariyer ve Etkinlikler sekmelerindeki ekleme düğmeleri ilgili kategoriyi seçer. Ders başlığına göre detay listesi açılır. Biz bölümünden isimleri ve ilişkinin başlangıç tarihini düzenleyebilirsiniz.

Anılar bölümünde JPEG olarak küçültülen fotoğraflar Firestore'da sahibine özel tutulur. Fotoğrafı açarak etkin ortak alanla paylaşabilirsiniz. Üretim paketine fotoğraf eklenmez. Açık uygulamada süreli hatırlatıcılar çalışır. Kapalı uygulamada hatırlatılmak için kayıt ayrıntılarından ICS dosyasını cihaz takvimine aktarabilirsiniz. Hatırlatıcının çalışması cihazdaki takvim ve bildirim izinlerine bağlıdır.

Yerel kontrol için `npm run lint`, `npm test`, `npm run test:rules` ve `npm run build` komutlarını kullanın. Mevcut JavaScript modülleri korunmuştur.

## Plan içe aktarma
Ayarlar → Planları JSON içe aktar. 1–50 plan içeren JSON dosyası seçilir, önizleme onaylanır ve kayıtlar yalnızca oturum açan hesabın kişisel takvimine eklenir. Dosyadaki kimlik ve paylaşım alanları kullanılmaz; aynı kategori, başlık, tarih ve başlangıç saatindeki mevcut planlar atlanır. Ortak paylaşım, kayıt sahibinin daha sonra seçebileceği ayrı bir işlemdir.

## Kişisel transkript
Akademi → Kişisel transkript ve AGNO. `familyos.transcript` sürüm 1 JSON belgesi içe aktarılır. Dönemler, tüm ders denemeleri, resmî AGNO ve kredi, hesaplanan AKTS gösterilir. Belge sadece hesap sahibinin `transcripts/{uid}` kaydında saklanır; ortak alana açılmaz. Kimlik, barkod ve öğrenci numarası saklanmaz. Canlıya geçişte hem Hosting hem Firestore kuralları yayınlanmalıdır.

# FamilyOS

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

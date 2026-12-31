# Omuz Omuza

**▶ Oyna: <https://alpinizim-eng.github.io/omuz-omuza/>**

2-4 kişilik 2D co-op bulmaca platform oyunu. Domates, havuç, patlıcan ve mısır; anahtarı al,
kapıyı aç, herkes çıkışa ulaşsın. Herkes kendi bilgisayarındayken online oynanır; üyelik ve
kurulum gerekmez. İstenirse aynı ekranda da oynanabilir.

12 bölüm var; her biri 2, 3 ve 4 kişiye göre değişir ve hiçbiri tek kişiyle geçilemez. Ayrıca bir
**Sonsuz Mod** ve bir **Savaş Modu** var.

![Ana menü](docs/ekran/ana-menu.png)

| | |
| --- | --- |
| ![Dört karakter kule kurup rafa uzanıyor](docs/ekran/kule.png) | ![Online oyunda dört oyuncu asansörde, emojileriyle](docs/ekran/online.png) |
| **Kule:** Omuza bas, rafa uzan. | **Online:** İsimler, ping ve hızlı emojiler. |
| ![Dev Rende takımı kovalıyor](docs/ekran/sonsuz.png) | ![Basılan zeminler çöküyor](docs/ekran/savas.png) |
| **Sonsuz Mod:** Dev Rende'den kaç. | **Savaş Modu:** Çürük Zemin'de son kalan kazanır. |

![Bölüm sonunda süre, ölümler ve unvanlar](docs/ekran/sonuc.png)

## Online oynamak

1. [Oyunu aç](https://alpinizim-eng.github.io/omuz-omuza/), **Online Oyna**'ya gir, adını yaz,
   **Oda Kur**'a bas.
2. **Linki Kopyala** ile çıkan linki arkadaşlarına gönder. Linke tıklayan doğrudan odaya girer;
   **Online Oyna** ekranında 4 harfli kodu yazarak da girilebilir.
3. Oda sahibi isterse **Değiştir** ile bölüm seçer; herkes **Hazırım** deyince oyunu başlatır.

- Oyunu oda sahibinin bilgisayarı yürütür. Sekmesi arka plana geçse de oyun sürer, ama sekme
  kapanırsa ya da bilgisayar uyursa oda kapanır. Odayı bağlantısı en iyi olan kursun.
- `1`-`4` tuşları ya da alttaki düğmeler, başının üstünde emoji çıkarır.
- Oda sahibi `Esc` ile menüyü açınca oyun herkes için durur.
- Kopan oyuncu sayfayı yenileyerek ya da aynı link/kodla yerine döner. Dönmeyecekse oda sahibi
  `Esc` ile lobiye dönüp eksik kadroyla devam edebilir.
- Bağlantı kurulamazsa ekranda nedeni ve ne yapılacağı yazar.

## Kontroller

**Online:** Herkes kendi karakterini `A` / `D` / `W` ile, ok tuşlarıyla ya da gamepad ile oynatır.

**Aynı ekranda:**

| Oyuncu   | Sol             | Sağ             | Zıpla              |
| -------- | --------------- | --------------- | ------------------ |
| 1. Domates | `A`             | `D`             | `W`                |
| 2. Havuç | `←`             | `→`             | `↑`                |
| 3. Patlıcan | `J`             | `L`             | `I`                |
| 4. Mısır | Sol çubuk / yön | Sol çubuk / yön | `A` (Xbox) / `✕` (PlayStation) |

| Tuş             | İş                                       |
| --------------- | ---------------------------------------- |
| `2` / `3` / `4` | Oyuncu sayısını seçer (aynı ekranda)      |
| `R`             | Bölümü baştan başlatır (online'da oda sahibi) |
| `N`             | Sonraki bölüme geçer (online'da oda sahibi) |
| `Esc`           | Duraklatma menüsü ve ayarlar             |
| `1`-`4`         | Emoji (online'da)                        |

Açık çıkış kapısının önünde zıplama tuşu kapıdan sokar; yeniden basınca geri çıkarır.

- Tarayıcı gamepad'i ancak üzerindeki bir tuşa basınca görür.
- Tuşlar harfe değil fiziksel konuma göre çalışır; tablo Q klavye içindir. F klavyede aynı
  yerdeki tuşlara bas.
- Bazı klavyeler aynı anda çok sayıda tuşu algılamaz. Üç kişi tek klavyede oynarken tuş
  kaçıyorsa sebebi büyük olasılıkla budur.

## Mekanikler

- **Omuz:** Oyuncular birbirinin içinden geçemez ama omuzlarına basabilir. Alttaki koşarsa
  üstündekini taşır, zıplarsa kaldırır. Tek başına 2, omuzdan 3 karo çıkılır.
- **Ağır blok:** Üstündeki sayı kadar oyuncu aynı anda, okun gösterdiği yöne iterse kayar. Arka arkaya dizilip
  birbirini itenler de sayılır. Boşluğa düşerse başlangıç yerine döner.
- **Düğmeler:** Düz olan yalnızca üstünde biri (ya da bir blok) varken basılıdır, kilit halkalı
  olan bir kez basılınca öyle kalır, kadranlı olan bırakıldıktan sonra birkaç saniye dayanır. Aynı renkteki kapıyı ya da platformu çalıştırırlar.
- **Hareketli platform ve asansör:** Asansör, üstündeki sayı kadar oyuncu binince çalışır;
  omuzda duranlar da sayılır.
- **Anahtar:** Dokunan alır. Taşıyana başka bir oyuncu değince ona geçer. Kapıya götürülünce açar.
- **Diken ve boşluk:** Biri ölünce bölüm bir saniyeden kısa sürede herkes için baştan başlar.
- **Çıkış:** Herkes kapıdan girince bölüm biter; süre, ölümler ve unvanlar görünür. Zıplayan
  herkesi sıradaki bölüme geçirir.

Blok ve asansörlerde istenen sayı, oyundaki kişi sayısını aşamaz: 2 kişi oynarken 4 kişilik
asansör 2 kişiyle çalışır.

## Bölümler

| Bölüm | Ne ister |
| ----- | -------- |
| 1. Omuz Ver | Kule |
| 2. Ağır Abi | Ağır blok |
| 3. Basılı Tut | Düğme ve kapı |
| 4. Kapı Stoperi | Blok + düğme |
| 5. Börek Tartısı | Asansör + kule |
| 6. Köprücüler | Düğme + hareketli platform |
| 7. Duvarın Ardı | Kule + düğme |
| 8. Dikenlere Yorgan | Blok + diken |
| 9. Nefes Nefese | Süreli düğmeler, aynı anda koşu |
| 10. Uzaktan Kumanda | Birbirinin platformunu yönetme |
| 11. Karanlık Kat | Süreli kapı, asansör, hareketli platform |
| 12. Omuz Omuza | Hepsi art arda |

Oyuncu sayısı arttıkça bloklar ağırlaşır, düğmeler çoğalır, duvarlar yükselir. Her bölümde bir
de sürpriz var. Bütün bölümler baştan açıktır; bitirilenler ve en iyi süreler, oyuncu sayısına
göre ayrı ayrı, herkesin kendi tarayıcısında saklanır.

## Modlar

Ana menüden, bölüm seçme ekranından ya da lobideki **Değiştir** düğmesinden seçilir; ikisi de hem
online hem aynı ekranda oynanır.

- **Sonsuz Mod:** Rastgele birleşen parçalardan kurulan parkurda Dev Rende'den kaçarsınız. Herkes
  varış takına ulaşınca yeni etap başlar ve rende hızlanır. Takımın 3 ortak canı vardır; biri
  ölünce etap baştan başlar, her 4 etapta bir can geri gelir. Mesafe en geride kalana göre sayılır,
  rekor oyuncu sayısına göre ayrı saklanır.
- **Savaş Modu:** Herkes tek başına. 3 tur kazanan maçı alır.
  - *Anahtar Kapmaca:* anahtarı toplam 10 saniye taşı; değen elinden alır.
  - *Çürük Zemin:* bastığın yer çöker, son kalan kazanır.
  - *Damla Avı:* 8 damlayı ilk toplayan kazanır.

## Bölüm yapmak

Bölümler `src/sim/levels/data/` içindeki JSON dosyalarıdır: ad, ipucu, sürpriz, metin haritası ve
haritadaki harflerin anlamı (`legend`). İşaretler ve nesne türleri `src/sim/level.ts` içinde
açıklanır; hatalı dosya anlaşılır bir hata verir.

- Oyuncu sayısına göre değişen değer: `"players": { "2": 2, "3": 3, "4": 4 }`
- Yalnızca bazı sayılarda var olan nesne ya da karo: `"only": [3, 4]`

Yeni bölümü `src/sim/levels/index.ts` listesine ekle, çözüm planını `tests/recorder/plans.ts`
içine yaz ve `npm run record` ile kaydını üret. Testler kaydı oynatıp bölümün 2, 3 ve 4 kişiyle
bitirildiğini, ayrıca tek kişiyle geçilemediğini denetler.

Sonsuz Mod parçaları `src/sim/levels/pieces/`, savaş arenaları `src/sim/levels/arenas/` içindedir.
Parça düz zeminde başlayıp bitmelidir; `src/sim/modes/endless.ts` listesine eklenir. İş birliği
isteyen yeni parçanın çözüm planı `tests/recorder/pieces.ts` içine yazılıp kaydı
`PARCA=parca-adi npm run record` ile üretilir.

## Kurulum (geliştiriciler için)

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir.

```sh
npm install
npm run dev
```

Terminalde yazan adresi (genelde <http://localhost:5173>) tarayıcıda aç.

## Komutlar

| Komut               | İş                                        |
| ------------------- | ----------------------------------------- |
| `npm run dev`       | Geliştirme sunucusu                       |
| `npm test`          | Tarayıcısız bütün testler (yaklaşık bir dakika) |
| `npm run record`    | Bölüm çözümlerini yeniden arayıp kaydeder; bazıları için `BOLUM=3,7 npm run record` |
| `npm run test:e2e`  | Gerçek tarayıcı sekmeleriyle online testler |
| `npm run build`     | Tip denetimi ve `dist/` içine derleme     |
| `npm run preview`   | Derlenen sürümü yerelde açar              |

## Kod düzeni

| Klasör        | Görev                                                                    |
| ------------- | ------------------------------------------------------------------------ |
| `src/sim/`    | Oyun mantığı ve fizik. Tarayıcıdan bağımsız, deterministik, 60 tick/sn.  |
| `src/engine/` | Gerçek zamanı sabit adımlara çeviren döngü                               |
| `src/input/`  | Klavye ve gamepad                                                        |
| `src/net/`    | Oda, girdi/durum paketleri, tahmin ve PeerJS bağlantısı                  |
| `src/app/`    | Menü, lobi ve oyun arasındaki akış                                       |
| `src/ui/`     | Menü ekranları                                                           |
| `src/render/` | Canvas çizimi, animasyon, parçacıklar, kamera                            |
| `src/audio/`  | Web Audio ile üretilen efektler ve müzik; ses dosyası yoktur             |
| `tests/`      | Vitest testleri; online'ı sahte ağ ve sanal saatle de dener              |
| `e2e/`        | Playwright testleri: ayrı sekmeler, gerçek WebRTC                        |

Fizik değerleri (hız, zıplama, coyote time, jump buffer) `src/sim/constants.ts` içindedir.

## Online altyapı

Oyuncular WebRTC ile doğrudan birbirine bağlanır. Oda kodlarını eşleştirmek için PeerJS'in
ücretsiz sunucusu, bilgisayarların birbirini bulması için herkese açık STUN sunucuları kullanılır.
Oyun verisi bu sunuculardan geçmez.

**TURN eklemek:** Bazı ağlar (okul, iş, kimi mobil hatlar) doğrudan bağlantıya izin vermez. Bunun
çözümü trafiği aktaran bir TURN sunucusudur. Bir TURN hizmeti edinince şu değerleri ver:

| Ortam değişkeni        | GitHub Actions değişkeni | Örnek                              |
| ---------------------- | ------------------------ | ---------------------------------- |
| `VITE_TURN_URL`        | `TURN_URL`               | `turn:turn.ornek.com:3478`         |
| `VITE_TURN_USERNAME`   | `TURN_USERNAME`          | `omuz`                             |
| `VITE_TURN_CREDENTIAL` | `TURN_CREDENTIAL`        | `parola`                           |

Yerelde `.env.example` dosyasını `.env.local` adıyla kopyala. Bu değerler oyunun koduna yazılır ve
**herkes görebilir**; kotası sınırlı, yalnızca bu oyuna ait bir hesap kullan. Aynı dosyada kendi
PeerJS sunucunu kullanmanın ayarları da var.

**Kötü ağı denemek:** Adrese `?gecikme=150&dalgalanma=30&kayip=10` ekle (davet linkinde `&` ile).
O sekmeye gelen trafik geciktirilir ve bir kısmı atılır.

## Yayınlama

`main`'e gönderilen her değişiklikte `.github/workflows/deploy.yml` testleri çalıştırır; hepsi
geçerse oyunu GitHub Pages'e yayınlar. Hangi sürümün açık olduğu oyunda **Ayarlar**'ın altında yazar
(yayınlanan commit).

## Bilinen sınırlar

- Klavye ya da gamepad gerekir; telefonda dokunarak oynanamaz.
- Oyunu oda sahibi yürütür: sekmesi kapanırsa ya da bilgisayarı uyursa oda kapanır.
- Doğrudan bağlantıya izin vermeyen ağlarda (bazı okul, iş ve mobil hatlar) TURN sunucusu gerekir.
- 9. bölümde kapının dışında kalan olursa bölüm baştan başlatılmalıdır (`R`).
- Aynı ekranda yalnızca bir gamepad kullanılır ve o hep 4. oyuncudur.

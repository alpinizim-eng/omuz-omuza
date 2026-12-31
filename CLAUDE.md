# Omuz Omuza

2-4 kişilik 2D co-op bulmaca platform oyunu. Asıl oynanış biçimi uzaktan, herkes kendi
bilgisayarındayken **online**. Amaç: anahtarı al, kapıyı aç, herkes çıkışa ulaşsın.

## Kurallar (her zaman uygula)

- Kullanıcıya soru sorma, onay bekleme. Belirsizlikte makul kararı ver ve sonunda kısaca bildir.
- Her adımın sonunda testleri ve build'i çalıştır, hataları düzelt, commit at ve push et.
  `main`'e push edemiyorsan branch'e push edip PR aç.
- Force push yapma, depodaki ilgisiz dosyaları silme, gizli anahtar commit'leme.
- Karakterler, bölümler, çizimler ve sesler özgün olsun. Başka oyunlardan içerik kopyalama.
- Oyun metinleri Türkçe olsun.
- Online eklendikten sonra yapılan her şey online modda da çalışsın ve test edilsin.

## Teknoloji

TypeScript, Vite, HTML Canvas, Vitest. Oyun motoru kullanma.

## Komutlar

- `npm run dev`: geliştirme sunucusu
- `npm test`: ekransız testler
- `npm run test:e2e`: gerçek tarayıcı sekmeleriyle online testler (Playwright)
- `npm run build`: tip denetimi + üretim derlemesi

## Mimari

- `src/sim/`: oyun mantığı. DOM, canvas, girdi aygıtı, saat ve `Math.random` kullanmaz; yalnızca
  `src/sim` içinden import eder. `tsconfig.sim.json` bu klasörü DOM tipleri olmadan denetler.
  - `stepWorld(level, state, inputs)` dünyayı tam bir tick (1/60 sn) ilerletir ve deterministiktir:
    aynı başlangıç + aynı girdiler = aynı sonuç. Online bunun üzerine kurulacak, bozma.
  - `WorldState` düz JSON verisidir (sınıf, fonksiyon, `undefined` yok).
  - Girdi "tuş şu an basılı mı" bilgisidir; basma anını simülasyon kendisi bulur.
  - Süreler saniye değil tick cinsindendir.
  - `level.ts` harita metnini okur, `state.ts` değişen durumu tanımlar, `motion.ts` taşıma/itme/
    düşme fiziğidir, `mechanisms.ts` platform, düğme, kapı, blok, anahtar, çıkış ve tehlikelerdir,
    `world.ts` bir tick'in sırasını kurar, `game.ts` bölümler arası geçişi yapar.
  - Oyuncu, blok ve platformlar ortak "gövde"dir; `standingOn` gövde numarasıdır. Hiçbir gövde
    başka bir gövdenin içine giremez: sıkışan şey ezilmez, iten bekler. Yeni mekanik bunu korusun.
- `src/engine/`: gerçek zamanı sabit adımlara çeviren döngü.
- `src/input/`: klavye/gamepad → `PlayerInput`.
- `src/render/`: durumu çizer, asla değiştirmez. Kamera (`camera.ts`) DOM'suzdur, testlidir.
- `src/net/`: online oyun. Taşıma yöntemini yalnızca `peer.ts` bilir; gerisi `Link` ile konuşur.
  - Oda sahibi (`host.ts`) oyunu hesaplayan tek yerdir. Misafir (`client.ts`) girdisini yollar,
    gelen durumun üstüne kendi onaylanmamış girdilerini yeniden oynatır (`prediction.ts`).
  - `WorldState`'e alan eklenince `codec.ts` de güncellenir; gidiş-dönüş testi unutulanı yakalar.
    Mesaj biçimi değişince `PROTOCOL_VERSION` artırılır. Yeni hareketli nesne `movingParts`'a eklenir.
  - `tick` hiç geri gitmez; bölüm değiştirmek için `goToLevel` kullanılır.
- `src/app/`: ekranlar arası akış; `Session` aynı ekran, oda sahibi ve misafiri tek biçimde sunar.
- `src/ui/`: DOM ekranları. Oyunculardan gelen metin asla HTML olarak yorumlanmaz.
- `src/main.ts`: parçaları birleştirir.

## Testler

- Her mekaniğin ekransız testi vardır (`tests/mechanics.test.ts`).
- `tests/playthrough.test.ts` her bölümü yalnızca tuşlara basan bir botla bitirir: aynı ekranda
  2, 3 ve 4 oyuncuyla; online'da 150 ms tek yön gecikme ve %10 kayıpla 2 ve 4 oyuncuyla. Yeni bölüm eklenince buraya da çözümünü ekle.
- `tests/online.test.ts` oda mantığını sanal saat ve sahte ağla, `e2e/` gerçek WebRTC ile dener.

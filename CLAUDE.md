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
- `npm run record`: çözüm kayıtlarını yeniden üretir (`BOLUM=3,7` ya da `PARCA=kapi,omuz` ile bazıları)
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
- `src/sim/levels/data/*.json`: bölümler. `levelFor(index, oyuncuSayısı)` ile kurulur; aynı bölüm
  2, 3 ve 4 kişide farklıdır (`only`, `players: {"2":…}`). Yayınlanmış `id` değiştirilmez.
  - Bölümlerde ağır bloklar `onlyRight`tır; sola, duvara dayanıp bölümü kilitleyemesin.
  - Her bölümün kendine ait bir `surprise`ı vardır. Yalnızca `world.surprise` sayacından türer;
    çizimi `src/render/surprises.ts` içindedir.
- `src/sim/modes/`: `GameState.mode` bölüm (`story`), `endless` ya da `battle` olabilir. Koşu ve maç
  durumu `run` / `match` içindedir; ikisi de tohumdan kurulduğu için ağdan yalnızca tohum gider.
  - Sonsuz Mod parçaları (`levels/pieces/*.json`) düz zeminde başlar ve biter ki her sırayla
    birleşebilsin. Her parça, rendenin en yüksek hızında üç kez art arda geçilebilmelidir.
  - Savaş arenaları (`levels/arenas/*.json`) simetriktir. Kurallar `versus.ts` içindedir.
- `src/engine/`: gerçek zamanı sabit adımlara çeviren döngü.
- `src/input/`: klavye/gamepad → `PlayerInput`.
- `src/render/`: durumu çizer, asla değiştirmez.
  - `captions.ts` ekrandaki yazıları ve sonuç panelini oyunun durumundan türetir; çizim içermez.
  - `view.ts` son iki anı, kamerayı ve yalnızca görüntüye ait durumu (animasyon, parçacık,
    sarsıntı, geçiş) tutar. `events.ts` ardışık iki durumu karşılaştırıp olayları çıkarır; ses ve
    efektler yalnızca bunlardan beslenir, simülasyon olay üretmez.
  - Çizgi dili `ink.ts`tedir: mürekkep kontur, düz renk, sağ altta tek sert gölge. Yeni nesne
    `slab`, `paint`, `toon` ve `inkText` ile çizilir; geçişli renk kullanılmaz. Arka plan turkuazdır,
    karakterlerin dört rengi arkada kullanılmaz.
  - Karakterler: `rig.ts` duruşu ve yüzü (kişilik dahil) verir, `animator.ts` dünyanın durumundan
    hareketi seçip yaylanma, geçiş ve geciken yaprakları ekler, `characters.ts` çizer. Yeni animasyon
    yeni bir `Action`dır. Kural: her karakter siluetinden de tanınmalı.
  - Omza basan, alttakinin çizilen tepesine oturur (`Character.crown`, `Animator.rise`). Gövde boyu
    değişirse `crown` da değişir; kule testi aradaki boşluğu denetler.
  - Hiç değişmeyen çizim `bake` ile bir kez çizilir (gökyüzü, tepeler, gövde, ayakkabı); zemin
    `terrain.ts` içinde bölüm başına bir kez yola çevrilir. Emoji ve ikonlar kodla çizilir.
- `src/audio/`: bütün sesler Web Audio ile üretilir, ses dosyası eklenmez. `sounds.ts` ve
  `music.ts` yalnızca veri verir, `synth.ts` çalar.
- `src/net/`: online oyun. Taşıma yöntemini yalnızca `peer.ts` bilir; gerisi `Link` ile konuşur.
  - Oda sahibi (`host.ts`) oyunu hesaplayan tek yerdir. Misafir (`client.ts`) girdisini yollar,
    gelen durumun üstüne kendi onaylanmamış girdilerini yeniden oynatır (`prediction.ts`).
  - `WorldState`'e alan eklenince `codec.ts` de güncellenir; gidiş-dönüş testi unutulanı yakalar.
    Mesaj biçimi değişince `PROTOCOL_VERSION` artırılır. Yeni hareketli nesne `movingParts`'a eklenir.
  - `tick` hiç geri gitmez; bölüm değiştirmek için `goToLevel` kullanılır.
- `src/app/`: ekranlar arası akış; `Session` aynı ekran, oda sahibi ve misafiri tek biçimde sunar.
  Depolamaya yalnızca `storage.ts` üzerinden erişilir; tarayıcı engellerse oyun yine açılır.
- `src/ui/`: DOM ekranları. Oyunculardan gelen metin asla HTML olarak yorumlanmaz.
- `src/main.ts`: parçaları birleştirir.

## Testler

- `tests/presentation.test.ts` olay, animasyon, unvan, ses verisi ve ayarları denetler. Görsel
  değişiklikten sonra oyun tarayıcıda açılıp ekran görüntüsüyle de kontrol edilir.
- Her mekaniğin ekransız testi vardır (`tests/mechanics.test.ts`).
- `tests/levels.test.ts` her bölümün 2, 3 ve 4 kişilik kayıtlı çözümünü (`tests/recordings/`)
  aynı ekranda ve online'da oynatır. Bölüm ya da fizik değişince `npm run record` ile kayıtlar
  yenilenir; çözüm bulunamıyorsa kayıt değil bölüm düzeltilir.
- `tests/endless.test.ts` parkur parçalarının kayıtlı çözümlerini (`tests/recordings/stages/`),
  `tests/battle.test.ts` mini oyunları ve maçı denetler; ikisi de online'ı kapsar.
- `tests/solo*.test.ts` tek kişinin ulaşabileceği bütün durumları tarar; kapı açılabiliyorsa düşer.
- `tests/playthrough.test.ts` kötü ağda (150 ms, %10 kayıp) kendi ekranına bakan botlarla oynar.
- `tests/online.test.ts` oda mantığını sanal saat ve sahte ağla, `e2e/` gerçek WebRTC ile dener.

## Yayın

`main`'e her push, testler geçerse <https://alpinizim-eng.github.io/omuz-omuza/> adresine yayınlanır.
Yayınlanan commit oyunda Ayarlar'ın altında yazar (`VITE_BUILD`). Görünüm belirgin değişince
`docs/ekran/` görselleri de yenilenir.

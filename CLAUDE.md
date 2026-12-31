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
- `npm test`: testler
- `npm run build`: tip denetimi + üretim derlemesi

## Mimari

- `src/sim/`: oyun mantığı. DOM, canvas, girdi aygıtı, saat ve `Math.random` kullanmaz; yalnızca
  `src/sim` içinden import eder. `tsconfig.sim.json` bu klasörü DOM tipleri olmadan denetler.
  - `stepWorld(level, state, inputs)` dünyayı tam bir tick (1/60 sn) ilerletir ve deterministiktir:
    aynı başlangıç + aynı girdiler = aynı sonuç. Online bunun üzerine kurulacak, bozma.
  - `WorldState` düz JSON verisidir (sınıf, fonksiyon, `undefined` yok).
  - Girdi "tuş şu an basılı mı" bilgisidir; basma anını simülasyon kendisi bulur.
  - Süreler saniye değil tick cinsindendir.
- `src/engine/`: gerçek zamanı sabit adımlara çeviren döngü.
- `src/input/`: klavye/gamepad → `PlayerInput`.
- `src/render/`: durumu çizer, asla değiştirmez.
- `src/main.ts`: parçaları birleştirir.

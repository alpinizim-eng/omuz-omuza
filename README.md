# Omuz Omuza

2-4 kişilik 2D co-op bulmaca platform oyunu. Anahtarı al, kapıyı aç, herkes çıkışa ulaşsın.

Oyun asıl olarak uzaktan, online oynanmak üzere tasarlanıyor. **Şu anki sürüm** aynı ekranda
2-4 oyuncuyla oynanır ve iki bölüm içerir: kısa Test Odası ve bütün mekanikleri gösteren
Mekanik Atölyesi. Online oyun ve ses henüz yok.

## Kurulum

[Node.js](https://nodejs.org) 22.12 veya üstü gerekir.

```sh
npm install
npm run dev
```

Terminalde yazan adresi (genelde <http://localhost:5173>) tarayıcıda aç.

## Kontroller

| Oyuncu   | Sol             | Sağ             | Zıpla              |
| -------- | --------------- | --------------- | ------------------ |
| 1. Nar   | `A`             | `D`             | `W`                |
| 2. Limon | `←`             | `→`             | `↑`                |
| 3. Nane  | `J`             | `L`             | `I`                |
| 4. Erik  | Sol çubuk / yön | Sol çubuk / yön | `A` (Xbox) / `✕` (PlayStation) |

| Tuş             | İş                                       |
| --------------- | ---------------------------------------- |
| `2` / `3` / `4` | Oyuncu sayısını seçer, odayı baştan kurar |
| `R`             | Bölümü baştan başlatır                   |
| `N`             | Sonraki bölüme geçer                     |

Açık çıkış kapısının önünde zıplama tuşu kapıdan sokar; yeniden basınca geri çıkarır.

- Tarayıcı gamepad'i ancak üzerindeki bir tuşa basınca görür.
- Tuşlar harfe değil fiziksel konuma göre çalışır; tablo Q klavye içindir. F klavyede aynı
  yerdeki tuşlara bas.
- Bazı klavyeler aynı anda çok sayıda tuşu algılamaz. Üç kişi tek klavyede oynarken tuş
  kaçıyorsa sebebi büyük olasılıkla budur.

## Mekanikler

- **Omuz:** Oyuncular birbirinin içinden geçemez ama omuzlarına basabilir. Alttaki koşarsa
  üstündekini taşır, zıplarsa kaldırır. Tek başına 2, omuzdan 3 karo çıkılır.
- **Ağır blok:** Üstündeki sayı kadar oyuncu aynı anda iterse kayar. Arka arkaya dizilip
  birbirini itenler de sayılır. Boşluğa düşerse başlangıç yerine döner.
- **Düğmeler:** Düz olan yalnızca üstünde biri (ya da bir blok) varken basılıdır, kilit halkalı
  olan bir kez basılınca öyle kalır. Aynı renkteki kapıyı ya da platformu çalıştırırlar.
- **Hareketli platform ve asansör:** Asansör, üstündeki sayı kadar oyuncu binince çalışır;
  omuzda duranlar da sayılır.
- **Anahtar:** Dokunan alır. Taşıyana başka bir oyuncu değince ona geçer. Kapıya götürülünce açar.
- **Diken ve boşluk:** Biri ölünce bölüm yarım saniye içinde herkes için baştan başlar.
- **Çıkış:** Herkes kapıdan girince bölüm biter.

Blok ve asansörlerde istenen sayı, oyundaki kişi sayısını aşamaz: 2 kişi oynarken 4 kişilik
asansör 2 kişiyle çalışır.

## Bölüm yapmak

Bölümler `src/sim/levels/` içinde metin haritasıdır. İşaretler ve nesne tanımları
`src/sim/level.ts` içinde açıklanır; hatalı harita açılışta anlaşılır bir hata verir. Yeni bölümü
`src/sim/levels/index.ts` listesine ekle.

## Komutlar

| Komut               | İş                                        |
| ------------------- | ----------------------------------------- |
| `npm run dev`       | Geliştirme sunucusu                       |
| `npm test`          | Testler                                   |
| `npm run build`     | Tip denetimi ve `dist/` içine derleme     |
| `npm run preview`   | Derlenen sürümü yerelde açar              |

## Kod düzeni

| Klasör        | Görev                                                                    |
| ------------- | ------------------------------------------------------------------------ |
| `src/sim/`    | Oyun mantığı ve fizik. Tarayıcıdan bağımsız, deterministik, 60 tick/sn.  |
| `src/engine/` | Gerçek zamanı sabit adımlara çeviren döngü                               |
| `src/input/`  | Klavye ve gamepad                                                        |
| `src/render/` | Canvas çizimi                                                            |
| `tests/`      | Vitest testleri (tarayıcı gerekmez)                                      |

Fizik değerleri (hız, zıplama, coyote time, jump buffer) `src/sim/constants.ts` içindedir.

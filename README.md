# Omuz Omuza

2-4 kişilik 2D co-op bulmaca platform oyunu. Anahtarı al, kapıyı aç, herkes çıkışa ulaşsın.

Oyun asıl olarak uzaktan, online oynanmak üzere tasarlanıyor. **Şu anki sürüm ilk adımdır:**
aynı ekranda 2-4 oyuncunun koşup zıplayabildiği bir test odası. Anahtar, kapı, bölümler ve
online oyun henüz yok.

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
| `R`             | Baştan başlatır                          |

- Tarayıcı gamepad'i ancak üzerindeki bir tuşa basınca görür.
- Tuşlar harfe değil fiziksel konuma göre çalışır; tablo Q klavye içindir. F klavyede aynı
  yerdeki tuşlara bas.
- Bazı klavyeler aynı anda çok sayıda tuşu algılamaz. Üç kişi tek klavyede oynarken tuş
  kaçıyorsa sebebi büyük olasılıkla budur.

Oyuncular birbirinin içinden geçemez ama omuzlarına basabilir: alttaki koşarsa üstündekini
taşır, zıplarsa kaldırır. Test odasının solundaki raf tek başına çıkılamayacak kadar yüksektir.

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

export type NetErrorCode =
  | 'offline'
  | 'unsupported'
  | 'signaling'
  | 'no-room'
  | 'blocked'
  | 'full'
  | 'started'
  | 'version'
  | 'replaced'
  | 'host-left'
  | 'host-lost';

export class NetError extends Error {
  constructor(readonly code: NetErrorCode) {
    super(code);
  }
}

export interface ErrorText {
  title: string;
  /** Ne oldu. */
  reason: string;
  /** Ne yapılabilir. */
  steps: readonly string[];
  /** Aynı odayı yeniden denemek anlamlı mı. */
  retry: boolean;
}

/** Her hatanın oyuncuya gösterilen açıklaması. */
export const ERROR_TEXTS: Readonly<Record<NetErrorCode, ErrorText>> = {
  offline: {
    title: 'İnternet bağlantın yok',
    reason: 'Bilgisayarın şu an internete bağlı görünmüyor.',
    steps: ['Wi-Fi ya da kablo bağlantını kontrol et.', 'Bağlanınca yeniden dene.'],
    retry: true,
  },
  unsupported: {
    title: 'Tarayıcın desteklenmiyor',
    reason: 'Online oyun için gereken WebRTC bu tarayıcıda yok ya da kapalı.',
    steps: [
      'Chrome, Edge, Firefox ya da Safari’nin güncel sürümünü kullan.',
      'Gizlilik eklentin WebRTC’yi kapatıyorsa bu site için izin ver.',
    ],
    retry: false,
  },
  signaling: {
    title: 'Eşleştirme sunucusuna ulaşılamadı',
    reason: 'Oyuncuları buluşturan sunucu yanıt vermiyor ya da ağın onu engelliyor.',
    steps: [
      'Bir dakika bekleyip yeniden dene.',
      'Okul ya da iş ağındaysan telefonunun internetini paylaşıp dene.',
      'VPN ya da reklam engelleyici açıksa kapat.',
    ],
    retry: true,
  },
  'no-room': {
    title: 'Oda bulunamadı',
    reason: 'Bu kodla açık bir oda yok. Kod yanlış olabilir ya da oda kapanmıştır.',
    steps: [
      'Kodu arkadaşınla karşılaştır.',
      'Oda sahibinin oyun sekmesinin açık olduğundan emin ol.',
      'Oda kapandıysa yeni bir oda kurun.',
    ],
    retry: true,
  },
  blocked: {
    title: 'Doğrudan bağlantı kurulamadı',
    reason:
      'Oda bulundu ama iki bilgisayar birbirine bağlanamadı. Genelde bir güvenlik duvarı ya da kısıtlı ağ (okul, iş, bazı mobil hatlar) buna izin vermez.',
    steps: [
      'Yeniden dene; bazen ikinci denemede olur.',
      'Sen ya da oda sahibi başka bir ağa geçin (ör. telefonun internetini paylaşın).',
      'VPN açıksa kapatın.',
      'Odayı başka bir arkadaşınız kursun.',
    ],
    retry: true,
  },
  full: {
    title: 'Oda dolu',
    reason: 'Bu odada zaten 4 oyuncu var.',
    steps: ['Biri çıkarsa yeniden dene.', 'Ya da yeni bir oda kur.'],
    retry: true,
  },
  started: {
    title: 'Oyun başlamış',
    reason: 'Bu odada oyun sürüyor ve boş yer yok.',
    steps: ['Oda sahibinden lobiye dönmesini iste, sonra yeniden dene.'],
    retry: true,
  },
  version: {
    title: 'Oyun sürümleri farklı',
    reason: 'Sen ve oda sahibi oyunun farklı sürümlerini açmışsınız.',
    steps: ['İkiniz de sayfayı yenileyin.', 'Oda sahibi yeni bir oda kursun.'],
    retry: false,
  },
  replaced: {
    title: 'Oda başka sekmede açıldı',
    reason: 'Aynı oyuncu olarak başka bir sekmeden bağlandın; bu sekme odadan ayrıldı.',
    steps: ['Diğer sekmeden oynamaya devam et.'],
    retry: false,
  },
  'host-left': {
    title: 'Oda sahibi ayrıldı',
    reason: 'Oyunu oda sahibinin bilgisayarı yürütüyordu; o çıkınca oda kapandı.',
    steps: ['Biriniz yeni bir oda kurup linki paylaşsın.'],
    retry: false,
  },
  'host-lost': {
    title: 'Oda sahibine ulaşılamıyor',
    reason:
      'Bağlantı koptu ve yeniden kurulamadı. Oda sahibinin interneti kesilmiş ya da sekmesi kapanmış olabilir.',
    steps: [
      'Oda sahibine oyunun hâlâ açık olup olmadığını sor.',
      'Açıksa yeniden dene; yerin duruyor.',
      'Kapandıysa yeni bir oda kurun.',
    ],
    retry: true,
  },
};

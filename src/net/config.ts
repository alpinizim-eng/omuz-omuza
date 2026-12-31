/**
 * Bağlantı ayarları. Değerler derleme sırasında ortam değişkenlerinden gelir (bkz. `.env.example`).
 * Tarayıcıya giden her şey gibi bunlar da herkesçe görülebilir; buraya gizli anahtar yazılmaz.
 */
const env = import.meta.env;

/** Tarayıcıların birbirini bulması için herkese açık STUN sunucuları. */
const STUN: RTCIceServer = {
  urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'],
};

/**
 * TURN, doğrudan bağlantıya izin vermeyen ağlarda trafiği aktarır. `VITE_TURN_URL` verilirse
 * eklenir; birden çok adres virgülle ayrılır.
 */
const TURN: RTCIceServer[] = env.VITE_TURN_URL
  ? [
      {
        urls: env.VITE_TURN_URL.split(',').map((url) => url.trim()),
        username: env.VITE_TURN_USERNAME ?? '',
        credential: env.VITE_TURN_CREDENTIAL ?? '',
      },
    ]
  : [];

export const ICE_SERVERS: RTCIceServer[] = [STUN, ...TURN];

/** Oda kodlarını eşleştiren sunucu. Verilmezse PeerJS'in ücretsiz bulut sunucusu kullanılır. */
export const PEER_SERVER = env.VITE_PEER_HOST
  ? {
      host: env.VITE_PEER_HOST,
      port: Number(env.VITE_PEER_PORT ?? 443),
      path: env.VITE_PEER_PATH ?? '/',
      secure: env.VITE_PEER_SECURE !== 'false',
    }
  : {};

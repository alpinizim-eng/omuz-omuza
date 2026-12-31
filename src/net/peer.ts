import { Peer, type DataConnection, type PeerError } from 'peerjs';
import { ICE_SERVERS, PEER_SERVER } from './config';
import { NetError } from './errors';
import type { Link } from './link';
import { randomId } from './randomId';
import { createRoomCode } from './roomCode';

/** Herkese açık eşleştirme sunucusunda başka uygulamalarla karışmasın diye. */
const ID_PREFIX = 'omuz-omuza-v1-';
const SIGNALING_TIMEOUT_MS = 10_000;
const CONNECT_TIMEOUT_MS = 15_000;
const RECONNECT_SIGNALING_MS = 3000;
const CODE_ATTEMPTS = 5;

/** İki tarafın önceden anlaştığı, kayıplı ama beklemeyen kanal. */
const FAST_CHANNEL: RTCDataChannelInit = {
  negotiated: true,
  id: 200,
  ordered: false,
  maxRetransmits: 0,
};
/** Hat tıkanırsa eski paketler birikmesin; yenisi zaten hepsinin yerini tutar. */
const MAX_BUFFERED = 64 * 1024;

function createPeer(id: string): Promise<Peer> {
  if (!('RTCPeerConnection' in window)) return Promise.reject(new NetError('unsupported'));
  if (!navigator.onLine) return Promise.reject(new NetError('offline'));

  return new Promise((resolve, reject) => {
    const peer = new Peer(id, { ...PEER_SERVER, config: { iceServers: ICE_SERVERS }, debug: 0 });
    const fail = (error: unknown): void => {
      clearTimeout(timer);
      peer.destroy();
      reject(error);
    };
    const timer = setTimeout(() => fail(new NetError('signaling')), SIGNALING_TIMEOUT_MS);
    peer.once('open', () => {
      clearTimeout(timer);
      peer.off('error', onError);
      resolve(peer);
    });
    const onError = (error: PeerError<string>): void => {
      if (error.type === 'unavailable-id') fail(error);
      else fail(new NetError(error.type === 'browser-incompatible' ? 'unsupported' : 'signaling'));
    };
    peer.on('error', onError);
  });
}

/** Açılmış PeerJS bağlantısını oyunun kullandığı biçime sarar. */
function wrap(connection: DataConnection, onClosed: () => void = () => {}): Link {
  const fast = connection.peerConnection.createDataChannel('hizli', FAST_CHANNEL);
  fast.binaryType = 'arraybuffer';
  let closed = false;

  const link: Link = {
    send: (message) => {
      if (connection.open) void connection.send(message);
    },
    sendFast: (data) => {
      if (fast.readyState === 'open' && fast.bufferedAmount < MAX_BUFFERED) fast.send(data);
    },
    close: () => {
      if (closed) return;
      closed = true;
      // Kapanmadan önce yazılan son mesajın ("oda kapandı" gibi) yola çıkmasına izin ver.
      setTimeout(() => {
        connection.close();
        onClosed();
      }, 150);
    },
    onMessage: () => {},
    onFast: () => {},
    onClose: () => {},
  };
  const lost = (): void => {
    if (closed) return;
    closed = true;
    onClosed();
    link.onClose();
  };
  connection.on('data', (data) => {
    if (typeof data === 'string') link.onMessage(data);
  });
  fast.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data instanceof ArrayBuffer) link.onFast(event.data);
  };
  connection.on('close', lost);
  connection.on('error', lost);
  return link;
}

export interface HostPeer {
  readonly code: string;
  /** Eşleştirme sunucusuna bağlı mı; değilse yalnızca yeni katılımlar aksar. */
  readonly reachable: boolean;
  close(): void;
}

/** Yeni bir oda kodu alır ve gelen bağlantıları iletir. */
export async function openRoom(onLink: (link: Link) => void): Promise<HostPeer> {
  for (let attempt = 1; ; attempt++) {
    const code = createRoomCode();
    let peer: Peer;
    try {
      peer = await createPeer(ID_PREFIX + code);
    } catch (error) {
      // Kod başkasında; yenisini dene.
      if (error instanceof NetError || attempt >= CODE_ATTEMPTS) {
        throw error instanceof NetError ? error : new NetError('signaling');
      }
      continue;
    }

    peer.on('connection', (connection) => {
      connection.on('open', () => onLink(wrap(connection)));
    });
    // Tek bir misafirin bağlantı hatası odayı etkilemez.
    peer.on('error', () => {});
    // Sunucu bağlantısı kopsa da oyun sürer; kopanlar dönebilsin diye yeniden bağlanılır.
    const timer = setInterval(() => {
      if (peer.disconnected && !peer.destroyed) peer.reconnect();
    }, RECONNECT_SIGNALING_MS);

    return {
      code,
      get reachable() {
        return !peer.disconnected;
      },
      close: () => {
        clearInterval(timer);
        setTimeout(() => peer.destroy(), 200);
      },
    };
  }
}

/** Kodu verilen odaya bağlanır. */
export async function joinRoom(code: string): Promise<Link> {
  const peer = await createPeer(`${ID_PREFIX}misafir-${randomId()}`);
  return new Promise((resolve, reject) => {
    const fail = (error: NetError): void => {
      clearTimeout(timer);
      peer.destroy();
      reject(error);
    };
    const timer = setTimeout(() => fail(new NetError('blocked')), CONNECT_TIMEOUT_MS);

    const connection = peer.connect(ID_PREFIX + code, { reliable: true, serialization: 'json' });
    const onPeerError = (error: PeerError<string>): void => {
      if (error.type === 'peer-unavailable') fail(new NetError('no-room'));
      else if (error.type === 'webrtc') fail(new NetError('blocked'));
      else fail(new NetError('signaling'));
    };
    const onConnectionError = (): void => fail(new NetError('blocked'));
    peer.on('error', onPeerError);
    connection.on('error', onConnectionError);
    connection.on('open', () => {
      clearTimeout(timer);
      peer.off('error', onPeerError);
      connection.off('error', onConnectionError);
      // Bağlandıktan sonra eşleştirme sunucusundaki sorunlar oyunu etkilemez.
      peer.on('error', () => {});
      resolve(wrap(connection, () => peer.destroy()));
    });
  });
}

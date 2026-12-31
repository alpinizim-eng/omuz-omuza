/**
 * İki bilgisayar arasındaki bağlantı. Oda mantığı yalnızca bunu bilir; altında WebRTC de olabilir,
 * testlerdeki sahte ağ da.
 */
export interface Link {
  /** Sıralı ve kayıpsız: lobi bilgileri gibi seyrek mesajlar. */
  send(message: string): void;
  /** Kaybolabilir, sırası karışabilir ama beklemez: girdiler ve dünya durumu. */
  sendFast(data: ArrayBuffer): void;
  close(): void;
  onMessage: (message: string) => void;
  onFast: (data: ArrayBuffer) => void;
  /** Bağlantı karşı taraftan ya da ağdan kapanınca bir kez çağrılır; `close()` tetiklemez. */
  onClose: () => void;
}

export interface NetworkConditions {
  /** Gelen her mesaja eklenen tek yön gecikme (ms). */
  delay: number;
  /** Gecikmeye eklenen rastgele payın üst sınırı (ms). */
  jitter: number;
  /** Hızlı kanalda kaybolan paketlerin oranı, 0-1. */
  loss: number;
}

/** Gelen trafiği geciktiren ve kayıp simüle eden bağlantı. Yalnızca test ve deneme içindir. */
export function degradeLink(
  link: Link,
  { delay, jitter, loss }: NetworkConditions,
  random: () => number = Math.random,
): Link {
  let closed = false;
  let lastDelivery = 0;
  const later = (ms: number, deliver: () => void): void => {
    setTimeout(() => {
      if (!closed) deliver();
    }, ms);
  };
  // Kayıpsız kanalda sonra gönderilen önce varamaz.
  const inOrder = (): number => {
    const now = performance.now();
    lastDelivery = Math.max(lastDelivery, now + delay + random() * jitter);
    return lastDelivery - now;
  };

  const wrapped: Link = {
    send: (message) => link.send(message),
    sendFast: (data) => link.sendFast(data),
    close: () => {
      closed = true;
      link.close();
    },
    onMessage: () => {},
    onFast: () => {},
    onClose: () => {},
  };
  link.onMessage = (message) => later(inOrder(), () => wrapped.onMessage(message));
  link.onFast = (data) => {
    if (random() >= loss) later(delay + random() * jitter, () => wrapped.onFast(data));
  };
  link.onClose = () => later(inOrder(), () => wrapped.onClose());
  return wrapped;
}

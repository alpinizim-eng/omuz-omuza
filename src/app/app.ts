import { NetError, type NetErrorCode } from '../net/errors';
import { DEFAULT_NAME, cleanName } from '../net/protocol';
import { codeFromUrl, inviteLink } from '../net/roomCode';
import type { Hud } from '../render/renderer';
import { createGame, type GameState } from '../sim/game';
import { setText } from '../ui/dom';
import {
  busyScreen,
  errorScreen,
  homeScreen,
  lobbyScreen,
  pauseScreen,
  type LobbyScreen,
  type MenuItem,
} from '../ui/screens';
import { Controls } from './controls';
import { conditionsFromUrl } from './debug';
import { LocalSession } from './localSession';
import { GuestSession, HostSession, type OnlineSession } from './onlineSession';
import type { Session } from './session';

const NAME_KEY = 'omuz-omuza-isim';
const TITLE = 'Omuz Omuza';

/** Ekranlar arası akış: menü, bağlanma, lobi, oyun ve hatalar. */
export class App {
  private session: Session | null = null;
  private online: OnlineSession | null = null;
  private lobby: LobbyScreen | null = null;
  private paused = false;
  private name = localStorage.getItem(NAME_KEY) ?? '';
  /** Vazgeçilen bağlantı denemesinin geç gelen sonucu yok sayılsın. */
  private attempt = 0;
  /** Menünün arkasında duran sahne. */
  private readonly backdrop = createGame(4);
  private readonly controls = new Controls((code) => this.onKey(code));
  private readonly conditions = conditionsFromUrl(location.href);

  constructor(
    private readonly ui: HTMLElement,
    private readonly notice: HTMLElement,
  ) {
    document.addEventListener('visibilitychange', () => this.onVisibility());
    // Sekme kapanırken arkadaşlar beklemeden haber alsın.
    window.addEventListener('pagehide', () => this.online?.close());

    const code = codeFromUrl(location.href);
    if (code) this.join(code);
    else this.showHome();
  }

  get game(): GameState {
    return this.session?.game ?? this.backdrop;
  }

  get hud(): Hud | null {
    return this.session?.game ? this.session.hud : null;
  }

  /** Hata ayıklama ve tarayıcı testleri için. */
  get current(): Session | null {
    return this.session;
  }

  step(): void {
    this.session?.step();
    if (this.online) this.refresh(this.online);
  }

  // --- Menü ---

  private showHome(): void {
    this.leaveSession();
    this.setRoomInUrl(null);
    this.show(
      homeScreen(this.name, {
        onName: (name) => this.saveName(name),
        onHost: () => void this.host(),
        onJoin: (code) => this.join(code),
        onLocal: () => {
          this.session = new LocalSession(this.controls);
          this.show(null);
        },
      }),
    );
  }

  private showError(code: NetErrorCode, retry: () => void): void {
    this.leaveSession();
    this.show(errorScreen(code, retry, () => this.showHome()));
  }

  private saveName(name: string): void {
    this.name = name.trim();
    localStorage.setItem(NAME_KEY, this.name);
  }

  // --- Online ---

  private async host(): Promise<void> {
    this.leaveSession();
    const attempt = ++this.attempt;
    this.show(busyScreen('Oda kuruluyor…', () => this.showHome()));
    try {
      const session = await HostSession.open(cleanName(this.name), this.controls, this.conditions);
      if (attempt !== this.attempt) {
        session.close();
        return;
      }
      session.setHidden(document.hidden);
      this.enter(session, session.host.code, {
        onReady: () => {},
        onStart: () => session.host.start(),
      });
    } catch (error) {
      if (attempt !== this.attempt) return;
      this.showError(error instanceof NetError ? error.code : 'signaling', () => void this.host());
    }
  }

  private join(code: string): void {
    this.leaveSession();
    this.attempt++;
    // Sayfa yenilenirse aynı odaya dönülsün.
    this.setRoomInUrl(code);
    this.show(busyScreen(`${code} odasına bağlanılıyor…`, () => this.showHome()));

    const session = new GuestSession(code, cleanName(this.name), this.controls, this.conditions);
    this.session = this.online = session;
    session.client.onChange = () => {
      if (this.session !== session) return;
      const { status, error, room } = session.client;
      if (status === 'closed') {
        if (error) this.showError(error, () => this.join(code));
      } else if (room && !this.lobby) {
        this.enter(session, code, {
          onReady: (ready) => session.client.setReady(ready),
          onStart: () => {},
        });
      }
    };
  }

  /** Odaya girildi: lobi ekranı hazırlanır. */
  private enter(
    session: OnlineSession,
    code: string,
    actions: { onReady(ready: boolean): void; onStart(): void },
  ): void {
    this.session = this.online = session;
    this.lobby = lobbyScreen(code, inviteLink(location.href, code), this.name, session.isHost, {
      ...actions,
      onName: (name) => {
        this.saveName(name);
        session.setName(name || DEFAULT_NAME);
      },
      onLeave: () => this.showHome(),
    });
    this.show(session.game ? null : this.lobby.root);
    this.refresh(session);
  }

  /** Lobi, uyarı ve oyun ekranını oturumun o anki durumuna getirir. */
  private refresh(session: OnlineSession): void {
    const { room, notice } = session;
    if (!room || !this.lobby) return;
    const playing = room.phase === 'playing';
    if (!playing) {
      this.paused = false;
      this.lobby.update(room, session.you, notice);
    }
    if (!this.paused) this.show(playing ? null : this.lobby.root);
    setText(this.notice, playing ? (notice ?? '') : '');
  }

  // --- Oyun içi menü ---

  private togglePause(): void {
    const { session, online } = this;
    if (!session || (online && online.room?.phase !== 'playing')) return;
    this.paused = !this.paused;
    this.show(this.paused ? this.pauseMenu(session) : null);
  }

  private pauseMenu(session: Session): HTMLElement {
    const close = (action?: () => void) => () => {
      this.togglePause();
      action?.();
    };
    const items: MenuItem[] = [{ label: 'Devam Et', onClick: close() }];
    if (session instanceof HostSession) {
      items.push(
        { label: 'Bölümü Baştan Başlat', onClick: close(() => session.host.restartLevel()) },
        { label: 'Lobiye Dön', onClick: close(() => session.host.returnToLobby()) },
        { label: 'Odayı Kapat', onClick: () => this.showHome() },
      );
      return pauseScreen('Oyun arkada sürüyor. Odayı kapatırsan herkes için biter.', items);
    }
    if (session instanceof GuestSession) {
      items.push({ label: 'Odadan Çık', onClick: () => this.showHome() });
      return pauseScreen('Oyun arkada sürüyor. Çıkarsan aynı kodla geri dönebilirsin.', items);
    }
    items.push({ label: 'Ana Menü', onClick: () => this.showHome() });
    return pauseScreen('Aynı ekranda 2-4 oyuncu.', items);
  }

  // --- Ortak ---

  private onKey(code: string): void {
    if (code === 'Escape') this.togglePause();
    else if (this.session?.game) this.session.onKey(code);
  }

  private onVisibility(): void {
    const { online } = this;
    if (online instanceof HostSession) online.setHidden(document.hidden);
    const hostingHidden =
      document.hidden && online instanceof HostSession && online.room.phase === 'playing';
    document.title = hostingHidden ? '⚠ Oyun sürüyor, sekmeye dön' : TITLE;
  }

  private leaveSession(): void {
    this.attempt++;
    const { session } = this;
    this.session = this.online = this.lobby = null;
    this.paused = false;
    session?.close();
    setText(this.notice, '');
  }

  private show(screen: HTMLElement | null): void {
    if (screen ? this.ui.firstChild === screen : !this.ui.firstChild) return;
    this.ui.replaceChildren(...(screen ? [screen] : []));
    // Odak kaldırılan düğmede asılı kalmasın.
    if (!screen) (document.activeElement as HTMLElement | null)?.blur();
  }

  private setRoomInUrl(code: string | null): void {
    const url = new URL(location.href);
    if (code) url.searchParams.set('oda', code);
    else url.searchParams.delete('oda');
    history.replaceState(null, '', url);
  }
}

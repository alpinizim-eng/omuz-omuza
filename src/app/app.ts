import { NetError, type NetErrorCode } from '../net/errors';
import { DEFAULT_NAME, cleanName, type Phase } from '../net/protocol';
import { codeFromUrl, inviteLink } from '../net/roomCode';
import type { Hud } from '../render/renderer';
import { formatTime } from '../render/time';
import { MIN_PLAYERS } from '../sim/constants';
import { createGame, type GameState } from '../sim/game';
import { LEVELS } from '../sim/levels';
import { setText } from '../ui/dom';
import {
  busyScreen,
  errorScreen,
  homeScreen,
  levelSelectScreen,
  lobbyScreen,
  pauseScreen,
  type LobbyScreen,
  type MenuItem,
} from '../ui/screens';
import { Controls } from './controls';
import { conditionsFromUrl } from './debug';
import { LocalSession } from './localSession';
import { bestTime, loadProgress, recordFinish } from './progress';
import { GuestSession, HostSession, type OnlineSession } from './onlineSession';
import type { Session } from './session';

const NAME_KEY = 'omuz-omuza-isim';
const TITLE = 'Omuz Omuza';

/** Ekranlar arası akış: menü, bağlanma, lobi, oyun ve hatalar. */
export class App {
  private session: Session | null = null;
  private online: OnlineSession | null = null;
  private lobby: LobbyScreen | null = null;
  /** Oyunun ya da lobinin önünde açık duran ekran: menü ya da bölüm seçme. */
  private overlay: HTMLElement | null = null;
  private phase: Phase | null = null;
  /** Aynı ekranda en son seçilen oyuncu sayısı. */
  private localCount = MIN_PLAYERS;
  /** Son biten bölümün sonucu; her bitiriş bir kez kaydedilir. */
  private finish: { key: string; text: string } | null = null;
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
    if (!this.session?.game) return null;
    return { ...this.session.hud, ...(this.finish ? { result: this.finish.text } : {}) };
  }

  /** Hata ayıklama ve tarayıcı testleri için. */
  get current(): Session | null {
    return this.session;
  }

  step(): void {
    this.session?.step();
    this.recordProgress();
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
        onLocal: () => this.showLocalLevels(),
      }),
    );
  }

  /** Aynı ekranda oynamadan önce oyuncu sayısı ve bölüm seçilir. */
  private showLocalLevels(): void {
    this.show(
      this.levelScreen({
        playerCount: this.localCount,
        onCount: (count) => {
          this.localCount = count;
          this.showLocalLevels();
        },
        current: null,
        onPick: (index) => {
          this.session = new LocalSession(this.controls, this.localCount, index);
          this.show(null);
        },
        onBack: () => this.showHome(),
      }),
    );
  }

  private levelScreen(options: Omit<Parameters<typeof levelSelectScreen>[0], 'best'>): HTMLElement {
    const progress = loadProgress(localStorage);
    return levelSelectScreen({
      ...options,
      best: (index) => bestTime(progress, LEVELS[index]!.id, options.playerCount),
    });
  }

  /** Bölümü lobide ya da oyun sırasında değiştirir (aynı ekran ya da oda sahibi). */
  private chooseLevel(session: Session, playerCount: number, current: number): void {
    const close = (): void => {
      this.overlay = null;
      this.show(session.game ? null : (this.lobby?.root ?? null));
    };
    this.overlay = this.levelScreen({
      playerCount,
      onCount: null,
      current,
      onPick: (index) => {
        session.selectLevel(index);
        close();
      },
      onBack: close,
    });
    this.show(this.overlay);
  }

  /** Biten bölümü ve süresini bu tarayıcıya kaydeder; online'da herkes kendi tarayıcısına. */
  private recordProgress(): void {
    const game = this.session?.game;
    if (!game || game.world.status !== 'complete') {
      if (game) this.finish = null;
      return;
    }
    const { world, levelIndex } = game;
    // Misafirin tahmini yanılabilir; oda sahibinin onayı gelsin diye yarım saniye beklenir.
    const key = `${levelIndex}/${world.time}`;
    if (world.statusTicks < 30 || this.finish?.key === key) return;
    const { id } = LEVELS[levelIndex]!;
    const { previous, isRecord } = recordFinish(localStorage, id, world.players.length, world.time);
    const time = `Süre: ${formatTime(world.time)}`;
    this.finish = {
      key,
      text: !isRecord
        ? `${time} · En iyi: ${formatTime(previous!)}`
        : previous === null
          ? `${time} · İlk bitiriş!`
          : `${time} · Yeni rekor! (önceki ${formatTime(previous)})`,
    };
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
      onLevels: () => {
        const { room } = session;
        if (room) this.chooseLevel(session, Math.max(room.players.length, 2), room.levelIndex);
      },
    });
    this.show(session.game ? null : this.lobby.root);
    this.refresh(session);
  }

  /** Lobi, uyarı ve oyun ekranını oturumun o anki durumuna getirir. */
  private refresh(session: OnlineSession): void {
    const { room, notice } = session;
    if (!room || !this.lobby) return;
    const playing = room.phase === 'playing';
    if (room.phase !== this.phase) {
      // Oyun başlayınca ya da lobiye dönülünce açık kalan menünün anlamı kalmaz.
      this.phase = room.phase;
      this.overlay = null;
    }
    if (!playing) {
      this.lobby.update(room, session.you, notice);
    }
    if (!this.overlay) this.show(playing ? null : this.lobby.root);
    setText(this.notice, playing ? (notice ?? '') : '');
  }

  // --- Oyun içi menü ---

  private togglePause(): void {
    const { session, online } = this;
    if (!session || (online && online.room?.phase !== 'playing')) return;
    this.overlay = this.overlay ? null : this.pauseMenu(session);
    this.show(this.overlay);
  }

  private pauseMenu(session: Session): HTMLElement {
    const close = (action?: () => void) => () => {
      this.togglePause();
      action?.();
    };
    const items: MenuItem[] = [{ label: 'Devam Et', onClick: close() }];
    const levels: MenuItem = {
      label: 'Bölüm Seç',
      onClick: () => {
        const { game } = session;
        if (game) this.chooseLevel(session, game.world.players.length, game.levelIndex);
      },
    };
    if (session instanceof HostSession) {
      items.push(
        { label: 'Bölümü Baştan Başlat', onClick: close(() => session.host.restartLevel()) },
        levels,
        { label: 'Lobiye Dön', onClick: close(() => session.host.returnToLobby()) },
        { label: 'Odayı Kapat', onClick: () => this.showHome() },
      );
      return pauseScreen('Oyun arkada sürüyor. Odayı kapatırsan herkes için biter.', items);
    }
    if (session instanceof GuestSession) {
      items.push({ label: 'Odadan Çık', onClick: () => this.showHome() });
      return pauseScreen('Oyun arkada sürüyor. Çıkarsan aynı kodla geri dönebilirsin.', items);
    }
    items.push(levels, { label: 'Ana Menü', onClick: () => this.showHome() });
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
    this.overlay = this.phase = null;
    this.finish = null;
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

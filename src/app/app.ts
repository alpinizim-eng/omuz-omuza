import { NetError, type NetErrorCode } from '../net/errors';
import type { GameAudio } from '../audio/audio';
import { DEFAULT_NAME, cleanName, type Phase } from '../net/protocol';
import { codeFromUrl, inviteLink } from '../net/roomCode';
import type { Hud } from '../render/renderer';
import { formatTime } from '../render/time';
import { MIN_PLAYERS } from '../sim/constants';
import { createGame, stepGame, type GameState, type Mode } from '../sim/game';
import { LEVELS } from '../sim/levels';
import { setText } from '../ui/dom';
import {
  busyScreen,
  errorScreen,
  emoteBar,
  homeScreen,
  levelSelectScreen,
  lobbyScreen,
  modeScreen,
  onlineScreen,
  pauseScreen,
  settingsScreen,
  type LobbyScreen,
  type MenuItem,
} from '../ui/screens';
import { Controls } from './controls';
import { conditionsFromUrl } from './debug';
import { LocalSession } from './localSession';
import {
  bestTime,
  loadEndlessRecord,
  loadProgress,
  recordDistance,
  recordFinish,
  type Result,
} from './progress';
import { GuestSession, HostSession, type OnlineSession } from './onlineSession';
import type { Session } from './session';
import { saved } from './storage';
import { loadSettings, saveSettings, type Settings } from './settings';

const NAME_KEY = 'omuz-omuza-isim';
const TITLE = 'Omuz Omuza';

const RESTART_LABELS: Readonly<Record<Mode, string>> = {
  story: 'Bölümü Baştan Başlat',
  endless: 'Koşuyu Baştan Başlat',
  battle: 'Maçı Baştan Başlat',
};

/** Dereceyi önceki en iyiyle karşılaştıran sonuç satırı. */
function describeResult(
  score: string,
  { previous, isRecord }: Result,
  format: (value: number) => string,
): string {
  if (previous === null) return isRecord ? `${score} · İlk rekor!` : score;
  return isRecord
    ? `${score} · Yeni rekor! (önceki ${format(previous)})`
    : `${score} · En iyi: ${format(previous)}`;
}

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
  private name = saved.getItem(NAME_KEY) ?? '';
  /** Vazgeçilen bağlantı denemesinin geç gelen sonucu yok sayılsın. */
  private attempt = 0;
  /** Menünün arkasında duran sahne. */
  private readonly backdrop = createGame(4);
  private readonly controls = new Controls((code) => this.onKey(code));
  private readonly conditions = conditionsFromUrl(location.href);
  private settingsValue = loadSettings(
    saved,
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  /** Her oturumda artar; görünüm, sahnenin değiştiğini bundan anlar. */
  private sessionNumber = 0;

  constructor(
    private readonly ui: HTMLElement,
    private readonly notice: HTMLElement,
    private readonly footer: HTMLElement,
    private readonly audio: GameAudio,
  ) {
    this.applySettings();
    ui.addEventListener('click', (event) => {
      if ((event.target as Element).closest('button')) audio.play('click');
    });
    document.addEventListener('visibilitychange', () => this.onVisibility());
    // Sekme kapanırken arkadaşlar beklemeden haber alsın.
    window.addEventListener('pagehide', () => this.online?.close());
    // Oda sahibi sekmeyi yanlışlıkla kapatırsa herkesin oyunu biter; tarayıcı önce sorsun.
    window.addEventListener('beforeunload', (event) => {
      const { online } = this;
      const others = online?.room?.players.slice(1).some((p) => p.connected);
      if (online?.isHost && others) event.preventDefault();
    });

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

  /** Görünümün sahneyi tanıdığı ad; menüde `menu`. */
  get sceneId(): string {
    return this.session?.game ? `oyun-${this.sessionNumber}` : 'menu';
  }

  get settings(): Settings {
    return this.settingsValue;
  }

  /** Hata ayıklama ve tarayıcı testleri için. */
  get current(): Session | null {
    return this.session;
  }

  step(): void {
    if (this.session) this.session.step();
    else this.stepBackdrop();
    this.recordProgress();
    if (this.online) this.refresh(this.online);
  }

  /** Menünün arkasında karakterler kendi hâlinde dolanır. */
  private stepBackdrop(): void {
    const { world } = this.backdrop;
    const inputs = world.players.map((_, i) => {
      const beat = Math.floor((world.tick + i * 97) / 50);
      const mood = (beat * 7 + i * 5) % 11;
      const strolling = world.tick % 50 < 22;
      return {
        left: strolling && mood === 2,
        right: strolling && mood === 5,
        jump: mood === 8 && world.tick % 50 < 4,
      };
    });
    stepGame(this.backdrop, inputs);
  }

  // --- Menü ---

  private showHome(): void {
    this.leaveSession();
    this.setRoomInUrl(null);
    this.show(
      homeScreen({
        onOnline: () => this.showOnline(),
        onLocal: () => this.showLocalLevels(),
        onMode: (mode) => this.showMode(mode),
        onSettings: () => this.show(this.settingsPanel(() => this.showHome())),
      }),
    );
  }

  private showMode(mode: Mode): void {
    this.show(
      modeScreen(mode, {
        playerCount: this.localCount,
        onCount: (count) => {
          this.localCount = count;
          this.showMode(mode);
        },
        record: loadEndlessRecord(saved, this.localCount),
        onOnline: () => void this.host(mode),
        onLocal: () => this.startLocal(mode),
        onBack: () => this.showHome(),
      }),
    );
  }

  private startLocal(mode: Mode, levelIndex = 0): void {
    this.session = new LocalSession(this.controls, this.localCount, mode, levelIndex);
    this.sessionNumber++;
    this.show(null);
  }

  private showOnline(): void {
    this.show(
      onlineScreen(this.name, {
        onName: (name) => this.saveName(name),
        onHost: () => void this.host(),
        onJoin: (code) => this.join(code),
        onBack: () => this.showHome(),
      }),
    );
  }

  private settingsPanel(onBack: () => void): HTMLElement {
    return settingsScreen(
      this.settingsValue,
      (settings) => {
        const sfxChanged = settings.sfx !== this.settingsValue.sfx;
        this.settingsValue = settings;
        saveSettings(saved, settings);
        this.applySettings();
        // Kaydırırken düzeyi duyarak ayarlayabilsin.
        if (sfxChanged) this.audio.play('jump');
      },
      onBack,
    );
  }

  private applySettings(): void {
    this.audio.setVolumes(this.settingsValue.music, this.settingsValue.sfx);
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
        currentMode: null,
        onPick: (index) => this.startLocal('story', index),
        onMode: (mode) => this.startLocal(mode),
        onBack: () => this.showHome(),
      }),
    );
  }

  private levelScreen(
    options: Omit<Parameters<typeof levelSelectScreen>[0], 'best' | 'record'>,
  ): HTMLElement {
    const progress = loadProgress(saved);
    return levelSelectScreen({
      ...options,
      best: (index) => bestTime(progress, LEVELS[index]!.id, options.playerCount),
      record: loadEndlessRecord(saved, options.playerCount),
    });
  }

  /** Bölümü ya da modu lobide veya oyun sırasında değiştirir (aynı ekran ya da oda sahibi). */
  private chooseLevel(
    session: Session,
    playerCount: number,
    current: number,
    currentMode: Mode,
  ): void {
    const close = (): void => {
      this.overlay = null;
      session.setPaused(false);
      this.show(session.game ? null : (this.lobby?.root ?? null));
    };
    this.overlay = this.levelScreen({
      playerCount,
      onCount: null,
      current,
      currentMode,
      onPick: (index) => {
        session.selectLevel(index);
        close();
      },
      onMode: (mode) => {
        session.selectMode(mode);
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
    const { world, levelIndex, run } = game;
    // Savaş turları ve etap araları kaydedilmez.
    if (game.match || (run && !run.over)) return;
    // Misafirin tahmini yanılabilir; oda sahibinin onayı gelsin diye yarım saniye beklenir.
    const key = `${game.mode}/${levelIndex}/${world.time}/${world.attempt}`;
    if (world.statusTicks < 30 || this.finish?.key === key) return;
    const count = world.players.length;
    const text = run
      ? describeResult(
          `Mesafe: ${run.distance} m`,
          recordDistance(saved, count, run.distance),
          (metres) => `${metres} m`,
        )
      : describeResult(
          `Süre: ${formatTime(world.time)}`,
          recordFinish(saved, LEVELS[levelIndex]!.id, count, world.time),
          formatTime,
        );
    this.finish = { key, text };
  }

  private showError(code: NetErrorCode, retry: () => void): void {
    this.leaveSession();
    this.show(errorScreen(code, retry, () => this.showHome()));
  }

  private saveName(name: string): void {
    this.name = name.trim();
    saved.setItem(NAME_KEY, this.name);
  }

  // --- Online ---

  private async host(mode: Mode = 'story'): Promise<void> {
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
      session.selectMode(mode);
      this.enter(session, session.host.code, {
        onReady: () => {},
        onStart: () => session.host.start(),
      });
    } catch (error) {
      if (attempt !== this.attempt) return;
      this.showError(error instanceof NetError ? error.code : 'signaling', () => void this.host(mode));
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
    this.sessionNumber++;
    session.emotes.onShow = (emote) => this.audio.play('emote', emote);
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
    if (this.session !== session) {
      this.sessionNumber++;
      session.emotes.onShow = (emote) => this.audio.play('emote', emote);
    }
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
        if (!room) return;
        const count = Math.max(room.players.length, MIN_PLAYERS);
        this.chooseLevel(session, count, room.levelIndex, room.mode);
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
      const bar = playing ? [emoteBar((emote) => session.sendEmote(emote))] : [];
      this.footer.replaceChildren(...bar);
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
    session.setPaused(this.overlay !== null);
    this.show(this.overlay);
  }

  private pauseMenu(session: Session): HTMLElement {
    const close = (action?: () => void) => () => {
      this.togglePause();
      action?.();
    };
    const items: MenuItem[] = [{ label: 'Devam Et', onClick: close() }];
    const restart = RESTART_LABELS[session.game?.mode ?? 'story'];
    const levels: MenuItem = {
      label: 'Bölüm Seç / Mod Değiştir',
      onClick: () => {
        const { game } = session;
        if (game) {
          this.chooseLevel(session, game.world.players.length, game.levelIndex, game.mode);
        }
      },
    };
    const settings: MenuItem = {
      label: 'Ayarlar',
      onClick: () => {
        this.overlay = this.settingsPanel(() => {
          this.overlay = this.pauseMenu(session);
          this.show(this.overlay);
        });
        this.show(this.overlay);
      },
    };
    if (session instanceof HostSession) {
      items.push(
        { label: restart, onClick: close(() => session.host.restartLevel()) },
        levels,
        settings,
        { label: 'Lobiye Dön', onClick: close(() => session.host.returnToLobby()) },
        { label: 'Odayı Kapat', onClick: () => this.showHome() },
      );
      return pauseScreen('Duraklatıldı', 'Oyun herkes için durdu, seni bekliyor.', items);
    }
    if (session instanceof GuestSession) {
      items.push(settings, { label: 'Odadan Çık', onClick: () => this.showHome() });
      return pauseScreen('Menü', 'Oyun arkada sürüyor. Çıkarsan aynı kodla geri dönebilirsin.', items);
    }
    items.push(
      { label: restart, onClick: close(() => session.onKey('KeyR')) },
      levels,
      settings,
      { label: 'Ana Menü', onClick: () => this.showHome() },
    );
    return pauseScreen('Duraklatıldı', 'Bostan sizi bekliyor.', items);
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
    this.footer.replaceChildren();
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

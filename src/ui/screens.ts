import { ERROR_TEXTS, type NetErrorCode } from '../net/errors';
import { NAME_MAX, type RoomState } from '../net/protocol';
import { CODE_LENGTH, isRoomCode, normalizeRoomCode } from '../net/roomCode';
import type { Settings } from '../app/settings';
import { CHARACTERS, drawPortrait, posed } from '../render/characters';
import { act, type Who } from '../render/rig';
import { EMOTES, drawEmoteIcon } from '../render/emotes';
import { MODE_TEXTS } from '../render/captions';
import { formatTime } from '../render/time';
import { MAX_PLAYERS, MIN_PLAYERS } from '../sim/constants';
import type { Mode } from '../sim/game';
import { LEVELS } from '../sim/levels';
import { button, el, setText } from './dom';

/** Yayınlanan commit; hangi sürümün açık olduğunu anlamak için ayarlarda yazar. */
const BUILD = import.meta.env.VITE_BUILD ?? 'geliştirme';

/** Bölümlerin yanında seçilebilen modlar. */
const EXTRA_MODES: readonly Mode[] = ['endless', 'battle'];

function panel(className: string, ...children: (Node | null)[]): HTMLElement {
  return el('main', { className: `panel ${className}` }, ...children);
}

function nameField(name: string, onChange: (name: string) => void): HTMLElement {
  const input = el('input', {
    value: name,
    maxLength: NAME_MAX,
    placeholder: 'Misafir',
    spellcheck: false,
    oninput: () => onChange(input.value),
  });
  input.name = 'isim';
  input.autocomplete = 'off';
  return el('label', { className: 'field' }, el('span', { textContent: 'Adın' }), input);
}

/** Dört karakter yan yana; her biri kendi huyunca kıpırdar. */
function mascots(): HTMLElement {
  const canvases = CHARACTERS.map(() => el('canvas', { width: 192, height: 224 }));
  const draw = (time: number): void =>
    canvases.forEach((canvas, i) => drawPortrait(canvas, { ...act(i as Who, { action: 'idle', time }), shadow: true }));
  draw(0);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const start = performance.now();
    let shown = false;
    let drawn = start;
    const frame = (now: number): void => {
      // Ekran kapanınca canlandırma da biter.
      shown ||= canvases[0]!.isConnected;
      if (shown && !canvases[0]!.isConnected) return;
      // Saniyede 30 kare yeter; arkadaki oyuna yer kalır.
      if (now - drawn > 30) draw(((drawn = now) - start) / 1000);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  return el('div', { className: 'mascots', ariaHidden: 'true' }, ...canvases);
}

export interface HomeActions {
  onOnline(): void;
  onLocal(): void;
  onMode(mode: Mode): void;
  onSettings(): void;
}

export function homeScreen(actions: HomeActions): HTMLElement {
  return panel(
    'home',
    mascots(),
    el('h1', { textContent: 'Omuz Omuza' }),
    el('p', {
      className: 'lead',
      textContent: 'Anahtarı al, kapıyı aç, bostandan hep birlikte çık.',
    }),
    button('Online Oyna', actions.onOnline, 'primary'),
    button('Aynı Ekranda Oyna', actions.onLocal),
    el(
      'div',
      { className: 'row' },
      ...EXTRA_MODES.map((mode) => button(MODE_TEXTS[mode].name, () => actions.onMode(mode))),
    ),
    button('Ayarlar', actions.onSettings),
    // Yalnızca dokunmatik cihazlarda oynanacak tuş yoktur; baştan söylenmeli.
    matchMedia('(hover: none) and (pointer: coarse)').matches
      ? el('p', { className: 'hint', textContent: 'Oynamak için klavye ya da gamepad gerekir.' })
      : null,
  );
}

/** Oyuncu sayısı düğmeleri. */
function countPicker(playerCount: number, onCount: (count: number) => void): HTMLElement {
  return el(
    'div',
    { className: 'counts' },
    el('span', { textContent: 'Kaç kişisiniz?' }),
    ...[2, 3, 4].map((count) => {
      const choice = button(String(count), () => onCount(count));
      choice.setAttribute('aria-pressed', String(count === playerCount));
      choice.ariaLabel = `${count} oyuncu`;
      return choice;
    }),
  );
}

export interface ModeActions {
  playerCount: number;
  onCount(count: number): void;
  /** Bu oyuncu sayısındaki Sonsuz Mod rekoru (metre). */
  record: number | null;
  onOnline(): void;
  onLocal(): void;
  onBack(): void;
}

/** Ana menüden bir moda girince: ne olduğu ve nerede oynanacağı. */
export function modeScreen(mode: Mode, actions: ModeActions): HTMLElement {
  const { name, lead } = MODE_TEXTS[mode];
  const { playerCount, record } = actions;
  return panel(
    'mode-page',
    el('h2', { textContent: name }),
    el('p', { className: 'lead', textContent: lead }),
    button('Online Oda Kur', actions.onOnline, 'primary'),
    el('hr'),
    countPicker(playerCount, actions.onCount),
    mode === 'endless'
      ? el('p', { className: 'record', textContent: recordText(record, playerCount) })
      : null,
    button('Aynı Ekranda Başla', actions.onLocal),
    button('Geri', actions.onBack),
  );
}

function recordText(record: number | null, playerCount: number): string {
  return record === null
    ? `${playerCount} kişiyle henüz rekor yok.`
    : `${playerCount} kişiyle rekor: ${record} m`;
}

export interface OnlineActions {
  onName(name: string): void;
  onHost(): void;
  onJoin(code: string): void;
  onBack(): void;
}

export function onlineScreen(name: string, actions: OnlineActions): HTMLElement {
  const code = el('input', {
    className: 'code-input',
    maxLength: CODE_LENGTH + 2,
    placeholder: 'KOD',
    autocomplete: 'off',
    spellcheck: false,
    ariaLabel: 'Oda kodu',
    oninput: () => {
      code.value = normalizeRoomCode(code.value);
      join.disabled = !isRoomCode(code.value);
    },
  });
  code.name = 'kod';
  const join = el('button', { type: 'submit', textContent: 'Katıl', disabled: true });
  const form = el(
    'form',
    {
      className: 'join',
      onsubmit: (event) => {
        event.preventDefault();
        if (isRoomCode(code.value)) actions.onJoin(code.value);
      },
    },
    code,
    join,
  );
  return panel(
    'online',
    el('h2', { textContent: 'Online Oyna' }),
    el('p', {
      className: 'lead',
      textContent: '2-4 kişi, herkes kendi bilgisayarında. Üyelik yok, adını yazman yeter.',
    }),
    nameField(name, actions.onName),
    button('Oda Kur', actions.onHost, 'primary'),
    el('p', { className: 'detail', textContent: 'Arkadaşın kurduysa kodunu yaz:' }),
    form,
    button('Geri', actions.onBack),
  );
}

export function settingsScreen(
  settings: Settings,
  onChange: (settings: Settings) => void,
  onBack: () => void,
): HTMLElement {
  const current = { ...settings };
  const slider = (label: string, key: 'music' | 'sfx'): HTMLElement => {
    const value = el('output', { textContent: `%${Math.round(current[key] * 100)}` });
    const input = el('input', {
      type: 'range',
      min: '0',
      max: '100',
      step: '5',
      value: String(Math.round(current[key] * 100)),
      oninput: () => {
        current[key] = Number(input.value) / 100;
        value.textContent = `%${input.value}`;
        onChange({ ...current });
      },
    });
    return el('label', { className: 'slider' }, el('span', { textContent: label }), input, value);
  };
  const shake = el('input', {
    type: 'checkbox',
    checked: current.shake,
    onchange: () => {
      current.shake = shake.checked;
      onChange({ ...current });
    },
  });
  return panel(
    'settings',
    el('h2', { textContent: 'Ayarlar' }),
    slider('Müzik', 'music'),
    slider('Efektler', 'sfx'),
    el('label', { className: 'check' }, shake, el('span', { textContent: 'Ekran sarsıntısı' })),
    button('Geri', onBack, 'primary'),
    el('p', { className: 'detail version', textContent: `Sürüm: ${BUILD}` }),
  );
}

/** Online oyunda ekranın altındaki tepki düğmeleri. */
export function emoteBar(onEmote: (emote: number) => void): HTMLElement {
  const bar = el(
    'div',
    { id: 'emotes' },
    ...EMOTES.map((emote, i) => {
      const icon = el('canvas', { width: 64, height: 64 });
      drawEmoteIcon(icon, i);
      const choice = button('', () => {
        onEmote(i);
        // Odak düğmede kalırsa boşluk tuşu yeniden gönderir.
        choice.blur();
      });
      choice.ariaLabel = `${emote.name} (${i + 1})`;
      choice.append(icon, el('kbd', { textContent: String(i + 1) }));
      return choice;
    }),
  );
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Hızlı tepkiler');
  return bar;
}

export function busyScreen(text: string, onCancel: () => void): HTMLElement {
  return panel(
    'busy',
    el('div', { className: 'spinner' }),
    el('p', { className: 'lead', textContent: text, role: 'status' }),
    button('Vazgeç', onCancel),
  );
}

export function errorScreen(
  code: NetErrorCode,
  onRetry: (() => void) | null,
  onHome: () => void,
): HTMLElement {
  const text = ERROR_TEXTS[code];
  const steps = text.steps.map((step) => el('li', { textContent: step }));
  const screen = panel(
    'error',
    el('h2', { textContent: text.title }),
    el('p', { className: 'lead', textContent: text.reason }),
    el('h3', { textContent: 'Ne yapabilirsin?' }),
    el('ul', {}, ...steps),
    el(
      'div',
      { className: 'row' },
      onRetry && text.retry ? button('Yeniden Dene', onRetry, 'primary') : null,
      button('Ana Menü', onHome),
    ),
  );
  screen.setAttribute('role', 'alert');
  return screen;
}

export interface LevelSelectOptions {
  /** En iyi süreler bu oyuncu sayısı içindir. */
  playerCount: number;
  /** Verilirse oyuncu sayısı da seçilebilir. */
  onCount: ((count: number) => void) | null;
  /** Bölümün en iyi süresi (tick); bitirilmediyse `null`. */
  best(levelIndex: number): number | null;
  /** Şu an seçili ya da oynanan bölüm; yoksa `null`. */
  current: number | null;
  onPick(levelIndex: number): void;
  /** Sonsuz Mod rekoru (metre). */
  record: number | null;
  currentMode: Mode | null;
  onMode(mode: Mode): void;
  onBack(): void;
}

export function levelSelectScreen(options: LevelSelectOptions): HTMLElement {
  const { playerCount, onCount, best, current, onPick, onBack, currentMode, onMode } = options;
  const finished = LEVELS.filter((_, i) => best(i) !== null).length;
  const next = LEVELS.findIndex((_, i) => best(i) === null);

  const counts = onCount ? countPicker(playerCount, onCount) : null;

  const cards = LEVELS.map((level, i) => {
    const time = best(i);
    const status = time !== null ? `✓ ${formatTime(time)}` : i === next ? 'Sıradaki' : '';
    const card = el(
      'button',
      { type: 'button', className: 'level', onclick: () => onPick(i) },
      el('span', { className: 'number', textContent: String(i + 1) }),
      el('strong', { textContent: level.name }),
      el('span', { className: 'detail', textContent: status }),
    );
    card.classList.toggle('done', time !== null);
    card.classList.toggle('next', i === next);
    if (i === current && currentMode !== 'endless' && currentMode !== 'battle') card.setAttribute('aria-current', 'true');
    return el('li', {}, card);
  });

  const modes = EXTRA_MODES.map((mode) => {
    const detail = mode === 'endless' ? recordText(options.record, playerCount) : '3 mini oyun';
    const card = el(
      'button',
      { type: 'button', className: 'mode', onclick: () => onMode(mode) },
      el('strong', { textContent: MODE_TEXTS[mode].name }),
      el('span', { className: 'detail', textContent: detail }),
    );
    if (mode === currentMode) card.setAttribute('aria-current', 'true');
    return card;
  });

  return panel(
    'levels',
    el('h2', { textContent: 'Bölüm Seç' }),
    el('p', {
      className: 'lead',
      textContent: `${playerCount} kişiyle ${finished}/${LEVELS.length} bölüm bitti. Süreler en iyi dereceniz.`,
    }),
    counts,
    el('div', { className: 'row' }, ...modes),
    el('ul', { className: 'level-grid' }, ...cards),
    button('Geri', onBack),
  );
}

export interface LobbyActions {
  onName(name: string): void;
  onReady(ready: boolean): void;
  onStart(): void;
  onLeave(): void;
  onLevels(): void;
}

export interface LobbyScreen {
  root: HTMLElement;
  update(room: RoomState, you: number, notice: string | null): void;
}

export function lobbyScreen(
  code: string,
  link: string,
  name: string,
  isHost: boolean,
  actions: LobbyActions,
): LobbyScreen {
  const linkInput = el('input', { value: link, readOnly: true, ariaLabel: 'Davet linki' });
  linkInput.onfocus = () => linkInput.select();
  const copy = button('Linki Kopyala', () => {
    const done = (text: string): void => {
      copy.textContent = text;
      setTimeout(() => (copy.textContent = 'Linki Kopyala'), 2000);
    };
    navigator.clipboard.writeText(link).then(
      () => done('Kopyalandı ✓'),
      () => {
        // Panoya izin yoksa link seçili kalır.
        linkInput.select();
        done('Ctrl+C ile kopyala');
      },
    );
  });

  const rows = Array.from({ length: MAX_PLAYERS }, (_, i) => {
    const portrait = el('canvas', { className: 'portrait', width: 88, height: 104 });
    drawPortrait(portrait, posed(i));
    const title = el('strong');
    const detail = el('span', { className: 'detail' });
    const state = el('span', { className: 'state' });
    const root = el('li', {}, portrait, el('div', {}, title, detail), state);
    return { root, title, detail, state };
  });

  let ready = false;
  const main = isHost
    ? button('Oyunu Başlat', actions.onStart, 'primary')
    : button('Hazırım', () => actions.onReady(!ready), 'primary');
  const status = el('p', { className: 'hint', role: 'status' });
  const levelName = el('strong');
  const levelRow = el(
    'div',
    { className: 'chosen' },
    el('span', { className: 'detail', textContent: 'Oyun' }),
    levelName,
    isHost ? button('Değiştir', actions.onLevels) : null,
  );

  const root = panel(
    'lobby',
    el(
      'header',
      {},
      el(
        'div',
        {},
        el('span', { className: 'detail', textContent: 'Oda kodu' }),
        el('output', { className: 'code', textContent: code }),
      ),
      el('div', { className: 'invite' }, linkInput, copy),
    ),
    el('ul', { className: 'players' }, ...rows.map((r) => r.root)),
    nameField(name, actions.onName),
    levelRow,
    status,
    el('div', { className: 'row' }, main, button('Odadan Çık', actions.onLeave)),
  );

  const update: LobbyScreen['update'] = (room, you, notice) => {
    rows.forEach((row, i) => {
      const player = room.players[i];
      row.root.classList.toggle('empty', !player);
      const character = CHARACTERS[i]!.name;
      setText(row.title, player ? player.name + (i === you ? ' (sen)' : '') : 'Boş yer');
      const ping = player && i > 0 && player.ping !== null ? ` · ${player.ping} ms` : '';
      setText(row.detail, character + (i === 0 ? ' · Oda sahibi' : '') + ping);
      setText(row.state, !player ? '' : player.ready ? 'Hazır' : 'Bekliyor');
      row.state.classList.toggle('ready', player?.ready ?? false);
    });

    setText(
      levelName,
      room.mode === 'story'
        ? `${room.levelIndex + 1}. ${LEVELS[room.levelIndex]?.name ?? ''}`
        : MODE_TEXTS[room.mode].name,
    );
    const alone = room.players.length < MIN_PLAYERS;
    const waiting = room.players.filter((p) => !p.ready).map((p) => p.name);
    if (isHost) {
      main.disabled = alone || waiting.length > 0;
    } else {
      ready = room.players[you]?.ready ?? false;
      setText(main, ready ? 'Hazır Değilim' : 'Hazırım');
    }
    setText(
      status,
      notice ??
        (alone
          ? 'Linki arkadaşlarına gönder. En az 2 kişi gerekli.'
          : waiting.length > 0
            ? `Hazır olması beklenenler: ${waiting.join(', ')}`
            : isHost
              ? 'Herkes hazır. Başlatabilirsin!'
              : 'Herkes hazır. Oda sahibinin başlatması bekleniyor.'),
    );
  };
  return { root, update };
}

export interface MenuItem {
  label: string;
  onClick(): void;
}

export function pauseScreen(title: string, note: string, items: readonly MenuItem[]): HTMLElement {
  const screen = panel(
    'pause',
    el('h2', { textContent: title }),
    el('p', { className: 'hint', textContent: note }),
    ...items.map(({ label, onClick }, i) => button(label, onClick, i === 0 ? 'primary' : '')),
  );
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', title);
  return screen;
}

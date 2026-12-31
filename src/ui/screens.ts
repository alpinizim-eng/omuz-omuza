import { ERROR_TEXTS, type NetErrorCode } from '../net/errors';
import { NAME_MAX, type RoomState } from '../net/protocol';
import { CODE_LENGTH, isRoomCode, normalizeRoomCode } from '../net/roomCode';
import { CHARACTERS, drawPortrait } from '../render/characters';
import { MAX_PLAYERS, MIN_PLAYERS } from '../sim/constants';
import { button, el, setText } from './dom';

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

export interface HomeActions {
  onName(name: string): void;
  onHost(): void;
  onJoin(code: string): void;
  onLocal(): void;
}

export function homeScreen(name: string, actions: HomeActions): HTMLElement {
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
    'home',
    el('h1', { textContent: 'Omuz Omuza' }),
    el('p', {
      className: 'lead',
      textContent: 'Anahtarı al, kapıyı aç, hep birlikte çık. 2-4 kişi, herkes kendi bilgisayarında.',
    }),
    nameField(name, actions.onName),
    button('Oda Kur', actions.onHost, 'primary'),
    form,
    el('hr'),
    button('Aynı Ekranda Oyna', actions.onLocal),
  );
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

export interface LobbyActions {
  onName(name: string): void;
  onReady(ready: boolean): void;
  onStart(): void;
  onLeave(): void;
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
    drawPortrait(portrait, i);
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

export function pauseScreen(note: string, items: readonly MenuItem[]): HTMLElement {
  const screen = panel(
    'pause',
    el('h2', { textContent: 'Menü' }),
    el('p', { className: 'hint', textContent: note }),
    ...items.map(({ label, onClick }, i) => button(label, onClick, i === 0 ? 'primary' : '')),
  );
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Menü');
  return screen;
}

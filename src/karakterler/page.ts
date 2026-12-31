import type { Ctx } from './geom';
import { ACTIONS, Performer, cycleOf, type Action, type Rig, type Who } from './rig';
import { ACTION_NAMES, CAST, STYLES, drawActor, type Style } from './styles';

/** Karakter tasarımı sayfası. Oyunun koduna dokunmaz; yalnızca üç stili sergiler. */

const WHO: readonly Who[] = [0, 1, 2, 3];
const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// --- Sahne ---

/** Ekranda görünürken her karede çizilen bir canvas. */
interface Stage {
  canvas: HTMLCanvasElement;
  visible: boolean;
  /** Son çizimden beri geçen süre; düşük kare hızlı stiller bunu biriktirir. */
  waiting: number;
  fps: number;
  paint(ctx: Ctx, width: number, height: number, dt: number): void;
}

const stages: Stage[] = [];
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const stage = stages.find((s) => s.canvas === entry.target);
    if (stage) stage.visible = entry.isIntersecting;
  }
});

function addStage(canvas: HTMLCanvasElement, fps: number, paint: Stage['paint']): void {
  stages.push({ canvas, visible: false, waiting: 1, fps, paint });
  observer.observe(canvas);
}

function render(stage: Stage, dt: number): void {
  stage.waiting += dt;
  if (stage.waiting < 1 / stage.fps - 0.002) return;
  const { canvas } = stage;
  const dpr = Math.min(window.devicePixelRatio, 2.5);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (w === 0) return;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  stage.paint(ctx, w, h, Math.min(stage.waiting, 0.12));
  stage.waiting = 0;
}

/** Kaç birim yükseklik görünsün: zıplayan ve yaprağı uzun olan da sığar. */
const VIEW_UNITS = 212;
const GROUND_UNITS = 20;

function paintActor(ctx: Ctx, style: Style, rig: Rig, width: number, height: number): void {
  const k = Math.min(height / VIEW_UNITS, width / 178);
  ctx.save();
  ctx.translate(width / 2 - (rig.action === 'itme' ? 29 * k : 0), height - GROUND_UNITS * k);
  ctx.scale(k, k);
  if (rig.action === 'itme') paintCrate(ctx, style, rig);
  drawActor(ctx, style, rig);
  ctx.restore();
}

/** İtme animasyonundaki kasa, her stilin kendi diliyle. */
function paintCrate(ctx: Ctx, style: Style, rig: Rig): void {
  const x = 61 + Math.sin(rig.time * 4.2) * 1.6;
  ctx.save();
  ctx.translate(x, 0);
  if (style.id === 'a') {
    const g = ctx.createLinearGradient(0, -70, 60, 0);
    g.addColorStop(0, '#e3b585');
    g.addColorStop(1, '#8d5a3c');
    ctx.fillStyle = 'rgba(30, 10, 34, 0.25)';
    ctx.beginPath();
    ctx.ellipse(33, 1, 42, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(0, -70, 66, 70, 14);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.roundRect(8, -64, 40, 9, 5);
    ctx.fill();
  } else if (style.id === 'b') {
    ctx.fillStyle = '#c98a4b';
    ctx.strokeStyle = '#1d1022';
    ctx.lineWidth = 4.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.rect(1, -70, 64, 69);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -66);
    ctx.lineTo(62, -4);
    ctx.moveTo(62, -66);
    ctx.lineTo(4, -4);
    ctx.stroke();
  } else {
    ctx.shadowColor = 'rgba(28, 12, 30, 0.4)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#a5794f';
    ctx.fillRect(0, -70, 66, 70);
    ctx.fillStyle = '#c4976a';
    ctx.fillRect(7, -63, 52, 56);
    ctx.fillStyle = '#e0ba8c';
    ctx.fillRect(28, -70, 10, 70);
  }
  ctx.restore();
}

// --- 1. Büyük boy, yan yana ---

/** "Sırayla" seçiliyken hareketlerin sırası ve süresi. */
const TOUR: readonly [Action, number][] = [
  ['nefes', 6],
  ['yurume', 3.4],
  ['ziplama', cycleOf('ziplama') * 2],
  ['itme', 3.4],
  ['olme', cycleOf('olme')],
  ['kirpma', 3],
];

const heroes: Performer[] = [];
let chosen: Action | 'sirayla' = 'sirayla';
let tourStep = 0;
let tourTime = 0;
let speed = 1;
let running = !matchMedia('(prefers-reduced-motion: reduce)').matches;

function setHeroAction(action: Action): void {
  for (const hero of heroes) hero.restart(action);
  // Durdurulmuşken de seçilen hareketin ilk karesi görünsün.
  for (const stage of stages) stage.waiting = 1;
  find('simdi').textContent = ACTION_NAMES[action];
}

function buildHeroes(): void {
  const grid = find('buyuk');
  for (const style of STYLES) {
    grid.append(
      el(
        'header',
        { className: 'style-head' },
        el('span', { className: 'letter', textContent: style.letter }),
        el('h3', { textContent: style.name }),
        el('p', { textContent: style.lead }),
      ),
    );
  }
  for (const who of WHO) {
    const { name, nature } = CAST[who]!;
    for (const style of STYLES) {
      const performer = new Performer(who, 'nefes');
      heroes.push(performer);
      const canvas = el('canvas', { className: `hero stage-${style.id}` });
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${name}, ${style.name} stilinde`);
      grid.append(
        el('figure', {}, canvas, el('figcaption', {}, el('strong', { textContent: name }), ` ${nature}`)),
      );
      addStage(canvas, style.fps, (ctx, w, h, dt) => {
        paintActor(ctx, style, performer.update(dt * speed), w, h);
      });
    }
  }
}

function buildControls(): void {
  const bar = find('hareketler');
  const buttons = new Map<string, HTMLButtonElement>();
  const choose = (action: Action | 'sirayla'): void => {
    chosen = action;
    tourStep = 0;
    tourTime = 0;
    setHeroAction(action === 'sirayla' ? TOUR[0]![0] : action);
    buttons.forEach((b, key) => b.setAttribute('aria-pressed', String(key === action)));
  };
  for (const action of ['sirayla', ...ACTIONS] as const) {
    const label = action === 'sirayla' ? 'Sırayla' : ACTION_NAMES[action];
    const b = el('button', { type: 'button', textContent: label, onclick: () => choose(action) });
    buttons.set(action, b);
    bar.append(b);
  }
  const slow = el('button', { type: 'button', textContent: 'Yavaş çekim' });
  slow.onclick = () => {
    speed = speed === 1 ? 0.3 : 1;
    slow.setAttribute('aria-pressed', String(speed !== 1));
  };
  slow.setAttribute('aria-pressed', 'false');
  const pause = el('button', { type: 'button', textContent: running ? 'Durdur' : 'Oynat' });
  pause.onclick = () => {
    running = !running;
    pause.textContent = running ? 'Durdur' : 'Oynat';
  };
  find('hiz').append(slow, pause);
  choose('sirayla');
}

// --- 2. Oyun boyutunda ---

/** Oyunda çarpışma kutusu 28x36 px; karakterin gövdesi 100 birim. */
const GAME_SCALE = 0.36;
const TILE = 40;

function paintGameScene(ctx: Ctx, w: number, h: number): number {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2b2350');
  sky.addColorStop(0.6, '#6b3f73');
  sky.addColorStop(1, '#d9785f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const floor = h - TILE;
  for (const [color, r, y, step] of [['#7d4470', 95, floor + 42, 142], ['#54335f', 70, floor + 34, 105]] as const) {
    ctx.fillStyle = color;
    for (let x = 0; x < w + r; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tiles = (x: number, y: number, count: number): void => {
    ctx.fillStyle = '#33264a';
    ctx.fillRect(x, y, count * TILE, TILE);
    ctx.fillStyle = '#403159';
    for (let i = 0; i < count; i++) {
      ctx.fillRect(x + i * TILE + 6, y + 16, 12, 6);
      ctx.fillRect(x + i * TILE + 22, y + 27, 12, 6);
    }
    ctx.fillStyle = '#b8683f';
    ctx.fillRect(x, y, count * TILE, 9);
    ctx.fillStyle = '#e9a15b';
    ctx.fillRect(x, y, count * TILE, 5);
  };
  tiles(0, floor, Math.ceil(w / TILE));
  tiles(w - 3 * TILE, floor - 2 * TILE, 3);
  return floor;
}

function buildGameSize(): void {
  const row = find('oyun-boyu');
  for (const style of STYLES) {
    const canvas = el('canvas', { className: 'scene' });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${style.name} stilinde dört karakter, oyundaki boyutunda`);
    row.append(el('figure', {}, canvas, el('figcaption', {}, el('strong', { textContent: `${style.letter}) ${style.name}` }))));
    // Üst sırada durup zıplayanlar, altta yürüyüp itenler.
    const still = WHO.map((who) => new Performer(who, 'nefes', who * 0.8));
    const walkers = WHO.map((who) => new Performer(who, 'yurume', who * 0.3));
    const jumper = new Performer(3, 'ziplama');
    const pusher = [new Performer(0, 'itme'), new Performer(2, 'itme', 0.4)];
    addStage(canvas, style.fps, (ctx, w, h, dt) => {
      const floor = paintGameScene(ctx, w, h);
      const put = (p: Performer, x: number, y: number): void => {
        const rig = p.update(dt * speed);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(GAME_SCALE, GAME_SCALE);
        drawActor(ctx, style, rig);
        ctx.restore();
      };
      still.forEach((p, i) => put(p, 34 + i * 46, floor));
      const lane = w - 3 * TILE;
      walkers.slice(0, 2).forEach((p, i) => put(p, lane + 22 + ((p.time * 26 + i * 40) % (3 * TILE - 44)), floor - 2 * TILE));
      put(jumper, lane - 30, floor);
      const bx = w - 38;
      ctx.fillStyle = '#5c4a3f';
      ctx.beginPath();
      ctx.roundRect(bx, floor - 38, 38, 38, 6);
      ctx.fill();
      ctx.fillStyle = '#a27c58';
      ctx.beginPath();
      ctx.roundRect(bx + 3, floor - 35, 32, 32, 4);
      ctx.fill();
      pusher.forEach((p, i) => put(p, bx - 17 - i * 29, floor));
    });
  }
}

// --- 3. Siluet ---

const shadow = document.createElement('canvas');

function paintSilhouette(ctx: Ctx, style: Style, rig: Rig, x: number, y: number, k: number): void {
  // Karakter ayrı bir yüzeye çizilip tek renge boyanır.
  const scale = ctx.getTransform().a;
  const size = Math.ceil(210 * k * scale);
  shadow.width = shadow.height = size;
  const s = shadow.getContext('2d')!;
  s.setTransform(k * scale, 0, 0, k * scale, size / 2, size * 0.84);
  style.draw(s, rig);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#1d1022';
  s.fillRect(-105, -190, 210, 260);
  const side = size / scale;
  ctx.drawImage(shadow, x - side / 2, y - side * 0.84, side, side);
}

function buildSilhouettes(): void {
  const row = find('siluet');
  for (const style of STYLES) {
    const canvas = el('canvas', { className: 'silhouette' });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${style.name} stilinde siluetler`);
    row.append(el('figure', {}, canvas, el('figcaption', {}, el('strong', { textContent: `${style.letter}) ${style.name}` }))));
    const cast = WHO.map((who) => new Performer(who, 'nefes'));
    addStage(canvas, style.fps, (ctx, w, h, dt) => {
      const rigs = cast.map((p): Rig => ({ ...p.update(dt * speed), shadow: false }));
      const k = Math.min(w / 4 / 134, (h - 60) / 158);
      rigs.forEach((rig, i) => {
        paintSilhouette(ctx, style, rig, (w / 4) * (i + 0.5), h - 62, k);
        paintSilhouette(ctx, style, rig, (w / 4) * (i + 0.5), h - 10, GAME_SCALE);
      });
    });
  }
}

// --- 4. Bütün animasyonlar ---

function buildSheets(): void {
  const box = find('tablolar');
  for (const style of STYLES) {
    const table = el('div', { className: `sheet stage-${style.id}` });
    table.append(el('span', {}));
    for (const action of ACTIONS) table.append(el('b', { textContent: ACTION_NAMES[action] }));
    for (const who of WHO) {
      table.append(el('b', { className: 'who', textContent: CAST[who]!.name }));
      for (const action of ACTIONS) {
        const canvas = el('canvas', {});
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${CAST[who]!.name}: ${ACTION_NAMES[action]}`);
        table.append(canvas);
        const performer = new Performer(who, action);
        addStage(canvas, Math.min(style.fps, 30), (ctx, w, h, dt) => {
          const rig = performer.update(dt * speed);
          if (action === 'kirpma') paintCloseUp(ctx, style, rig, w, h);
          else paintActor(ctx, style, rig, w, h);
        });
      }
    }
    box.append(el('h3', { textContent: `${style.letter}) ${style.name}` }), el('div', { className: 'scroll' }, table));
  }
}

/** Göz kırpma küçükken seçilmez; yüze yaklaşılır. */
function paintCloseUp(ctx: Ctx, style: Style, rig: Rig, w: number, h: number): void {
  const k = w / 104;
  const eyes = [
    [46, 66, 60],
    [70, 84, 84],
    [50, 58, 54],
    [66, 82, 76],
  ][rig.who]![STYLES.indexOf(style)]!;
  ctx.save();
  // Büyüteçten bakar gibi yuvarlak.
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.46, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h * 0.46 + eyes * k);
  ctx.scale(k, k);
  drawActor(ctx, style, rig);
  ctx.restore();
}

// --- Döngü ---

buildHeroes();
buildControls();
buildGameSize();
buildSilhouettes();
buildSheets();

let last = performance.now();
let first = true;
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (running && chosen === 'sirayla') {
    tourTime += dt * speed;
    if (tourTime > TOUR[tourStep]![1]) {
      tourTime = 0;
      tourStep = (tourStep + 1) % TOUR.length;
      setHeroAction(TOUR[tourStep]![0]);
    }
  }
  // Durdurulmuşken de boyut değişebilir; ilk karede ve görünür olunca bir kez çizilir.
  for (const stage of stages) if (stage.visible) render(stage, running || first ? dt : 0);
  if (stages.some((s) => s.visible)) first = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

import { COUNTDOWN_TICKS, ENDLESS_LIVES, TILE, WINS_FOR_MATCH } from '../sim/constants';
import type { GameState } from '../sim/game';
import type { Level } from '../sim/level';
import { exitBox } from '../sim/mechanisms';
import type { Aabb } from '../sim/physics';
import type { WorldState } from '../sim/state';
import { HUD_H, VIEW_H, VIEW_W, type CameraView } from './camera';
import { CHARACTERS, REST, drawCharacter } from './characters';
import { LAST_WORDS, drawDemise, pitArc } from './demise';
import { drawEmote } from './emotes';
import {
  FONT,
  bubble,
  drawBlock,
  drawButton,
  drawDoorLegs,
  drawExit,
  drawGate,
  drawKey,
  drawPlatform,
  drawSpikes,
} from './props';
import { headingOf, resultsOf, scoreText, statusLines } from './captions';
import {
  drawChaseBar,
  drawCountdown,
  drawCrumbles,
  drawDrops,
  drawFinish,
  drawGrater,
  drawHearts,
  drawHoldRing,
  drawWins,
} from './modes';
import { drawResults } from './results';
import {
  drawDarkness,
  drawMoonTalk,
  drawSurpriseBehind,
  drawSurpriseFront,
  drawSurpriseOverlay,
  drawTurtle,
  moonPosition,
  surprisePose,
} from './surprises';
import { TRANSITION_CLOSE, TRANSITION_TICKS, type GameView, type Transition } from './view';
import { fitViewport } from './viewport';

/** Alt alta karolar bu kadar üst üste biner; kesirli ölçekte aralarından arka plan sızmasın. */
const SEAM = 0.5;
const CREAM = '#fff4e0';
/** İpucu bölüm başında bu kadar tick görünür. */
const HINT_TICKS = 480;

/** Çizilecek bir an: dünya ve ona bakan kamera. */
export interface Snapshot {
  world: WorldState;
  camera: CameraView;
}

export interface Hud {
  /** Oyuncu sırasına göre isim ve altındaki kısa bilgi. */
  players: readonly { name: string; detail: string; offline?: boolean; you?: boolean }[];
  /** Sağ üstteki iki satır. */
  hints: readonly [string, string];
  /** Karakterlerin üstünde isimleri yazsın mı. */
  nameTags: boolean;
  /** Bölüm bitince sonuçlarda yazan süre ve rekor bilgisi. */
  result?: string;
  /** Başların üstündeki tepkiler; `age` belireli geçen tick'tir. */
  emotes?: readonly { player: number; emote: number; age: number }[];
}

/** Bir sahnenin çizimi için gereken her şey. */
interface Scene {
  level: Level;
  previous: Snapshot;
  current: Snapshot;
  /** İki tick arasındaki konum, 0-1. */
  alpha: number;
  /** `null` ise bilgi şeridi çizilmez (menü arka planı). */
  hud: Hud | null;
}

function mix(from: Aabb | undefined, to: Aabb, alpha: number): Aabb {
  if (!from) return to;
  const at = (a: number, b: number): number => a + (b - a) * alpha;
  return { x: at(from.x, to.x), y: at(from.y, to.y), w: at(from.w, to.w), h: at(from.h, to.h) };
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tarayıcı 2D canvas desteklemiyor');
    this.ctx = ctx;
  }

  draw(view: GameView, alpha: number, hud: Hud | null): void {
    const { canvas, ctx } = this;
    const { level, previous, current, transition, game } = view;
    if (!level || !previous || !current || !game) return;
    const fit = fitViewport(
      canvas.clientWidth,
      canvas.clientHeight,
      window.devicePixelRatio,
      VIEW_W,
      VIEW_H,
    );
    // Boyut atamak canvas'ı sıfırlar; yalnızca değişince yapılır.
    if (canvas.width !== fit.pixelWidth) canvas.width = fit.pixelWidth;
    if (canvas.height !== fit.pixelHeight) canvas.height = fit.pixelHeight;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(fit.scale, 0, 0, fit.scale, fit.offsetX, fit.offsetY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();

    const closing = transition?.from && transition.tick < TRANSITION_CLOSE ? transition.from : null;
    if (closing) {
      const { snapshot } = closing;
      const old = { level: closing.level, previous: snapshot, current: snapshot, alpha: 1, hud: null };
      this.drawScene(old, view);
    } else {
      this.drawScene({ level, previous, current, alpha, hud }, view);
    }
    if (transition && hud) this.drawTransition(transition, game);
    ctx.restore();
  }

  private drawScene(scene: Scene, view: GameView): void {
    const { ctx } = this;
    const { level, hud } = scene;
    const { world } = scene.current;
    const camera = mix(scene.previous.camera, scene.current.camera, scene.alpha);
    this.drawBackground(scene, camera);

    ctx.save();
    const zoom = VIEW_W / camera.w;
    const shake = view.shakeOffset;
    ctx.translate(shake.x, shake.y);
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);
    this.drawWorld(scene, camera, view);
    ctx.restore();

    drawSurpriseOverlay(ctx, level, world);
    if (hud && view.game) {
      this.drawHud(scene, hud, view.game);
      drawChaseBar(ctx, level, world);
      if (level.versus) drawCountdown(ctx, world.time);
      const names = hud.players.map((p) => p.name);
      const results = resultsOf(view.game, names, hud.result);
      if (results) drawResults(ctx, world, results, names);
    }
    view.particles.drawScreen(ctx);
  }

  /** Eski sahne daralan bir delikte kapanır, yenisi bölüm adıyla açılır. */
  private drawTransition({ from, tick }: Transition, game: GameState): void {
    const { ctx } = this;
    const { kicker, title } = headingOf(game);
    const full = 780;
    const closing = from !== null && tick < TRANSITION_CLOSE;
    const progress = closing
      ? 1 - tick / TRANSITION_CLOSE
      : Math.min(1, Math.max(0, (tick - TRANSITION_CLOSE - 12) / 22));
    const radius = full * progress * progress;
    if (radius < full) {
      ctx.fillStyle = '#1c1330';
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_W, VIEW_H);
      ctx.ellipse(VIEW_W / 2, VIEW_H / 2, radius * 1.08, radius, 0, 0, Math.PI * 2, true);
      ctx.fill();
    }
    if (closing) return;

    const appear = Math.min(1, (tick - (from ? TRANSITION_CLOSE : 0)) / 10);
    const leave = Math.min(1, (TRANSITION_TICKS - tick) / 22);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(appear, leave));
    ctx.translate(VIEW_W / 2, VIEW_H / 2 - 30 + (1 - appear) * 24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#1c1330';
    ctx.font = `700 24px ${FONT}`;
    ctx.strokeText(kicker, 0, -48);
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(kicker, 0, -48);
    ctx.font = `800 60px ${FONT}`;
    ctx.strokeText(title, 0, 6);
    ctx.fillStyle = CREAM;
    ctx.fillText(title, 0, 6);
    ctx.restore();
  }

  private drawBackground({ level, current }: Scene, camera: CameraView): void {
    const { ctx } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#2b2350');
    sky.addColorStop(0.6, '#6b3f73');
    sky.addColorStop(1, '#d9785f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = '#f7d9a0';
    ctx.beginPath();
    const moon = moonPosition(level, current.world);
    ctx.arc(moon.x, moon.y, 58, 0, Math.PI * 2);
    ctx.fill();

    // Omuz omuza duran tepeler; uzaktakiler kamerayla daha yavaş kayar.
    const hills = (color: string, base: number, radius: number, depth: number): void => {
      ctx.fillStyle = color;
      const gap = radius * 1.5;
      const shift = (((camera.x * depth) % gap) + gap) % gap;
      for (let x = -shift; x < VIEW_W + radius; x += gap) {
        ctx.beginPath();
        ctx.arc(x, base, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    hills('#7d4470', VIEW_H + 30, 190, 0.1);
    hills('#54335f', VIEW_H + 10, 140, 0.25);
    drawMoonTalk(ctx, level, current.world);
  }

  private drawWorld(scene: Scene, camera: CameraView, view: GameView): void {
    const { level, previous, current, alpha, hud } = scene;
    const { ctx } = this;
    const { world } = current;
    const before = previous.world;

    // Boşluklar dibe doğru kararır ki zemin sanılmasın.
    const abyss = ctx.createLinearGradient(0, level.height - 2.5 * TILE, 0, level.height);
    abyss.addColorStop(0, 'rgba(13, 8, 24, 0)');
    abyss.addColorStop(0.7, 'rgba(13, 8, 24, 0.95)');
    ctx.fillStyle = abyss;
    ctx.fillRect(0, level.height - 2.5 * TILE, level.width, 2.5 * TILE);

    drawSurpriseBehind(ctx, level, world);
    if (level.finish) drawFinish(ctx, level.finish, level.height - 2 * TILE);
    const exit = exitBox(level, world);
    if (exit) {
      if (exit.x !== exitBox(level, before)?.x) {
        drawDoorLegs(ctx, exit, world.tick);
        drawExit(ctx, { ...exit, y: exit.y - 8 }, world);
      } else {
        drawExit(ctx, exit, world);
      }
    }
    level.platforms.forEach((def, i) => {
      const p = world.platforms[i]!;
      const box = mix(before.platforms[i], p, alpha);
      drawPlatform(ctx, level, def, box, p.riders, world);
      if (level.surprise?.kind === 'kaplumbaga' && i === 0) drawTurtle(ctx, box, world.surprise);
    });
    level.gates.forEach((def, i) => {
      drawGate(ctx, level, def, mix(before.gates[i], world.gates[i]!, alpha));
    });
    level.spikes.forEach((spike) => drawSpikes(ctx, spike));
    this.drawTiles(level, camera);
    drawCrumbles(ctx, level, world);
    if (level.versus === 'damla') drawDrops(ctx, level, world);
    level.buttons.forEach((def, i) => {
      drawButton(ctx, level, def, world.buttons[i]!);
    });
    level.blocks.forEach((def, i) => {
      const b = world.blocks[i]!;
      drawBlock(ctx, mix(before.blocks[i], b, alpha), def.players, b.pushers, world);
    });
    const tags: { name: string; x: number; y: number }[] = [];
    const lastWords: { text: string; x: number; y: number }[] = [];
    world.players.forEach((p, i) => {
      if (p.inside || p.out) return;
      const { x, y } = mix(before.players[i], p, alpha);
      const player = hud?.players[i];
      const fell = p.dead && p.y > level.height;
      const footX = x + p.w / 2;
      const footY = fell ? pitArc(world.statusTicks, level.height) : y + p.h;
      ctx.save();
      ctx.globalAlpha = player?.offline ? 0.45 : 1;
      ctx.translate(footX, footY);
      if (p.dead) {
        drawDemise(ctx, i, world.statusTicks, p.facing);
      } else {
        const pose = surprisePose(view.animator.pose(world, i), level, world, i);
        drawCharacter(ctx, CHARACTERS[i]!, pose);
      }
      ctx.restore();
      if (p.dead) lastWords.push({ text: LAST_WORDS[i]!, x: footX, y: footY - 50 });
      else if (hud?.nameTags && player) tags.push({ name: player.name, x: footX, y: y - 20 });
    });
    this.drawNameTags(tags);
    if (world.key && !world.key.used) {
      drawKey(ctx, mix(before.key ?? undefined, world.key, alpha), world.tick);
    }
    view.particles.drawWorld(ctx);
    for (const { text, x, y } of lastWords) bubble(ctx, x, y, text);
    drawSurpriseFront(ctx, level, world, exit);
    for (const { player, emote, age } of hud?.emotes ?? []) {
      const p = world.players[player];
      if (!p) continue;
      // Kapıdan giren de kapının üstünden seslenebilir.
      const box = p.inside && exit ? exit : mix(before.players[player], p, alpha);
      drawEmote(ctx, emote, age, box.x + box.w / 2, box.y - (hud?.nameTags ? 42 : 10));
    }
    drawDarkness(ctx, level, world, camera);
    const holder = world.key?.holder ?? -1;
    if (level.versus === 'kapmaca' && holder !== -1) {
      const p = mix(before.players[holder], world.players[holder]!, alpha);
      const y = p.y - (hud?.nameTags ? 52 : 34);
      drawHoldRing(ctx, world.versus!.scores[holder]!, p.x + p.w / 2, y);
    }
    if (level.chaseSpeed > 0) {
      const x = before.chaser + (world.chaser - before.chaser) * alpha;
      drawGrater(ctx, x, level.height, world.tick, camera);
    }
  }

  /** İsimleri karakterlerin üstüne yazar; üst üste binecek olanı bir satır yukarı alır. */
  private drawNameTags(tags: { name: string; x: number; y: number }[]): void {
    const { ctx } = this;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(24, 16, 38, 0.8)';
    ctx.fillStyle = CREAM;
    const placed: { x: number; y: number; half: number }[] = [];
    // Alttakinden başlanır ki kulede herkesin adı kendi hizasında kalsın.
    for (const { name, x, y: wanted } of [...tags].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const half = ctx.measureText(name).width / 2 + 4;
      let y = wanted;
      const clash = () =>
        placed.find((t) => Math.abs(t.x - x) < t.half + half && Math.abs(t.y - y) < 15);
      for (let other = clash(); other; other = clash()) y = other.y - 15;
      placed.push({ x, y, half });
      ctx.strokeText(name, x, y);
      ctx.fillText(name, x, y);
    }
  }

  private drawTiles({ tiles, height }: Level, camera: CameraView): void {
    const { ctx } = this;
    const covered = (x: number, y: number): boolean =>
      tiles.some((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h);

    for (const s of tiles) {
      if (s.x > camera.x + camera.w || s.x + s.w < camera.x) continue;
      ctx.fillStyle = '#33264a';
      ctx.fillRect(s.x, s.y, s.w, s.h + (s.y + s.h < height ? SEAM : 0));
      const end = s.x + s.w;
      let surfaceStart: number | null = null;
      for (let x = s.x; x < end; x += TILE) {
        ctx.fillStyle = '#403159';
        ctx.fillRect(x + 6, s.y + 16, 12, 6);
        ctx.fillRect(x + 22, s.y + 27, 12, 6);

        // Üstü açık karoların yüzeyi, ek yeri görünmesin diye tek parça çizilir.
        const exposed = s.y > 0 && !covered(x, s.y - 1);
        if (exposed) surfaceStart ??= x;
        if (surfaceStart !== null && (!exposed || x + TILE >= end)) {
          const width = (exposed ? end : x) - surfaceStart;
          ctx.fillStyle = '#b8683f';
          ctx.fillRect(surfaceStart, s.y, width, 9);
          ctx.fillStyle = '#e9a15b';
          ctx.fillRect(surfaceStart, s.y, width, 5);
          surfaceStart = null;
        }
      }
    }
  }

  private drawHud(scene: Scene, hud: Hud, game: GameState): void {
    const { ctx } = this;
    const { world } = scene.current;
    ctx.fillStyle = 'rgba(24, 16, 38, 0.86)';
    ctx.fillRect(0, 0, VIEW_W, HUD_H);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM;
    ctx.font = `700 18px ${FONT}`;
    const [title, subtitle] = statusLines(game);
    ctx.fillText(title, 20, 19);
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText(subtitle, 20, 40);
    if (game.run) drawHearts(ctx, game.run.lives, ENDLESS_LIVES, 130, 40);

    hud.players.forEach((player, i) => {
      const character = CHARACTERS[i]!;
      ctx.globalAlpha = player.offline ? 0.5 : 1;
      const x = 250 + i * 200;
      ctx.save();
      ctx.translate(x + 14, 49);
      ctx.scale(0.92, 0.92);
      drawCharacter(ctx, character, REST);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.fillStyle = CREAM;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(player.name + (player.you ? ' (sen)' : ''), x + 38, 20);
      ctx.font = `500 14px ${FONT}`;
      // Mini oyunda puan, geri sayım bitene dek ise tuşlar yazar.
      const scoring = game.match && world.time > COUNTDOWN_TICKS && !player.offline;
      ctx.fillText(scoring ? scoreText(game, i) : player.detail, x + 38, 39);
      if (game.match) drawWins(ctx, game.match.wins[i]!, WINS_FOR_MATCH, x + 128, 38, 6.5);
      ctx.globalAlpha = 1;
    });

    ctx.textAlign = 'right';
    ctx.font = `500 14px ${FONT}`;
    ctx.fillStyle = CREAM;
    ctx.fillText(hud.hints[0], VIEW_W - 20, 19);
    ctx.fillText(hud.hints[1], VIEW_W - 20, 40);

    const { hint } = scene.level;
    const starting = world.attempt === 1 && world.time < HINT_TICKS && world.status === 'playing';
    if (starting && hint && (!game.run || game.levelIndex === 0)) {
      // Kovalamacada şeridin tam altında ilerleme çubuğu durur.
      this.drawHint(hint, game.run ? 32 : 0);
    }
  }

  private drawHint(text: string, below: number): void {
    const { ctx } = this;
    ctx.font = `600 19px ${FONT}`;
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 40;
    ctx.fillStyle = 'rgba(24, 16, 38, 0.8)';
    ctx.beginPath();
    ctx.roundRect((VIEW_W - w) / 2, HUD_H + 18 + below, w, 42, 12);
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.fillText(text, VIEW_W / 2, HUD_H + 40 + below);
  }
}

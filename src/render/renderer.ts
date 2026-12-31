import { TILE } from '../sim/constants';
import type { Level } from '../sim/level';
import type { Aabb } from '../sim/physics';
import type { WorldState } from '../sim/state';
import { HUD_H, VIEW_H, VIEW_W, type CameraView } from './camera';
import { CHARACTERS, drawCharacter } from './characters';
import {
  FONT,
  drawBlock,
  drawButton,
  drawExit,
  drawGate,
  drawKey,
  drawPlatform,
  drawSpikes,
} from './props';
import { fitViewport } from './viewport';

/** Alt alta karolar bu kadar üst üste biner; kesirli ölçekte aralarından arka plan sızmasın. */
const SEAM = 0.5;
const CONTROLS = ['A / D / W', '← / → / ↑', 'J / L / I', 'Gamepad'];
const CREAM = '#fff4e0';

/** Çizilecek bir an: dünya ve ona bakan kamera. */
export interface Snapshot {
  world: WorldState;
  camera: CameraView;
}

export interface Scene {
  level: Level;
  levelNumber: number;
  levelCount: number;
  previous: Snapshot;
  current: Snapshot;
  /** İki tick arasındaki konum, 0-1. */
  alpha: number;
  gamepadConnected: boolean;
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

  draw(scene: Scene): void {
    const { canvas, ctx } = this;
    const view = fitViewport(
      canvas.clientWidth,
      canvas.clientHeight,
      window.devicePixelRatio,
      VIEW_W,
      VIEW_H,
    );
    // Boyut atamak canvas'ı sıfırlar; yalnızca değişince yapılır.
    if (canvas.width !== view.pixelWidth) canvas.width = view.pixelWidth;
    if (canvas.height !== view.pixelHeight) canvas.height = view.pixelHeight;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.offsetX, view.offsetY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();

    const camera = mix(scene.previous.camera, scene.current.camera, scene.alpha);
    this.drawBackground(camera);

    ctx.save();
    const zoom = VIEW_W / camera.w;
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);
    this.drawWorld(scene, camera);
    ctx.restore();

    this.drawHud(scene);
    ctx.restore();
  }

  private drawBackground(camera: CameraView): void {
    const { ctx } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#2b2350');
    sky.addColorStop(0.6, '#6b3f73');
    sky.addColorStop(1, '#d9785f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = '#f7d9a0';
    ctx.beginPath();
    ctx.arc(VIEW_W * 0.42, VIEW_H * 0.62, 58, 0, Math.PI * 2);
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
  }

  private drawWorld({ level, previous, current, alpha }: Scene, camera: CameraView): void {
    const { ctx } = this;
    const { world } = current;
    const before = previous.world;

    // Boşluklar dibe doğru kararır ki zemin sanılmasın.
    const abyss = ctx.createLinearGradient(0, level.height - 2.5 * TILE, 0, level.height);
    abyss.addColorStop(0, 'rgba(13, 8, 24, 0)');
    abyss.addColorStop(0.7, 'rgba(13, 8, 24, 0.95)');
    ctx.fillStyle = abyss;
    ctx.fillRect(0, level.height - 2.5 * TILE, level.width, 2.5 * TILE);

    if (level.exit) drawExit(ctx, level.exit, world);
    level.platforms.forEach((def, i) => {
      const p = world.platforms[i]!;
      drawPlatform(ctx, level, def, mix(before.platforms[i], p, alpha), p.riders, world);
    });
    level.gates.forEach((def, i) => {
      drawGate(ctx, level, def, mix(before.gates[i], world.gates[i]!, alpha));
    });
    level.spikes.forEach((spike) => drawSpikes(ctx, spike));
    this.drawTiles(level, camera);
    level.buttons.forEach((def, i) => {
      drawButton(ctx, level, def, world.buttons[i]!.pressed);
    });
    level.blocks.forEach((def, i) => {
      const b = world.blocks[i]!;
      drawBlock(ctx, mix(before.blocks[i], b, alpha), def.players, b.pushers, world);
    });
    world.players.forEach((p, i) => {
      if (p.inside) return;
      const { x, y } = mix(before.players[i], p, alpha);
      drawCharacter(ctx, CHARACTERS[i]!, p, x, y);
    });
    if (world.key && !world.key.used) {
      drawKey(ctx, mix(before.key ?? undefined, world.key, alpha), world.tick);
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

  private drawHud(scene: Scene): void {
    const { ctx } = this;
    const { world } = scene.current;
    ctx.fillStyle = 'rgba(24, 16, 38, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, HUD_H);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = CREAM;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(`${scene.levelNumber}/${scene.levelCount}  ${scene.level.name}`, 20, 19);
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText(`${world.attempt}. deneme`, 20, 40);

    world.players.forEach((_, i) => {
      const character = CHARACTERS[i]!;
      const x = 250 + i * 200;
      ctx.fillStyle = character.body;
      ctx.beginPath();
      ctx.roundRect(x, 13, 30, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#2a1f33';
      ctx.textAlign = 'center';
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(String(i + 1), x + 15, 29);
      ctx.textAlign = 'left';
      ctx.fillStyle = CREAM;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(character.name, x + 38, 20);
      ctx.font = `500 14px ${FONT}`;
      const waiting = i === 3 && !scene.gamepadConnected;
      ctx.fillText(waiting ? 'Bir tuşa bas' : CONTROLS[i]!, x + 38, 39);
    });

    ctx.textAlign = 'right';
    ctx.font = `500 14px ${FONT}`;
    ctx.fillStyle = CREAM;
    ctx.fillText('2 · 3 · 4: oyuncu sayısı', VIEW_W - 20, 19);
    ctx.fillText('R: baştan   N: sonraki bölüm', VIEW_W - 20, 40);

    if (world.status === 'complete') this.drawBanner('Bölüm tamam!', 'Omuz omuza başardınız.');
  }

  private drawBanner(title: string, subtitle: string): void {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(24, 16, 38, 0.72)';
    ctx.fillRect(0, VIEW_H / 2 - 80, VIEW_W, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76a';
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 20);
    ctx.fillStyle = CREAM;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(subtitle, VIEW_W / 2, VIEW_H / 2 + 32);
  }
}

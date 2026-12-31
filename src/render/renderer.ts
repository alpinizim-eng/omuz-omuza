import { TILE } from '../sim/constants';
import type { Level } from '../sim/level';
import type { WorldState } from '../sim/world';
import { CHARACTERS, drawCharacter } from './characters';
import { fitViewport } from './viewport';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
/** Alt alta karolar bu kadar üst üste biner; kesirli ölçekte aralarından arka plan sızmasın. */
const SEAM = 0.5;
const CONTROLS = ['A / D / W', '← / → / ↑', 'J / L / I', 'Gamepad'];

export interface Scene {
  level: Level;
  previous: WorldState;
  current: WorldState;
  /** İki tick arasındaki konum, 0-1. */
  alpha: number;
  gamepadConnected: boolean;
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
    const { level } = scene;
    const view = fitViewport(
      canvas.clientWidth,
      canvas.clientHeight,
      window.devicePixelRatio,
      level.width,
      level.height,
    );
    // Boyut atamak canvas'ı sıfırlar; yalnızca değişince yapılır.
    if (canvas.width !== view.pixelWidth) canvas.width = view.pixelWidth;
    if (canvas.height !== view.pixelHeight) canvas.height = view.pixelHeight;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.offsetX, view.offsetY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, level.width, level.height);
    ctx.clip();

    this.drawBackground(level);
    this.drawSolids(level);
    this.drawPlayers(scene);
    this.drawHud(scene);

    ctx.restore();
  }

  private drawBackground({ width, height }: Level): void {
    const { ctx } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#2b2350');
    sky.addColorStop(0.6, '#6b3f73');
    sky.addColorStop(1, '#d9785f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#f7d9a0';
    ctx.beginPath();
    ctx.arc(width * 0.42, height * 0.62, 58, 0, Math.PI * 2);
    ctx.fill();

    // Omuz omuza duran tepeler.
    const hills = (color: string, base: number, radius: number, shift: number): void => {
      ctx.fillStyle = color;
      for (let x = shift; x < width + radius; x += radius * 1.5) {
        ctx.beginPath();
        ctx.arc(x, base, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    hills('#7d4470', height + 30, 190, 40);
    hills('#54335f', height + 10, 140, -30);
  }

  private drawSolids({ solids }: Level): void {
    const { ctx } = this;
    const covered = (x: number, y: number): boolean =>
      solids.some((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h);

    for (const s of solids) {
      ctx.fillStyle = '#33264a';
      ctx.fillRect(s.x, s.y, s.w, s.h + SEAM);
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

  private drawPlayers({ previous, current, alpha }: Scene): void {
    const { ctx } = this;
    current.players.forEach((p, i) => {
      const from = previous.players[i] ?? p;
      const x = from.x + (p.x - from.x) * alpha;
      const y = from.y + (p.y - from.y) * alpha;
      drawCharacter(ctx, CHARACTERS[i]!, p, x, y);
    });
  }

  private drawHud({ level, current, gamepadConnected }: Scene): void {
    const { ctx } = this;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff4e0';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('Omuz Omuza', 64, 76);
    ctx.font = `500 16px ${FONT}`;
    ctx.fillText(level.name, 64, 102);

    current.players.forEach((_, i) => {
      const character = CHARACTERS[i]!;
      const x = 270 + i * 240;
      ctx.fillStyle = character.body;
      ctx.beginPath();
      ctx.roundRect(x, 64, 32, 32, 8);
      ctx.fill();
      ctx.fillStyle = '#2a1f33';
      ctx.textAlign = 'center';
      ctx.font = `700 18px ${FONT}`;
      ctx.fillText(String(i + 1), x + 16, 81);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff4e0';
      ctx.fillText(character.name, x + 42, 71);
      ctx.font = `500 16px ${FONT}`;
      const waiting = i === 3 && !gamepadConnected;
      ctx.fillText(waiting ? 'Gamepad’de bir tuşa bas' : CONTROLS[i]!, x + 42, 92);
    });

    ctx.textAlign = 'center';
    ctx.font = `500 16px ${FONT}`;
    ctx.fillText('2 · 3 · 4: oyuncu sayısı      R: baştan başla', level.width / 2, 700);
  }
}

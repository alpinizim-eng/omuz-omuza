import type { GameEvent } from './events';
import { VIEW_W } from './camera';
import type { Ctx } from './geom';
import { INK } from './ink';

type Shape = 'puff' | 'dot' | 'strip' | 'popcorn' | 'leaf' | 'star';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  angle: number;
  spin: number;
  life: number;
  readonly span: number;
  readonly color: string;
  readonly shape: Shape;
}

const LIMIT = 500;
const DUST = '#fff1d6';
const CONFETTI = ['#f2402f', '#ff8a1f', '#ffd02e', '#8a4fd0', '#9be36b', '#4fd0ea', '#fff4e0'];

/** Kısa ömürlü süsler. Dünyadakiler kamerayla kayar, ekrandakiler (konfeti) kaymaz. */
export class Particles {
  private world: Particle[] = [];
  private screen: Particle[] = [];

  constructor(private readonly random: () => number = Math.random) {}

  get count(): number {
    return this.world.length + this.screen.length;
  }

  clear(): void {
    this.world = [];
    this.screen = [];
  }

  step(): void {
    const advance = (p: Particle): boolean => {
      p.vy += p.gravity;
      p.vx *= 0.97;
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;
      return --p.life > 0;
    };
    this.world = this.world.filter(advance);
    this.screen = this.screen.filter(advance);
  }

  /** Olaya uygun süsleri saçar. */
  react(event: GameEvent): void {
    switch (event.type) {
      case 'jump':
        this.dust(event.x, event.y, 5, 1.2);
        break;
      case 'land':
        this.dust(event.x, event.y, Math.round(4 + event.power * 10), 1 + event.power * 2);
        break;
      case 'step':
        this.dust(event.x, event.y, 1, 0.6);
        break;
      case 'slide':
        this.dust(event.x, event.y, 3, 1);
        break;
      case 'thud':
        this.dust(event.x, event.y, 18, 3);
        break;
      case 'pickup':
        this.stars(event.x, event.y, 9);
        break;
      case 'crumble':
        this.dust(event.x, event.y + 6, 3, 0.8);
        break;
      case 'stage':
        this.confetti(40);
        break;
      case 'key':
      case 'exit':
        this.stars(event.x, event.y, event.type === 'key' ? 10 : 20);
        break;
      case 'enter':
        this.stars(event.x, event.y - 20, 6);
        break;
      case 'death':
        this.splat(event.player, event.x, event.y - 18);
        break;
      case 'complete':
        this.confetti(160);
        break;
    }
  }

  confetti(count: number): void {
    for (let i = 0; i < count; i++) {
      this.add(this.screen, {
        x: this.random() * VIEW_W,
        y: -20 - this.random() * 420,
        vx: this.spread(1.6),
        vy: 1.5 + this.random() * 2,
        gravity: 0.02,
        size: 5 + this.random() * 5,
        life: 260 + this.random() * 160,
        color: this.pick(CONFETTI),
        shape: 'strip',
        spin: this.spread(0.25),
      });
    }
  }

  private dust(x: number, y: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      this.add(this.world, {
        x: x + this.spread(10),
        y: y - 2,
        vx: this.spread(speed),
        vy: -this.random() * 0.7 * speed,
        gravity: -0.012,
        size: 1.8 + this.random() * 3,
        life: 16 + this.random() * 14,
        color: DUST,
        shape: 'puff',
        spin: 0,
      });
    }
  }

  private stars(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 1.5 + this.random() * 1.8;
      this.add(this.world, {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.03,
        size: 3 + this.random() * 3,
        life: 26 + this.random() * 14,
        color: '#ffe27a',
        shape: 'star',
        spin: this.spread(0.2),
      });
    }
  }

  /** Ölen sebzenin cinsine göre saçılanlar: salça, yaprak, uyku tozu ya da patlamış mısır. */
  private splat(player: number, x: number, y: number): void {
    const kinds: { color: string[]; shape: Shape; count: number; size: number; gravity: number }[] = [
      { color: ['#f2402f', '#c9243a', '#ff8468'], shape: 'dot', count: 26, size: 5, gravity: 0.28 },
      { color: ['#4fb345', '#9be36b'], shape: 'leaf', count: 9, size: 8, gravity: 0.1 },
      { color: ['#c193f5', '#e9dcff'], shape: 'puff', count: 12, size: 7, gravity: -0.05 },
      { color: ['#fff8e3', '#ffeeb8'], shape: 'popcorn', count: 24, size: 6, gravity: 0.24 },
    ];
    const kind = kinds[player] ?? kinds[0]!;
    for (let i = 0; i < kind.count; i++) {
      const smoke = kind.gravity < 0;
      this.add(this.world, {
        x: x + this.spread(14),
        y: y - this.random() * 16,
        vx: this.spread(smoke ? 1.2 : 4.5),
        vy: smoke ? -this.random() * 1.5 : -2 - this.random() * 6,
        gravity: kind.gravity,
        size: kind.size * (0.6 + this.random() * 0.7),
        life: 40 + this.random() * 30,
        color: this.pick(kind.color),
        shape: kind.shape,
        spin: this.spread(0.3),
      });
    }
  }

  /** Toz bulutları karakterlerin arkasında, öbür parçalar önünde kalır. */
  drawWorld(ctx: Ctx, layer: 'behind' | 'front'): void {
    for (const p of this.world) if ((p.shape === 'puff') === (layer === 'behind')) drawParticle(ctx, p);
  }

  drawScreen(ctx: Ctx): void {
    for (const p of this.screen) drawParticle(ctx, p);
  }

  private spread(amount: number): number {
    return (this.random() * 2 - 1) * amount;
  }

  private pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.random() * items.length)]!;
  }

  private add(to: Particle[], p: Omit<Particle, 'span' | 'angle'>): void {
    if (this.count >= LIMIT) return;
    to.push({ ...p, span: p.life, angle: this.random() * Math.PI * 2 });
  }
}

function drawParticle(ctx: Ctx, p: Particle): void {
  const fade = Math.min(1, (p.life / p.span) * 1.6);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = fade;
  ctx.fillStyle = p.color;
  ctx.beginPath();
  switch (p.shape) {
    case 'puff':
      // Toz bulutu solmaz, büzülerek kaybolur.
      ctx.globalAlpha = 1;
      ctx.arc(0, 0, p.size * (0.25 + fade * 0.95), 0, Math.PI * 2);
      break;
    case 'dot':
      ctx.ellipse(0, 0, p.size, p.size * 0.75, 0, 0, Math.PI * 2);
      break;
    case 'strip':
      // Dönerken incelip kalınlaşan kâğıt parçası.
      ctx.rect(-p.size / 2, -p.size * 0.35 * Math.cos(p.life / 9), p.size, p.size * 0.7 * Math.cos(p.life / 9));
      break;
    case 'leaf':
      ctx.moveTo(-p.size, 0);
      ctx.quadraticCurveTo(0, -p.size * 0.8, p.size, 0);
      ctx.quadraticCurveTo(0, p.size * 0.8, -p.size, 0);
      ctx.closePath();
      break;
    case 'popcorn':
      for (const [x, y] of [[-0.5, 0], [0.5, 0.1], [0, -0.55], [0.05, 0.45]] as const) {
        ctx.moveTo(x * p.size, y * p.size);
        ctx.arc(x * p.size, y * p.size, p.size * 0.6, 0, Math.PI * 2);
      }
      break;
    case 'star':
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? p.size : p.size * 0.4;
        ctx.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
      }
      ctx.closePath();
      break;
  }
  if (p.shape !== 'strip') {
    // Kontur dolgunun altında kalır; parçalar birleşik görünür.
    ctx.strokeStyle = INK;
    ctx.lineWidth = p.shape === 'puff' ? 2.2 : 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.fill();
  ctx.restore();
}

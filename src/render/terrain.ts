import { TILE } from '../sim/constants';
import type { Level } from '../sim/level';
import type { Aabb } from '../sim/physics';
import { noise, type Ctx } from './geom';
import { INK } from './ink';

/** Zeminin yan yana birkaç sütunluk parçası; kadraja girmeyen parça hiç çizilmez. */
interface Chunk {
  left: number;
  right: number;
  soil: Path2D;
  rim: Path2D;
  stones: Path2D;
  crust: Path2D;
  crustShade: Path2D;
  outline: Path2D;
}

const CHUNK = 12;
const SOIL = '#553252';
const RIM = '#6f4566';
const STONE = '#8b5d7c';
const CRUST = '#ffa94d';
const CRUST_SHADE = '#d9692f';
/** Kenardan içeri doğru açık toprak şeridi. */
const RIM_W = 7;
/** Komşu parçalar bu kadar üst üste biner; kesirli ölçekte aralarından arka plan sızmaz. */
const LAP = 1.5;

const chunksOf = new WeakMap<Level, readonly Chunk[]>();

/** Toprağı bir kez yollara çevirir; bölüm değişmediği sürece aynısı çizilir. */
function build({ tiles, width, height }: Level): readonly Chunk[] {
  const cols = Math.ceil(width / TILE);
  const rows = Math.ceil(height / TILE);
  const filled = new Uint8Array(cols * rows);
  for (const t of tiles) {
    for (let r = Math.round(t.y / TILE); r < (t.y + t.h) / TILE; r++) {
      for (let c = Math.round(t.x / TILE); c < (t.x + t.w) / TILE; c++) filled[r * cols + c] = 1;
    }
  }
  // Haritanın üstü ve altı topraktır: duvarın tepesine ot, zeminin dibine kenar çizilmez.
  const solid = (c: number, r: number): boolean =>
    c >= 0 && c < cols && (r < 0 ? filled[c] === 1 : r >= rows ? filled[(rows - 1) * cols + c] === 1 : filled[r * cols + c] === 1);

  const chunks: Chunk[] = [];
  for (let first = 0; first < cols; first += CHUNK) {
    const end = Math.min(cols, first + CHUNK);
    const chunk: Chunk = {
      left: first * TILE,
      right: end * TILE,
      soil: new Path2D(),
      rim: new Path2D(),
      stones: new Path2D(),
      crust: new Path2D(),
      crustShade: new Path2D(),
      outline: new Path2D(),
    };
    for (let r = 0; r < rows; r++) {
      const y = r * TILE;
      for (let c = first; c < end; c++) {
        if (!solid(c, r)) continue;
        const x = c * TILE;
        // Dolu hücreler yatayda tek dikdörtgendir; aralarından arka plan sızmaz.
        let stop = c;
        while (stop + 1 < end && solid(stop + 1, r)) stop++;
        chunk.soil.rect(x, y, (stop - c + 1) * TILE + (solid(stop + 1, r) ? LAP : 0), TILE + (solid(c, r + 1) ? LAP : 0));
        for (let k = c; k <= stop; k++) detail(chunk, solid, k, r, rows);
        c = stop;
      }
      // Üstü açık hücreler boyunca tek parça kabuk.
      for (let c = first; c < end; c++) {
        if (!solid(c, r) || solid(c, r - 1)) continue;
        let stop = c;
        while (stop + 1 < end && solid(stop + 1, r) && !solid(stop + 1, r - 1)) stop++;
        const lap = solid(stop + 1, r) && !solid(stop + 1, r - 1) ? LAP : 0;
        crust(chunk.crustShade, c, stop + 1, y, 4, lap);
        crust(chunk.crust, c, stop + 1, y, 0, lap);
        c = stop;
      }
    }
    chunks.push(chunk);
  }
  return chunks;
}

/** Hücrenin açık kenarları ve içindeki taşlar. */
function detail(chunk: Chunk, solid: (c: number, r: number) => boolean, c: number, r: number, rows: number): void {
  const [x, y] = [c * TILE, r * TILE];
  // Kenar, aynı doğrultudaki komşusundan başlıyorsa onun çizgisine katılır: uzun duvar tek çizgidir.
  const open = (dc: number, dr: number, along: number): boolean =>
    dc === 0
      ? solid(c + along, r) && (r + dr < 0 || !solid(c + along, r + dr))
      : solid(c, r + along) && !solid(c + dc, r + along);
  const edge = (dc: number, dr: number): void => {
    // Kısa arenada duvarın tepesi görünür; kabuğu yoktur ama konturu kapanır.
    if (solid(c + dc, r + dr) && r + dr >= 0) return;
    const flat = dc === 0;
    if (open(dc, dr, -1) && (flat ? c * TILE > chunk.left : r > 0)) return;
    let length = 1;
    while (open(dc, dr, length) && (flat ? (c + length) * TILE < chunk.right : r + length < rows)) length++;
    const [x1, y1] = [x + (dc > 0 ? TILE : 0), y + (dr > 0 ? TILE : 0)];
    chunk.outline.moveTo(x1, y1);
    chunk.outline.lineTo(x1 + (flat ? length * TILE : 0), y1 + (flat ? 0 : length * TILE));
    if (dc < 0) chunk.rim.rect(x1, y1, RIM_W, length * TILE);
  };
  edge(-1, 0);
  edge(1, 0);
  edge(0, -1);
  edge(0, 1);
  const seed = c * 31 + r * 17;
  if (noise(seed) < 0.62) return;
  const [sx, sy] = [x + 9 + noise(seed + 1) * 16, y + 19 + noise(seed + 2) * 12];
  const size = 0.6 + noise(seed + 3) ** 2;
  chunk.stones.moveTo(sx + 7 * size, sy);
  chunk.stones.ellipse(sx, sy, 7 * size, 4 * size, 0, 0, Math.PI * 2);
}

/** Alt kenarı damla damla sarkan kabuk; `c`-`end` sütunları arası. */
function crust(path: Path2D, c: number, end: number, y: number, lower: number, lap: number): void {
  const step = TILE / 2;
  path.moveTo(c * TILE, y);
  path.lineTo(end * TILE + lap, y);
  path.lineTo(end * TILE + lap, y + 6 + lower);
  path.lineTo(end * TILE, y + 6 + lower);
  for (let x = end * TILE; x > c * TILE; x -= step) {
    const drop = 9 + noise(x / step) * 7 + lower;
    path.bezierCurveTo(x - 3, y + drop, x - step + 3, y + drop, x - step, y + 6 + lower);
  }
  path.closePath();
}

export function drawTerrain(ctx: Ctx, level: Level, view: Aabb): void {
  let chunks = chunksOf.get(level);
  if (!chunks) chunksOf.set(level, (chunks = build(level)));
  const seen = chunks.filter(({ left, right }) => right > view.x - 4 && left < view.x + view.w + 4);
  const layer = (color: string, part: 'soil' | 'rim' | 'stones' | 'crust' | 'crustShade'): void => {
    ctx.fillStyle = color;
    for (const chunk of seen) ctx.fill(chunk[part]);
  };
  layer(SOIL, 'soil');
  layer(RIM, 'rim');
  layer(STONE, 'stones');
  layer(CRUST_SHADE, 'crustShade');
  layer(CRUST, 'crust');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const { outline } of seen) ctx.stroke(outline);
}

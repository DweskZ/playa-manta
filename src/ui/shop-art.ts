import type { ItemId } from '../contracts';

/** Pixel art for the shop, written as text grids: one letter per pixel. */
type Palette = Record<string, string>;

const BOLT = ['....G....', '...GG....', '..GGG....', '.GGGG....', 'GGGGGDDDD', '....DDDD.', '....DDD..', '....DD...', '....D....'];

const TEE = [
  '......KK......KK......',
  '....KKBBK....KBBKK....',
  '..KKBBBBBKKKKBBBBBKK..',
  '.KBBBBBBBBBBBBBBBBBBK.',
  'KBBBBBBBBBBBBBBBBBBBBK',
  'KBBBBKBBBBBBBBBBKBBBBK',
  '.KBBKKBBBBBBBBBBKKBBK.',
  '..KK.KBBBBBBBBBBK.KK..',
  ...Array<string>(10).fill('.....KBBBBBBBBBBK.....'),
  '.....KSSSSSSSSSSK.....',
  '.....KKKKKKKKKKKK.....',
];

const HOODIE = [
  '.......KKKKKKKK.......',
  '......KSSSSSSSSK......',
  '....KKBSSSSSSSSBKK....',
  '..KKBBBBWSSSSWBBBBKK..',
  '.KBBBBBBWBBBBWBBBBBBK.',
  'KBBBBBBBWBBBBWBBBBBBBK',
  'KBBBKBBBBBBBBBBBBKBBBK',
  'KBBBKBBBBBBBBBBBBKBBBK',
  ...Array<string>(6).fill('KBBBKBBBBBBBBBBBBKBBBK'),
  'KBBBKBSSSSSSSSSSBKBBBK',
  'KSSSKBSBBBBBBBBSBKSSSK',
  '.KKKKSBBBBBBBBBBSKKKK.',
  '....KBBBBBBBBBBBBK....',
  '....KSSSSSSSSSSSSK....',
  '....KKKKKKKKKKKKKK....',
];

const CAP = [
  '..........KK..........',
  '.......KKKSSKKK.......',
  '.....KKBBBBBBBBKK.....',
  '....KBBBBBBBBBBBBK....',
  '...KBBBBBBBBBBBBBBK...',
  '...KBBBBBBBBBBBBBBK...',
  '..KBBBBBBBBBBBBBBBBK..',
  '..KBBBBBBBBBBBBBBBBK..',
  '..KBBBBBBBBBBBBBBBBK..',
  '..KBBBBBBBBBBBBBBBBK..',
  '..KBBBBBBBBBBBBBBBBK..',
  '..KBBBBBBBBBBBBBBBBK..',
  '..KKKKKKKKKKKKKKKKKK..',
  '.KSSSSSSSSSSSSSSSSSSK.',
  'KBBBBBBBBBBBBBBBBBBBBK',
  'KEEEEEEEEEEEEEEEEEEEEK',
  '.KKKKKKKKKKKKKKKKKKKK.',
];

const FISH = [
  '........YY......',
  '.....NNNNNN...YY',
  '...NNNNNNNNN.YY.',
  '..NKNNNNNNNNNY..',
  '.NNNLLLLLLNNYY..',
  '..WWWWWWWWW..YY.',
  '....WWYWW.....YY',
];

const BLACK: Palette = { K: '#050505', B: '#2b2b30', S: '#45454d', W: '#f2f2f2', E: '#45454d' };
const LIGHT: Palette = { K: '#3a3a55', B: '#e9e8fb', S: '#c9c7ea' };
const GREEN: Palette = { G: '#3ecf8e', D: '#249361' };
const GOLD: Palette = { G: '#ffd84d', D: '#d99a12' };

const ITEMS: Record<ItemId, { grid: string[]; colors: Palette; bolt: Palette; boltY: number }> = {
  tee: { grid: TEE, colors: BLACK, bolt: GREEN, boltY: 6 },
  tee_light: { grid: TEE, colors: LIGHT, bolt: GREEN, boltY: 6 },
  hoodie: { grid: HOODIE, colors: BLACK, bolt: GREEN, boltY: 5 },
  cap: { grid: CAP, colors: BLACK, bolt: GREEN, boltY: 3 },
  cap_gold: { grid: CAP, colors: { ...BLACK, E: '#ffd84d' }, bolt: GOLD, boltY: 3 },
};

function paint(ctx: CanvasRenderingContext2D, grid: string[], colors: Palette, left: number, top: number): void {
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = colors[row[x]!];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(left + x, top + y, 1, 1);
    }
  });
}

export function drawFishIcon(canvas: HTMLCanvasElement): void {
  canvas.width = 16;
  canvas.height = 7;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx, FISH, { N: '#58a6f0', L: '#9fd0ff', W: '#ffffff', Y: '#ffd21f', K: '#0d1b2a' }, 0, 0);
}

export function drawShopItem(canvas: HTMLCanvasElement, id: ItemId): void {
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { grid, colors, bolt, boltY } = ITEMS[id];
  const top = Math.floor((24 - grid.length) / 2);
  paint(ctx, grid, colors, 1, top);
  paint(ctx, BOLT, bolt, 8, top + boltY);
}

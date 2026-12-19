import { TileId } from './types';

function hash(x: number, y: number, s: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function makeCanvas(w = 16, h = 16): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function drawNoiseBlock(
  ctx: CanvasRenderingContext2D,
  colors: string[],
  seed: number,
  borderLight?: string,
  borderDark?: string
) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const idx = Math.floor(hash(x, y, seed) * colors.length);
      ctx.fillStyle = colors[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  if (borderLight) {
    ctx.fillStyle = borderLight;
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 0, 1, 16);
  }
  if (borderDark) {
    ctx.fillStyle = borderDark;
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(15, 0, 1, 16);
  }
}

function drawOreFlecks(ctx: CanvasRenderingContext2D, main: string, shine: string, seed: number) {
  const spots = [
    [3, 3], [4, 3], [3, 4], [4, 4],
    [10, 3], [11, 3], [11, 4],
    [4, 10], [5, 10], [6, 10], [5, 11], [6, 11],
    [11, 10], [12, 10], [12, 11], [11, 11],
    [2, 12],
  ];
  for (const [sx, sy] of spots) {
    ctx.fillStyle = hash(sx, sy, seed) > 0.65 ? shine : main;
    ctx.fillRect(sx, sy, 1, 1);
  }
}

export interface TileAtlas {
  tiles: Map<TileId, HTMLCanvasElement>;
  cracks: HTMLCanvasElement[];
  torchGlow: HTMLCanvasElement;
}

export function createTileAtlas(): TileAtlas {
  const tiles = new Map<TileId, HTMLCanvasElement>();

  // Seamless organic DIRT (no dark grid box border!)
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#805635', '#764d2f', '#895c3a', '#6b452a'], 11);
    // Subtle pebble speckles
    ctx.fillStyle = '#9e7552';
    ctx.fillRect(3, 6, 1, 1);
    ctx.fillRect(11, 12, 1, 1);
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(8, 3, 2, 1);
    ctx.fillRect(13, 8, 1, 1);
    tiles.set(TileId.DIRT, c);
  }

  // GRASS (seamless sides & bottom matching dirt, lush beveled green cap)
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#805635', '#764d2f', '#895c3a', '#6b452a'], 12);
    for (let x = 0; x < 16; x++) {
      const drip = 3 + Math.floor(hash(x, 0, 13) * 3);
      for (let y = 0; y < drip; y++) {
        if (y === 0) ctx.fillStyle = '#7ad44e';
        else if (y === 1) ctx.fillStyle = hash(x, y, 14) > 0.45 ? '#61ba3c' : '#52a331';
        else ctx.fillStyle = hash(x, y, 15) > 0.5 ? '#469129' : '#3a7a22';
        ctx.fillRect(x, y, 1, 1);
      }
      // tiny grass shadow lip on dirt
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, drip, 1, 1);
    }
    tiles.set(TileId.GRASS, c);
  }

  // Seamless organic STONE (no heavy checkerboard borders)
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#80858f', '#787d87', '#898e98', '#6f747e'], 21);
    ctx.fillStyle = '#626770';
    ctx.fillRect(2, 4, 4, 1);
    ctx.fillRect(9, 10, 5, 1);
    ctx.fillStyle = '#979ca6';
    ctx.fillRect(4, 3, 3, 1);
    ctx.fillRect(10, 9, 4, 1);
    tiles.set(TileId.STONE, c);
  }

  // COBBLESTONE (crafted masonry look — intentionally tiled!)
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#636973', '#565c66', '#727882'], 22);
    ctx.fillStyle = '#363a42';
    ctx.fillRect(0, 5, 16, 1);
    ctx.fillRect(0, 11, 16, 1);
    ctx.fillRect(7, 0, 1, 5);
    ctx.fillRect(3, 6, 1, 5);
    ctx.fillRect(11, 6, 1, 5);
    ctx.fillRect(8, 12, 1, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(1, 1, 6, 1);
    ctx.fillRect(8, 1, 7, 1);
    ctx.fillRect(4, 7, 7, 1);
    tiles.set(TileId.COBBLESTONE, c);
  }

  // Seamless DEEPSLATE
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#474d59', '#3f444f', '#505766', '#373b45'], 23);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 4, 16, 1);
    ctx.fillRect(0, 10, 16, 1);
    tiles.set(TileId.DEEPSLATE, c);
  }

  // WOOD (oak planks with subtle grain)
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#b6864c', '#ab7b42', '#c19054', '#9a6e38'], 31);
    ctx.fillStyle = '#6f4b21';
    ctx.fillRect(0, 4, 16, 1);
    ctx.fillRect(0, 8, 16, 1);
    ctx.fillRect(0, 12, 16, 1);
    ctx.fillRect(9, 0, 1, 4);
    ctx.fillRect(4, 5, 1, 3);
    ctx.fillRect(12, 9, 1, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, 0, 16, 1);
    tiles.set(TileId.WOOD, c);
  }

  // BRIDGE_WOOD (half-platform look)
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = '#8b6132';
    ctx.fillRect(0, 0, 16, 9);
    ctx.fillStyle = '#c08e52';
    ctx.fillRect(0, 1, 16, 5);
    ctx.fillStyle = '#61411b';
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 7, 16, 2);
    ctx.fillRect(5, 1, 1, 6);
    ctx.fillRect(11, 1, 1, 6);
    ctx.fillStyle = '#3b2814';
    ctx.fillRect(1, 9, 2, 7);
    ctx.fillRect(13, 9, 2, 7);
    tiles.set(TileId.BRIDGE_WOOD, c);
  }

  // LEAVES (lush cluster)
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#3f8c2a', '#327522', '#51ab38', '#265c19'], 35);
    ctx.fillStyle = 'rgba(18, 45, 12, 0.45)';
    ctx.fillRect(3, 5, 2, 1);
    ctx.fillRect(10, 11, 2, 1);
    ctx.fillStyle = 'rgba(170, 248, 120, 0.25)';
    ctx.fillRect(1, 1, 2, 1);
    ctx.fillRect(8, 3, 2, 1);
    tiles.set(TileId.LEAVES, c);
  }

  // ORES (matched seamlessly to stone/deepslate/netherrack base!)
  const oreConfigs: Array<[TileId, string[], string, string, number]> = [
    [TileId.COAL_ORE, ['#80858f', '#787d87', '#898e98'], '#1b1d24', '#4e5461', 41],
    [TileId.IRON_ORE, ['#80858f', '#787d87', '#898e98'], '#d9b593', '#fff0de', 42],
    [TileId.EMERALD_ORE, ['#80858f', '#787d87', '#898e98'], '#1ad96c', '#aaffce', 43],
    [TileId.DIAMOND_ORE, ['#4f5563', '#464c59', '#585f6e'], '#26dcf5', '#d1fcff', 44],
    [TileId.GOLD_ORE, ['#7c2e2e', '#6f2727', '#883434'], '#f5c231', '#fff2a3', 45],
  ];
  for (const [id, base, oreMain, oreShine, seed] of oreConfigs) {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, base, seed);
    drawOreFlecks(ctx, oreMain, oreShine, seed);
    tiles.set(id, c);
  }

  // Seamless NETHERRACK
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#7c2e2e', '#6f2727', '#8a3535', '#5a1e1e'], 51);
    tiles.set(TileId.NETHERRACK, c);
  }

  // MAGMA
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#5e1d15', '#42120d', '#7d281b'], 55);
    ctx.fillStyle = '#ff6a14';
    ctx.fillRect(2, 2, 4, 2);
    ctx.fillRect(9, 4, 4, 2);
    ctx.fillRect(4, 9, 6, 2);
    ctx.fillRect(10, 12, 3, 2);
    ctx.fillStyle = '#ffd140';
    ctx.fillRect(3, 2, 2, 1);
    ctx.fillRect(10, 5, 2, 1);
    ctx.fillRect(6, 10, 3, 1);
    tiles.set(TileId.MAGMA, c);
  }

  // OBSIDIAN
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#1c112b', '#2b1b42', '#130b1f', '#3d265c'], 61, 'rgba(180,120,255,0.2)', 'rgba(0,0,0,0.45)');
    tiles.set(TileId.OBSIDIAN, c);
  }

  // BEDROCK
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#272a30', '#3a3e47', '#1c1e24', '#4a4e57'], 65);
    tiles.set(TileId.BEDROCK, c);
  }

  // TNT
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = '#cf3023';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#a82218';
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(4, 0, 1, 16);
    ctx.fillRect(11, 0, 1, 16);
    ctx.fillStyle = '#f2ede4';
    ctx.fillRect(0, 5, 16, 6);
    ctx.fillStyle = '#18181a';
    ctx.fillRect(1, 6, 3, 1); ctx.fillRect(2, 6, 1, 4);
    ctx.fillRect(6, 6, 1, 4); ctx.fillRect(7, 7, 1, 1); ctx.fillRect(8, 8, 1, 1); ctx.fillRect(9, 6, 1, 4);
    ctx.fillRect(12, 6, 3, 1); ctx.fillRect(13, 6, 1, 4);
    tiles.set(TileId.TNT, c);
  }

  // GLASS
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = 'rgba(182, 232, 255, 0.34)';
    ctx.fillRect(0, 0, 16, 16);
    ctx.strokeStyle = '#9fe2ff';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, 15, 15);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillRect(3, 3, 2, 1);
    ctx.fillRect(2, 4, 2, 1);
    ctx.fillRect(10, 10, 3, 1);
    ctx.fillRect(11, 9, 2, 1);
    tiles.set(TileId.GLASS, c);
  }

  // LAVA
  {
    const [c, ctx] = makeCanvas();
    drawNoiseBlock(ctx, ['#e84a10', '#ff6e14', '#c73208'], 71);
    ctx.fillStyle = '#ffc73b';
    ctx.fillRect(1, 2, 4, 2);
    ctx.fillRect(9, 5, 5, 2);
    ctx.fillRect(3, 10, 5, 2);
    tiles.set(TileId.LAVA, c);
  }

  // WATER
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = 'rgba(42, 130, 235, 0.72)';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = 'rgba(130, 204, 255, 0.65)';
    ctx.fillRect(0, 1, 16, 2);
    ctx.fillRect(3, 7, 5, 1);
    ctx.fillRect(10, 12, 4, 1);
    tiles.set(TileId.WATER, c);
  }

  // SPIKES
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = '#3b404a';
    ctx.fillRect(0, 13, 16, 3);
    const spikes = [1, 6, 11];
    for (const sx of spikes) {
      ctx.fillStyle = '#6f7785';
      ctx.fillRect(sx, 10, 4, 3);
      ctx.fillRect(sx + 1, 6, 2, 4);
      ctx.fillStyle = '#dce4f0';
      ctx.fillRect(sx + 1, 3, 1, 8);
      ctx.fillRect(sx + 1, 2, 1, 2);
    }
    tiles.set(TileId.SPIKES, c);
  }

  // PORTAL
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = 'rgba(140, 56, 255, 0.78)';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = 'rgba(92, 224, 255, 0.45)';
    ctx.fillRect(3, 3, 4, 4);
    ctx.fillRect(9, 9, 4, 4);
    tiles.set(TileId.PORTAL, c);
  }

  // TORCH
  {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = '#734b28';
    ctx.fillRect(7, 7, 2, 9);
    ctx.fillStyle = '#ff991a';
    ctx.fillRect(6, 4, 4, 4);
    ctx.fillStyle = '#ffea61';
    ctx.fillRect(7, 3, 2, 3);
    tiles.set(TileId.TORCH, c);
  }

  // 4 Crack overlays
  const cracks: HTMLCanvasElement[] = [];
  for (let i = 0; i < 4; i++) {
    const [c, ctx] = makeCanvas();
    ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
    if (i >= 0) {
      ctx.fillRect(7, 7, 2, 1);
      ctx.fillRect(8, 8, 1, 2);
      ctx.fillRect(6, 8, 1, 2);
    }
    if (i >= 1) {
      ctx.fillRect(5, 6, 2, 1);
      ctx.fillRect(9, 6, 2, 1);
      ctx.fillRect(9, 10, 2, 1);
      ctx.fillRect(5, 10, 1, 2);
    }
    if (i >= 2) {
      ctx.fillRect(3, 4, 2, 1);
      ctx.fillRect(4, 5, 1, 2);
      ctx.fillRect(11, 4, 2, 1);
      ctx.fillRect(11, 11, 2, 2);
      ctx.fillRect(3, 12, 2, 1);
      ctx.fillRect(7, 3, 1, 3);
    }
    if (i >= 3) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillRect(2, 2, 3, 1);
      ctx.fillRect(12, 2, 2, 2);
      ctx.fillRect(1, 9, 3, 1);
      ctx.fillRect(12, 8, 3, 1);
      ctx.fillRect(7, 11, 1, 4);
      ctx.fillRect(4, 13, 3, 1);
      ctx.fillRect(10, 13, 4, 1);
    }
    cracks.push(c);
  }

  // Pre-rendered radial torch glow (avoids per-frame gradient allocation)
  const [torchGlow, tgCtx] = makeCanvas(112, 112);
  const rad = tgCtx.createRadialGradient(56, 56, 4, 56, 56, 56);
  rad.addColorStop(0, 'rgba(255, 204, 92, 0.24)');
  rad.addColorStop(1, 'rgba(255, 204, 92, 0)');
  tgCtx.fillStyle = rad;
  tgCtx.fillRect(0, 0, 112, 112);

  return { tiles, cracks, torchGlow };
}

import { CheckpointData, EnemyEntity, EnemyKind, StageConfig, StageData, TILE_SIZE, TileId } from './types';
import { setTile } from './rules';

export const STAGE_CONFIGS: StageConfig[] = [
  {
    index: 0,
    id: 'overworld',
    name: 'Overworld Gorge',
    subtitle: 'Sunlit meadow & timber mines',
    width: 148,
    height: 24,
    parTime: 36,
    skyTop: '#56a8f5',
    skyBottom: '#b9e3ff',
    fogColor: 'rgba(185, 227, 255, 0.25)',
    accentColor: '#2fb86e',
    ambientLight: 1.0,
    startingBlocks: 12,
  },
  {
    index: 1,
    id: 'caverns',
    name: 'Deep Caverns',
    subtitle: 'Deepslate tunnels & lava rivers',
    width: 164,
    height: 26,
    parTime: 44,
    skyTop: '#161b26',
    skyBottom: '#2b3446',
    fogColor: 'rgba(30, 38, 54, 0.35)',
    accentColor: '#38d9f5',
    ambientLight: 0.85,
    startingBlocks: 18,
  },
  {
    index: 2,
    id: 'nether',
    name: 'Nether Core',
    subtitle: 'Basalt spires & magma gauntlet',
    width: 176,
    height: 26,
    parTime: 50,
    skyTop: '#2c0f12',
    skyBottom: '#6a231c',
    fogColor: 'rgba(115, 36, 22, 0.32)',
    accentColor: '#f59e0b',
    ambientLight: 0.9,
    startingBlocks: 22,
  },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillRect(
  tiles: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  id: TileId
) {
  for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
      setTile(tiles, w, h, x, y, id);
    }
  }
}

function carvePortal(tiles: Uint8Array, w: number, h: number, baseX: number, floorY: number): { px: number; py: number } {
  // Obsidian arch standing on floorY
  fillRect(tiles, w, h, baseX - 1, floorY, baseX + 4, floorY + 1, TileId.OBSIDIAN);
  fillRect(tiles, w, h, baseX, floorY - 4, baseX + 2, floorY - 1, TileId.PORTAL);
  // Frame columns
  fillRect(tiles, w, h, baseX - 1, floorY - 5, baseX - 1, floorY - 1, TileId.OBSIDIAN);
  fillRect(tiles, w, h, baseX + 3, floorY - 5, baseX + 3, floorY - 1, TileId.OBSIDIAN);
  // Frame top
  fillRect(tiles, w, h, baseX - 1, floorY - 5, baseX + 3, floorY - 5, TileId.OBSIDIAN);
  // Clear approach space so player always reaches portal cleanly
  fillRect(tiles, w, h, baseX - 5, floorY - 5, baseX - 2, floorY - 1, TileId.AIR);
  return { px: baseX + 1, py: floorY - 2 };
}

function spawnEnemy(id: number, kind: EnemyKind, tileX: number, tileY: number): EnemyEntity {
  const isBat = kind === 'bat';
  const w = kind === 'creeper' ? 22 : kind === 'slime' ? 24 : 24;
  const h = kind === 'creeper' ? 28 : kind === 'slime' ? 22 : 18;
  const x = tileX * TILE_SIZE + (TILE_SIZE - w) / 2;
  const y = tileY * TILE_SIZE - h;
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    w,
    h,
    hp: kind === 'creeper' ? 2 : 1,
    maxHp: kind === 'creeper' ? 2 : 1,
    facing: -1,
    grounded: !isBat,
    homeX: x,
    homeY: isBat ? tileY * TILE_SIZE - 96 : y,
    state: 'idle',
    stateTimer: 0.4 + (id % 5) * 0.15,
    flashTimer: 0,
    koTimer: 0,
    animPhase: id * 1.1,
  };
}

function buildOverworld(config: StageConfig): StageData {
  const { width: W, height: H } = config;
  const tiles = new Uint8Array(W * H);
  const rand = mulberry32(4201);
  const decorations: StageData['decorations'] = [];
  const enemies: EnemyEntity[] = [];
  let nextEnemyId = 1;

  // Base floor at y = 16
  let floorY = 16;
  const surface = new Int32Array(W);

  for (let x = 0; x < W; x++) {
    if (x < 10) floorY = 16;
    else if (x >= 10 && x < 24) floorY = 16;
    else if (x >= 24 && x < 34) floorY = 15;
    else if (x >= 34 && x < 48) floorY = 16;
    else if (x >= 48 && x < 62) floorY = 14;
    else if (x >= 62 && x < 76) floorY = 16;
    else if (x >= 76 && x < 92) floorY = 15;
    else if (x >= 92 && x < 108) floorY = 16;
    else if (x >= 108 && x < 126) floorY = 14;
    else floorY = 15;

    surface[x] = floorY;

    // Fill earth
    setTile(tiles, W, H, x, floorY, TileId.GRASS);
    for (let y = floorY + 1; y < floorY + 3; y++) {
      setTile(tiles, W, H, x, y, TileId.DIRT);
    }
    for (let y = floorY + 3; y < H - 1; y++) {
      const r = rand();
      let block = TileId.STONE;
      if (r < 0.06) block = TileId.COAL_ORE;
      else if (r < 0.1) block = TileId.IRON_ORE;
      else if (r < 0.13) block = TileId.EMERALD_ORE;
      setTile(tiles, W, H, x, y, block);
    }
    setTile(tiles, W, H, x, H - 1, TileId.BEDROCK);

    // Subtle decorations
    if (x > 2 && x < W - 12 && rand() < 0.25) {
      decorations.push({ x, y: floorY - 1, kind: rand() < 0.35 ? 'flower' : 'grass_tuft' });
    }
  }

  // Starting timber arch & clear flat runway (x = 0..10)
  fillRect(tiles, W, H, 0, 0, 0, H - 1, TileId.BEDROCK);
  setTile(tiles, W, H, 6, 15, TileId.TORCH);
  // Decorative voxel trees behind & beside spawn
  fillRect(tiles, W, H, 3, 13, 3, 15, TileId.WOOD);
  fillRect(tiles, W, H, 2, 11, 4, 12, TileId.LEAVES);
  setTile(tiles, W, H, 3, 10, TileId.LEAVES);
  fillRect(tiles, W, H, 10, 14, 10, 15, TileId.WOOD);
  fillRect(tiles, W, H, 9, 12, 11, 13, TileId.LEAVES);

  // Setpiece 1 (x = 13..18): Soft dirt & ore mound you can mine right through OR jump over
  fillRect(tiles, W, H, 14, 12, 17, 15, TileId.DIRT);
  setTile(tiles, W, H, 15, 14, TileId.COAL_ORE);
  setTile(tiles, W, H, 16, 13, TileId.IRON_ORE);
  setTile(tiles, W, H, 16, 14, TileId.EMERALD_ORE);
  setTile(tiles, W, H, 14, 11, TileId.GRASS);
  setTile(tiles, W, H, 15, 11, TileId.GRASS);
  setTile(tiles, W, H, 16, 11, TileId.GRASS);
  setTile(tiles, W, H, 17, 11, TileId.GRASS);

  // Setpiece 2 (x = 22..29): Shallow water pond + timber bridge + glass bonus tunnel
  fillRect(tiles, W, H, 22, 16, 28, 17, TileId.WATER);
  fillRect(tiles, W, H, 23, 15, 27, 15, TileId.AIR);
  setTile(tiles, W, H, 24, 15, TileId.BRIDGE_WOOD);
  setTile(tiles, W, H, 26, 15, TileId.BRIDGE_WOOD);
  // Slime on far bank
  enemies.push(spawnEnemy(nextEnemyId++, 'slime', 32, 15));

  // Setpiece 3 (x = 37..44): Mine shaft wall with TNT skip block!
  fillRect(tiles, W, H, 37, 9, 43, 15, TileId.STONE);
  fillRect(tiles, W, H, 38, 10, 42, 12, TileId.DIRT);
  setTile(tiles, W, H, 37, 14, TileId.TNT); // Punch or dash this TNT for a speedrun blast skip!
  setTile(tiles, W, H, 39, 14, TileId.EMERALD_ORE);
  setTile(tiles, W, H, 40, 14, TileId.IRON_ORE);
  setTile(tiles, W, H, 41, 13, TileId.DIAMOND_ORE);
  // Upper wood catwalk bypass
  fillRect(tiles, W, H, 34, 12, 36, 12, TileId.BRIDGE_WOOD);
  fillRect(tiles, W, H, 37, 8, 43, 8, TileId.GRASS);
  setTile(tiles, W, H, 39, 7, TileId.TORCH);

  // Checkpoint 1 (x = 46)
  const cp1: CheckpointData = { id: 0, tileX: 46, tileY: 16, activated: false, splitTime: null };
  setTile(tiles, W, H, cp1.tileX, cp1.tileY - 1, TileId.TORCH);

  // Setpiece 4 (x = 53..59): Ravine jump with lava bottom (can jump or speed-bridge!)
  fillRect(tiles, W, H, 53, 14, 59, 19, TileId.AIR);
  fillRect(tiles, W, H, 53, 20, 59, 21, TileId.LAVA);
  // Mid-air ore platform
  setTile(tiles, W, H, 56, 14, TileId.IRON_ORE);
  setTile(tiles, W, H, 55, 14, TileId.COBBLESTONE);
  setTile(tiles, W, H, 57, 14, TileId.COBBLESTONE);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 56, 12));

  // Setpiece 5 (x = 65..74): Spike hurdles + ore vein ceiling
  setTile(tiles, W, H, 67, 15, TileId.SPIKES);
  setTile(tiles, W, H, 71, 15, TileId.SPIKES);
  fillRect(tiles, W, H, 66, 11, 72, 11, TileId.WOOD);
  setTile(tiles, W, H, 69, 11, TileId.EMERALD_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'slime', 73, 16));

  // Setpiece 6 (x = 79..89): Tall Emerald Cliff with mineable interior cave
  fillRect(tiles, W, H, 79, 8, 88, 14, TileId.STONE);
  fillRect(tiles, W, H, 80, 12, 87, 14, TileId.DIRT);
  setTile(tiles, W, H, 79, 13, TileId.GLASS);
  setTile(tiles, W, H, 79, 14, TileId.GLASS);
  setTile(tiles, W, H, 82, 13, TileId.EMERALD_ORE);
  setTile(tiles, W, H, 84, 13, TileId.IRON_ORE);
  setTile(tiles, W, H, 86, 13, TileId.TNT);
  setTile(tiles, W, H, 88, 13, TileId.GLASS);
  setTile(tiles, W, H, 88, 14, TileId.GLASS);
  // Roof walkway
  fillRect(tiles, W, H, 79, 7, 88, 7, TileId.GRASS);
  fillRect(tiles, W, H, 76, 11, 78, 11, TileId.BRIDGE_WOOD);

  // Checkpoint 2 (x = 91)
  const cp2: CheckpointData = { id: 1, tileX: 91, tileY: 15, activated: false, splitTime: null };
  setTile(tiles, W, H, cp2.tileX, cp2.tileY - 1, TileId.TORCH);

  // Setpiece 7 (x = 96..106): Creeper ambush valley & timber ruins
  fillRect(tiles, W, H, 99, 12, 102, 15, TileId.WOOD);
  setTile(tiles, W, H, 100, 14, TileId.AIR);
  setTile(tiles, W, H, 101, 14, TileId.AIR);
  setTile(tiles, W, H, 100, 15, TileId.AIR);
  setTile(tiles, W, H, 101, 15, TileId.AIR);
  setTile(tiles, W, H, 100, 13, TileId.GOLD_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'creeper', 105, 16));

  // Setpiece 8 (x = 110..124): Final Diamond Sprint Wall + Lava Trench
  fillRect(tiles, W, H, 112, 10, 117, 13, TileId.DEEPSLATE);
  setTile(tiles, W, H, 113, 12, TileId.DIAMOND_ORE);
  setTile(tiles, W, H, 115, 12, TileId.EMERALD_ORE);
  setTile(tiles, W, H, 112, 13, TileId.DIRT);
  setTile(tiles, W, H, 116, 13, TileId.TNT);
  fillRect(tiles, W, H, 119, 14, 125, 19, TileId.AIR);
  fillRect(tiles, W, H, 119, 20, 125, 21, TileId.LAVA);
  setTile(tiles, W, H, 122, 14, TileId.BRIDGE_WOOD);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 122, 11));

  // Checkpoint 3 (x = 128)
  const cp3: CheckpointData = { id: 2, tileX: 128, tileY: 15, activated: false, splitTime: null };
  setTile(tiles, W, H, cp3.tileX, cp3.tileY - 1, TileId.TORCH);

  // Decorative final sprint & End Portal at x = 138
  fillRect(tiles, W, H, 131, 12, 133, 14, TileId.GLASS);
  setTile(tiles, W, H, 132, 13, TileId.EMERALD_ORE);
  const { px, py } = carvePortal(tiles, W, H, 138, 15);
  setTile(tiles, W, H, 135, 14, TileId.TORCH);

  // Right world wall
  fillRect(tiles, W, H, W - 1, 0, W - 1, H - 1, TileId.BEDROCK);

  return {
    config,
    tiles,
    spawnX: 5.5 * TILE_SIZE,
    spawnY: 16 * TILE_SIZE - 28.01,
    portalTileX: px,
    portalTileY: py,
    checkpoints: [cp1, cp2, cp3],
    enemies,
    decorations,
  };
}

function buildCaverns(config: StageConfig): StageData {
  const { width: W, height: H } = config;
  const tiles = new Uint8Array(W * H);
  const rand = mulberry32(8831);
  const decorations: StageData['decorations'] = [];
  const enemies: EnemyEntity[] = [];
  let nextEnemyId = 1;

  // Fill entire cavern with deepslate/stone & carve dramatic vaulted tunnels
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y === 0 || y === H - 1 || x === 0 || x === W - 1) {
        setTile(tiles, W, H, x, y, TileId.BEDROCK);
      } else {
        const r = rand();
        let id = y > 18 ? TileId.DEEPSLATE : TileId.STONE;
        if (r < 0.05) id = TileId.COAL_ORE;
        else if (r < 0.09) id = TileId.IRON_ORE;
        else if (r < 0.12) id = TileId.DIAMOND_ORE;
        else if (r < 0.145) id = TileId.EMERALD_ORE;
        setTile(tiles, W, H, x, y, id);
      }
    }
  }

  // Carve main horizontal speedrun cavern
  for (let x = 2; x < W - 4; x++) {
    let floorY = 18;
    let ceilY = 6;
    if (x < 14) { floorY = 18; ceilY = 8; }
    else if (x < 32) { floorY = 17; ceilY = 7; }
    else if (x < 50) { floorY = 19; ceilY = 6; }
    else if (x < 68) { floorY = 16; ceilY = 5; }
    else if (x < 92) { floorY = 18; ceilY = 7; }
    else if (x < 118) { floorY = 17; ceilY = 5; }
    else if (x < 140) { floorY = 19; ceilY = 7; }
    else { floorY = 17; ceilY = 6; }

    fillRect(tiles, W, H, x, ceilY, x, floorY - 1, TileId.AIR);
    if (rand() < 0.18 && x > 5) {
      decorations.push({ x, y: ceilY, kind: 'crystal' });
    }
    if (rand() < 0.1 && x > 5) {
      decorations.push({ x, y: floorY - 1, kind: 'mushroom' });
    }
  }

  // Spawn torches
  setTile(tiles, W, H, 6, 17, TileId.TORCH);
  setTile(tiles, W, H, 12, 17, TileId.TORCH);

  // Ore vein mining pillars (x = 18..24)
  fillRect(tiles, W, H, 19, 13, 21, 16, TileId.STONE);
  setTile(tiles, W, H, 19, 15, TileId.DIAMOND_ORE);
  setTile(tiles, W, H, 20, 14, TileId.IRON_ORE);
  setTile(tiles, W, H, 21, 15, TileId.TNT);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 26, 12));

  // First lava river (x = 34..43) with stepping bridge
  fillRect(tiles, W, H, 34, 19, 43, 22, TileId.LAVA);
  fillRect(tiles, W, H, 34, 17, 43, 18, TileId.AIR);
  setTile(tiles, W, H, 37, 17, TileId.BRIDGE_WOOD);
  setTile(tiles, W, H, 40, 16, TileId.COBBLESTONE);
  setTile(tiles, W, H, 40, 15, TileId.EMERALD_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'creeper', 47, 19));

  // Checkpoint 1
  const cp1: CheckpointData = { id: 0, tileX: 52, tileY: 16, activated: false, splitTime: null };
  setTile(tiles, W, H, cp1.tileX, cp1.tileY - 1, TileId.TORCH);

  // Vertical deepslate smash wall with glass/TNT shortcuts (x = 58..66)
  fillRect(tiles, W, H, 58, 7, 65, 15, TileId.DEEPSLATE);
  fillRect(tiles, W, H, 59, 12, 64, 15, TileId.DIRT);
  setTile(tiles, W, H, 58, 14, TileId.GLASS);
  setTile(tiles, W, H, 61, 14, TileId.DIAMOND_ORE);
  setTile(tiles, W, H, 63, 14, TileId.TNT);
  setTile(tiles, W, H, 65, 14, TileId.GLASS);

  // Spike + magma floor gauntlet (x = 72..86)
  setTile(tiles, W, H, 74, 17, TileId.SPIKES);
  setTile(tiles, W, H, 78, 18, TileId.MAGMA);
  setTile(tiles, W, H, 79, 18, TileId.MAGMA);
  setTile(tiles, W, H, 83, 17, TileId.SPIKES);
  fillRect(tiles, W, H, 75, 14, 82, 14, TileId.BRIDGE_WOOD);
  setTile(tiles, W, H, 78, 13, TileId.DIAMOND_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'slime', 87, 18));

  // Checkpoint 2
  const cp2: CheckpointData = { id: 1, tileX: 95, tileY: 17, activated: false, splitTime: null };
  setTile(tiles, W, H, cp2.tileX, cp2.tileY - 1, TileId.TORCH);

  // Huge underground lava cavern (x = 100..114) — ninja bridge or upper tunnel!
  fillRect(tiles, W, H, 100, 17, 114, 22, TileId.LAVA);
  fillRect(tiles, W, H, 100, 14, 114, 16, TileId.AIR);
  setTile(tiles, W, H, 103, 15, TileId.IRON_ORE);
  setTile(tiles, W, H, 107, 14, TileId.DIAMOND_ORE);
  setTile(tiles, W, H, 111, 15, TileId.GOLD_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 107, 10));

  // Double TNT wall blast sprint (x = 122..133)
  fillRect(tiles, W, H, 122, 10, 125, 18, TileId.STONE);
  setTile(tiles, W, H, 122, 17, TileId.TNT);
  setTile(tiles, W, H, 124, 16, TileId.EMERALD_ORE);
  fillRect(tiles, W, H, 129, 10, 132, 18, TileId.DEEPSLATE);
  setTile(tiles, W, H, 129, 17, TileId.TNT);
  setTile(tiles, W, H, 130, 16, TileId.DIAMOND_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'creeper', 136, 19));

  // Checkpoint 3
  const cp3: CheckpointData = { id: 2, tileX: 142, tileY: 17, activated: false, splitTime: null };
  setTile(tiles, W, H, cp3.tileX, cp3.tileY - 1, TileId.TORCH);

  // Portal
  const { px, py } = carvePortal(tiles, W, H, 154, 17);
  setTile(tiles, W, H, 150, 16, TileId.TORCH);

  return {
    config,
    tiles,
    spawnX: 5.5 * TILE_SIZE,
    spawnY: 18 * TILE_SIZE - 28.01,
    portalTileX: px,
    portalTileY: py,
    checkpoints: [cp1, cp2, cp3],
    enemies,
    decorations,
  };
}

function buildNether(config: StageConfig): StageData {
  const { width: W, height: H } = config;
  const tiles = new Uint8Array(W * H);
  const rand = mulberry32(9917);
  const decorations: StageData['decorations'] = [];
  const enemies: EnemyEntity[] = [];
  let nextEnemyId = 1;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y === 0 || y === H - 1 || x === 0 || x === W - 1) {
        setTile(tiles, W, H, x, y, TileId.BEDROCK);
      } else if (y >= 21) {
        setTile(tiles, W, H, x, y, TileId.LAVA);
      } else if (y < 4) {
        setTile(tiles, W, H, x, y, rand() < 0.08 ? TileId.GOLD_ORE : TileId.NETHERRACK);
      }
    }
  }

  // Starting basalt island
  fillRect(tiles, W, H, 1, 16, 16, 20, TileId.NETHERRACK);
  fillRect(tiles, W, H, 1, 16, 16, 16, TileId.COBBLESTONE);
  setTile(tiles, W, H, 6, 15, TileId.TORCH);

  // Floating netherrack bridge islands & TNT walls
  const islands: Array<{ x0: number; x1: number; y: number }> = [
    { x0: 19, x1: 30, y: 15 },
    { x0: 34, x1: 48, y: 16 },
    { x0: 52, x1: 66, y: 14 },
    { x0: 71, x1: 86, y: 15 },
    { x0: 91, x1: 105, y: 16 },
    { x0: 109, x1: 125, y: 14 },
    { x0: 129, x1: 144, y: 15 },
    { x0: 148, x1: 173, y: 16 },
  ];

  for (const isl of islands) {
    fillRect(tiles, W, H, isl.x0, isl.y, isl.x1, isl.y + 3, TileId.NETHERRACK);
    for (let x = isl.x0; x <= isl.x1; x++) {
      if (rand() < 0.14) setTile(tiles, W, H, x, isl.y + 1, TileId.GOLD_ORE);
      if (rand() < 0.25) decorations.push({ x, y: isl.y - 1, kind: 'ember_vent' });
    }
  }

  // Island 1: TNT Netherrack Tower
  fillRect(tiles, W, H, 23, 10, 26, 14, TileId.NETHERRACK);
  setTile(tiles, W, H, 23, 13, TileId.TNT);
  setTile(tiles, W, H, 24, 13, TileId.GOLD_ORE);
  setTile(tiles, W, H, 25, 12, TileId.DIAMOND_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 32, 11));

  // Island 2: Magma stripes & spikes
  setTile(tiles, W, H, 38, 16, TileId.MAGMA);
  setTile(tiles, W, H, 39, 16, TileId.MAGMA);
  setTile(tiles, W, H, 43, 15, TileId.SPIKES);
  enemies.push(spawnEnemy(nextEnemyId++, 'creeper', 46, 16));

  // Checkpoint 1
  const cp1: CheckpointData = { id: 0, tileX: 54, tileY: 14, activated: false, splitTime: null };
  setTile(tiles, W, H, cp1.tileX, cp1.tileY - 1, TileId.TORCH);

  // Island 3: High-speed ore dash wall
  fillRect(tiles, W, H, 58, 9, 63, 13, TileId.NETHERRACK);
  setTile(tiles, W, H, 58, 12, TileId.GLASS);
  setTile(tiles, W, H, 59, 12, TileId.GOLD_ORE);
  setTile(tiles, W, H, 61, 12, TileId.DIAMOND_ORE);
  setTile(tiles, W, H, 62, 12, TileId.TNT);
  enemies.push(spawnEnemy(nextEnemyId++, 'slime', 65, 14));

  // Island 4: Fortress bridge with lava chasm & bats
  fillRect(tiles, W, H, 76, 12, 81, 12, TileId.BRIDGE_WOOD);
  setTile(tiles, W, H, 77, 14, TileId.SPIKES);
  setTile(tiles, W, H, 80, 14, TileId.SPIKES);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 88, 11));

  // Checkpoint 2
  const cp2: CheckpointData = { id: 1, tileX: 93, tileY: 16, activated: false, splitTime: null };
  setTile(tiles, W, H, cp2.tileX, cp2.tileY - 1, TileId.TORCH);

  // Island 5: Creeper + TNT chain
  fillRect(tiles, W, H, 98, 11, 102, 15, TileId.NETHERRACK);
  setTile(tiles, W, H, 98, 14, TileId.TNT);
  setTile(tiles, W, H, 100, 14, TileId.TNT);
  setTile(tiles, W, H, 101, 13, TileId.DIAMOND_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'creeper', 112, 14));

  // Island 6: Magma bridge sprint
  setTile(tiles, W, H, 116, 14, TileId.MAGMA);
  setTile(tiles, W, H, 117, 14, TileId.MAGMA);
  setTile(tiles, W, H, 120, 14, TileId.MAGMA);
  fillRect(tiles, W, H, 115, 10, 122, 10, TileId.OBSIDIAN);
  setTile(tiles, W, H, 118, 12, TileId.GOLD_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'bat', 127, 10));

  // Checkpoint 3
  const cp3: CheckpointData = { id: 2, tileX: 132, tileY: 15, activated: false, splitTime: null };
  setTile(tiles, W, H, cp3.tileX, cp3.tileY - 1, TileId.TORCH);

  // Final glass-shatter sprint into Portal
  setTile(tiles, W, H, 138, 14, TileId.GLASS);
  setTile(tiles, W, H, 138, 13, TileId.GLASS);
  setTile(tiles, W, H, 140, 14, TileId.GOLD_ORE);
  setTile(tiles, W, H, 142, 14, TileId.DIAMOND_ORE);
  enemies.push(spawnEnemy(nextEnemyId++, 'creeper', 152, 16));

  const { px, py } = carvePortal(tiles, W, H, 162, 16);
  setTile(tiles, W, H, 158, 15, TileId.TORCH);

  return {
    config,
    tiles,
    spawnX: 5.5 * TILE_SIZE,
    spawnY: 16 * TILE_SIZE - 28.01,
    portalTileX: px,
    portalTileY: py,
    checkpoints: [cp1, cp2, cp3],
    enemies,
    decorations,
  };
}

export function buildStage(stageIndex: number): StageData {
  const safeIndex = Math.max(0, Math.min(STAGE_CONFIGS.length - 1, stageIndex));
  const config = STAGE_CONFIGS[safeIndex];
  if (config.id === 'overworld') return buildOverworld(config);
  if (config.id === 'caverns') return buildCaverns(config);
  return buildNether(config);
}

export const TILE_SIZE = 32;
export const PLAYER_WIDTH = 20;
export const PLAYER_HEIGHT = 28;
export const MAX_HP = 3;
export const REACH_TILES = 3.6;

export enum GameMode {
  TITLE = 'title',
  PLAYING = 'playing',
  PAUSED = 'paused',
  VICTORY = 'victory',
  DEFEAT = 'gameover',
}

export enum TileId {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  COBBLESTONE = 4,
  WOOD = 5,
  LEAVES = 6,
  COAL_ORE = 7,
  IRON_ORE = 8,
  EMERALD_ORE = 9,
  DIAMOND_ORE = 10,
  GOLD_ORE = 11,
  DEEPSLATE = 12,
  NETHERRACK = 13,
  OBSIDIAN = 14,
  BEDROCK = 15,
  TNT = 16,
  GLASS = 17,
  LAVA = 18,
  WATER = 19,
  SPIKES = 20,
  MAGMA = 21,
  PORTAL = 22,
  TORCH = 23,
  BRIDGE_WOOD = 24,
}

export interface TileDef {
  id: TileId;
  name: string;
  solid: boolean;
  mineable: boolean;
  /** Seconds required to break with wooden pickaxe (tier 0). */
  hardness: number;
  dashSmash: boolean;
  hazard: boolean;
  lavaLike: boolean;
  waterLike: boolean;
  oreBoost: number; // Haste gain on break
  oreXp: number; // Pickaxe upgrade progress
  cobbleDrop: number;
  particleColor: string;
  secondaryColor: string;
}

export const TILE_DEFS: Record<TileId, TileDef> = {
  [TileId.AIR]: {
    id: TileId.AIR, name: 'Air', solid: false, mineable: false, hardness: 0,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#ffffff', secondaryColor: '#cccccc',
  },
  [TileId.GRASS]: {
    id: TileId.GRASS, name: 'Grass Block', solid: true, mineable: true, hardness: 0.22,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#5fa03d', secondaryColor: '#7a5233',
  },
  [TileId.DIRT]: {
    id: TileId.DIRT, name: 'Dirt', solid: true, mineable: true, hardness: 0.2,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#7a5233', secondaryColor: '#5b3c25',
  },
  [TileId.STONE]: {
    id: TileId.STONE, name: 'Stone', solid: true, mineable: true, hardness: 0.42,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#81858d', secondaryColor: '#5e626a',
  },
  [TileId.COBBLESTONE]: {
    id: TileId.COBBLESTONE, name: 'Cobblestone', solid: true, mineable: true, hardness: 0.34,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#6d7178', secondaryColor: '#4e5259',
  },
  [TileId.WOOD]: {
    id: TileId.WOOD, name: 'Oak Planks', solid: true, mineable: true, hardness: 0.24,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#b3834a', secondaryColor: '#825b2f',
  },
  [TileId.LEAVES]: {
    id: TileId.LEAVES, name: 'Leaves', solid: true, mineable: true, hardness: 0.1,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 4, oreXp: 0, cobbleDrop: 0, particleColor: '#3f7f2c', secondaryColor: '#2c5c1d',
  },
  [TileId.COAL_ORE]: {
    id: TileId.COAL_ORE, name: 'Coal Ore', solid: true, mineable: true, hardness: 0.38,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 18, oreXp: 1, cobbleDrop: 1, particleColor: '#2a2d34', secondaryColor: '#7b7f86',
  },
  [TileId.IRON_ORE]: {
    id: TileId.IRON_ORE, name: 'Iron Ore', solid: true, mineable: true, hardness: 0.44,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 24, oreXp: 2, cobbleDrop: 1, particleColor: '#d9b99b', secondaryColor: '#81858d',
  },
  [TileId.EMERALD_ORE]: {
    id: TileId.EMERALD_ORE, name: 'Emerald Ore', solid: true, mineable: true, hardness: 0.4,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 36, oreXp: 3, cobbleDrop: 2, particleColor: '#2ee07d', secondaryColor: '#7f838b',
  },
  [TileId.DIAMOND_ORE]: {
    id: TileId.DIAMOND_ORE, name: 'Diamond Ore', solid: true, mineable: true, hardness: 0.5,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 46, oreXp: 4, cobbleDrop: 2, particleColor: '#48e5ff', secondaryColor: '#505561',
  },
  [TileId.GOLD_ORE]: {
    id: TileId.GOLD_ORE, name: 'Gold Ore', solid: true, mineable: true, hardness: 0.34,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 34, oreXp: 3, cobbleDrop: 2, particleColor: '#f6c945', secondaryColor: '#853c3c',
  },
  [TileId.DEEPSLATE]: {
    id: TileId.DEEPSLATE, name: 'Deepslate', solid: true, mineable: true, hardness: 0.58,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#464a54', secondaryColor: '#2f323a',
  },
  [TileId.NETHERRACK]: {
    id: TileId.NETHERRACK, name: 'Netherrack', solid: true, mineable: true, hardness: 0.24,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#7c2e2e', secondaryColor: '#521c1c',
  },
  [TileId.OBSIDIAN]: {
    id: TileId.OBSIDIAN, name: 'Obsidian', solid: true, mineable: true, hardness: 1.5,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 2, particleColor: '#36234d', secondaryColor: '#191026',
  },
  [TileId.BEDROCK]: {
    id: TileId.BEDROCK, name: 'Bedrock', solid: true, mineable: false, hardness: 999,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#3a3b40', secondaryColor: '#1e1f22',
  },
  [TileId.TNT]: {
    id: TileId.TNT, name: 'TNT', solid: true, mineable: true, hardness: 0.14,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 22, oreXp: 0, cobbleDrop: 0, particleColor: '#d93829', secondaryColor: '#f3f0e8',
  },
  [TileId.GLASS]: {
    id: TileId.GLASS, name: 'Glass', solid: true, mineable: true, hardness: 0.1,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 8, oreXp: 0, cobbleDrop: 0, particleColor: '#ccefff', secondaryColor: '#88c9e8',
  },
  [TileId.LAVA]: {
    id: TileId.LAVA, name: 'Lava', solid: false, mineable: false, hardness: 999,
    dashSmash: false, hazard: true, lavaLike: true, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#ff7b1a', secondaryColor: '#ffd140',
  },
  [TileId.WATER]: {
    id: TileId.WATER, name: 'Water', solid: false, mineable: false, hardness: 999,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: true,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#2d8cff', secondaryColor: '#69b8ff',
  },
  [TileId.SPIKES]: {
    id: TileId.SPIKES, name: 'Spikes', solid: false, mineable: true, hardness: 0.28,
    dashSmash: false, hazard: true, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#b7c0cc', secondaryColor: '#565d68',
  },
  [TileId.MAGMA]: {
    id: TileId.MAGMA, name: 'Magma Block', solid: true, mineable: true, hardness: 0.52,
    dashSmash: false, hazard: true, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#b0341e', secondaryColor: '#ff9626',
  },
  [TileId.PORTAL]: {
    id: TileId.PORTAL, name: 'End Portal', solid: false, mineable: false, hardness: 999,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#a24dff', secondaryColor: '#4be8ff',
  },
  [TileId.TORCH]: {
    id: TileId.TORCH, name: 'Torch', solid: false, mineable: false, hardness: 999,
    dashSmash: false, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 0, particleColor: '#ffd452', secondaryColor: '#7a5233',
  },
  [TileId.BRIDGE_WOOD]: {
    id: TileId.BRIDGE_WOOD, name: 'Timber Bridge', solid: true, mineable: true, hardness: 0.22,
    dashSmash: true, hazard: false, lavaLike: false, waterLike: false,
    oreBoost: 0, oreXp: 0, cobbleDrop: 1, particleColor: '#9c6e3b', secondaryColor: '#694722',
  },
};

export interface PickaxeTier {
  level: number;
  name: string;
  mineSpeedMult: number;
  color: string;
  highlight: string;
  xpRequired: number;
}

export const PICKAXE_TIERS: PickaxeTier[] = [
  { level: 0, name: 'Wood', mineSpeedMult: 1.0, color: '#9c6f3e', highlight: '#c99761', xpRequired: 0 },
  { level: 1, name: 'Iron', mineSpeedMult: 1.55, color: '#cfd6de', highlight: '#f4f7fb', xpRequired: 4 },
  { level: 2, name: 'Diamond', mineSpeedMult: 2.25, color: '#38d9f5', highlight: '#b8f7ff', xpRequired: 10 },
  { level: 3, name: 'Netherite', mineSpeedMult: 3.1, color: '#9a7ae6', highlight: '#e0d2ff', xpRequired: 18 },
];

export type EnemyKind = 'slime' | 'bat' | 'creeper';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  facing: number;
  grounded: boolean;
  /** Spawn anchor for patrols/swoops */
  homeX: number;
  homeY: number;
  state: 'idle' | 'telegraph' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  flashTimer: number;
  koTimer: number;
  animPhase: number;
}

export interface CheckpointData {
  id: number;
  tileX: number;
  tileY: number;
  activated: boolean;
  splitTime: number | null;
}

export interface TntFuse {
  tileX: number;
  tileY: number;
  timer: number;
  maxTimer: number;
}

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  facing: number;
}

export interface StageRecord {
  bestTime: number;
  bestSplits: number[];
  ghost: GhostSample[];
}

export type BiomeId = 'overworld' | 'caverns' | 'nether';

export interface StageConfig {
  index: number;
  id: BiomeId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  parTime: number;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  accentColor: string;
  ambientLight: number;
  startingBlocks: number;
}

export interface StageData {
  config: StageConfig;
  tiles: Uint8Array;
  spawnX: number;
  spawnY: number;
  portalTileX: number;
  portalTileY: number;
  checkpoints: CheckpointData[];
  enemies: EnemyEntity[];
  decorations: Array<{ x: number; y: number; kind: 'grass_tuft' | 'flower' | 'mushroom' | 'chain' | 'crystal' | 'ember_vent' }>;
}

export interface HudSnapshot {
  mode: GameMode;
  stageIndex: number;
  stageName: string;
  biome: BiomeId;
  hp: number;
  maxHp: number;
  blocks: number;
  oresBroken: number;
  blocksMined: number;
  pickaxeTier: number;
  haste: number; // 0..100
  dashReady: number; // 0..1
  muted: boolean;
  progress: number; // 0..1
  ghostProgress: number | null;
  checkpoints: boolean[];
  bestTime: number | null;
  lastSplitDelta: number | null;
  lastSplitLabel: string | null;
  lastSplitKey: number;
  damageTaken: number;
  timerRunning: boolean;
  isNewBest: boolean;
  highestUnlockedStage: number;
  endTime: number;
  endSplits: (number | null)[];
  distancePercent: number;
}

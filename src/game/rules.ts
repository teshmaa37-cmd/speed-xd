import {
  GhostSample,
  PICKAXE_TIERS,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  TILE_DEFS,
  TILE_SIZE,
  TileId,
} from './types';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getTile(tiles: Uint8Array, width: number, height: number, tx: number, ty: number): TileId {
  if (tx < 0 || tx >= width) return TileId.BEDROCK;
  if (ty < 0) return TileId.AIR;
  if (ty >= height) return TileId.LAVA;
  return tiles[ty * width + tx] as TileId;
}

export function setTile(tiles: Uint8Array, width: number, height: number, tx: number, ty: number, id: TileId): void {
  if (tx < 0 || tx >= width || ty < 0 || ty >= height) return;
  tiles[ty * width + tx] = id;
}

export function isSolidTile(id: TileId): boolean {
  return TILE_DEFS[id]?.solid ?? false;
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function getPickaxeTierForXp(xp: number): number {
  let tier = 0;
  for (let i = 0; i < PICKAXE_TIERS.length; i++) {
    if (xp >= PICKAXE_TIERS[i].xpRequired) {
      tier = i;
    }
  }
  return tier;
}

export function computeMineDuration(tileId: TileId, pickaxeTier: number, haste: number): number {
  const def = TILE_DEFS[tileId];
  if (!def || !def.mineable) return Infinity;
  const pickMult = PICKAXE_TIERS[Math.min(pickaxeTier, PICKAXE_TIERS.length - 1)].mineSpeedMult;
  // Haste adds up to +45% faster mining speed
  const hasteMult = 1 + (Math.max(0, Math.min(100, haste)) / 100) * 0.45;
  return Math.max(0.06, def.hardness / (pickMult * hasteMult));
}

export function computeSprintSpeed(baseSpeed: number, haste: number): number {
  const hasteRatio = Math.max(0, Math.min(100, haste)) / 100;
  return baseSpeed * (1 + hasteRatio * 0.32);
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function formatDelta(deltaSeconds: number): string {
  const sign = deltaSeconds <= 0 ? '-' : '+';
  const abs = Math.abs(deltaSeconds);
  const secs = Math.floor(abs);
  const centis = Math.floor((abs - secs) * 100);
  return `${sign}${secs}.${String(centis).padStart(2, '0')}s`;
}

export function computeMedal(timeSeconds: number, parTime: number): 'Gold' | 'Silver' | 'Bronze' | 'Finish' {
  if (timeSeconds <= parTime * 0.85) return 'Gold';
  if (timeSeconds <= parTime) return 'Silver';
  if (timeSeconds <= parTime * 1.3) return 'Bronze';
  return 'Finish';
}

export function interpolateGhost(samples: GhostSample[], t: number): GhostSample | null {
  if (!samples || samples.length === 0) return null;
  if (t <= samples[0].t) return samples[0];
  const last = samples[samples.length - 1];
  if (t >= last.t) return last;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const f = Math.max(0, Math.min(1, (t - a.t) / span));
  return {
    t,
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    facing: f < 0.5 ? a.facing : b.facing,
  };
}

export interface MoveResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  hitWallLeft: boolean;
  hitWallRight: boolean;
  hitCeiling: boolean;
  touchedHazard: boolean;
  touchedLava: boolean;
  inWater: boolean;
  touchedPortal: boolean;
}

export function resolvePlayerPhysics(
  tiles: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  dt: number
): MoveResult {
  let nx = x + vx * dt;
  let ny = y;
  let nvx = vx;
  let nvy = vy;
  let hitWallLeft = false;
  let hitWallRight = false;
  let hitCeiling = false;
  let grounded = false;

  // Horizontal sweep
  const minTyH = Math.floor((ny + 2) / TILE_SIZE);
  const maxTyH = Math.floor((ny + PLAYER_HEIGHT - 2) / TILE_SIZE);

  if (nvx > 0) {
    const rightTx = Math.floor((nx + PLAYER_WIDTH) / TILE_SIZE);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      if (isSolidTile(getTile(tiles, width, height, rightTx, ty))) {
        nx = rightTx * TILE_SIZE - PLAYER_WIDTH - 0.01;
        nvx = 0;
        hitWallRight = true;
        break;
      }
    }
  } else if (nvx < 0) {
    const leftTx = Math.floor(nx / TILE_SIZE);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      if (isSolidTile(getTile(tiles, width, height, leftTx, ty))) {
        nx = (leftTx + 1) * TILE_SIZE + 0.01;
        nvx = 0;
        hitWallLeft = true;
        break;
      }
    }
  }

  // Vertical sweep
  ny = y + nvy * dt;
  const minTxV = Math.floor((nx + 2) / TILE_SIZE);
  const maxTxV = Math.floor((nx + PLAYER_WIDTH - 2) / TILE_SIZE);

  if (nvy > 0) {
    const bottomTy = Math.floor((ny + PLAYER_HEIGHT) / TILE_SIZE);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      if (isSolidTile(getTile(tiles, width, height, tx, bottomTy))) {
        ny = bottomTy * TILE_SIZE - PLAYER_HEIGHT - 0.01;
        nvy = 0;
        grounded = true;
        break;
      }
    }
  } else if (nvy < 0) {
    const topTy = Math.floor(ny / TILE_SIZE);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      if (isSolidTile(getTile(tiles, width, height, tx, topTy))) {
        ny = (topTy + 1) * TILE_SIZE + 0.01;
        nvy = 0;
        hitCeiling = true;
        break;
      }
    }
  }

  // Overlap checks (hazard, lava, water, portal)
  let touchedHazard = false;
  let touchedLava = false;
  let inWater = false;
  let touchedPortal = false;

  const pMinTx = Math.floor((nx + 3) / TILE_SIZE);
  const pMaxTx = Math.floor((nx + PLAYER_WIDTH - 3) / TILE_SIZE);
  const pMinTy = Math.floor((ny + 3) / TILE_SIZE);
  const pMaxTy = Math.floor((ny + PLAYER_HEIGHT - 3) / TILE_SIZE);

  for (let ty = pMinTy; ty <= pMaxTy; ty++) {
    for (let tx = pMinTx; tx <= pMaxTx; tx++) {
      const id = getTile(tiles, width, height, tx, ty);
      const def = TILE_DEFS[id];
      if (!def) continue;
      if (def.lavaLike) {
        touchedLava = true;
        touchedHazard = true;
      } else if (def.hazard) {
        touchedHazard = true;
      }
      if (def.waterLike) inWater = true;
      if (id === TileId.PORTAL) touchedPortal = true;
    }
  }

  // Standing directly on magma block also hurts
  if (grounded) {
    const underTy = Math.floor((ny + PLAYER_HEIGHT + 2) / TILE_SIZE);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      const id = getTile(tiles, width, height, tx, underTy);
      if (id === TileId.MAGMA) touchedHazard = true;
    }
  }

  return {
    x: nx,
    y: ny,
    vx: nvx,
    vy: nvy,
    grounded,
    hitWallLeft,
    hitWallRight,
    hitCeiling,
    touchedHazard,
    touchedLava,
    inWater,
    touchedPortal,
  };
}

export function canPlaceBlockAt(
  tiles: Uint8Array,
  width: number,
  height: number,
  tx: number,
  ty: number,
  playerBox: Box,
  blocksOwned: number
): boolean {
  if (blocksOwned <= 0) return false;
  if (tx < 1 || tx >= width - 1 || ty < 1 || ty >= height - 1) return false;
  const current = getTile(tiles, width, height, tx, ty);
  if (current !== TileId.AIR && current !== TileId.WATER && current !== TileId.LAVA) return false;

  const tileBox: Box = { x: tx * TILE_SIZE, y: ty * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
  if (boxesOverlap(tileBox, playerBox)) return false;

  return true;
}

export function getAutoBridgeTarget(
  tiles: Uint8Array,
  width: number,
  height: number,
  px: number,
  py: number,
  facing: number,
  grounded: boolean
): { tx: number; ty: number } {
  const footCenterTx = Math.floor((px + PLAYER_WIDTH / 2) / TILE_SIZE);
  const footTy = Math.floor((py + PLAYER_HEIGHT + 2) / TILE_SIZE);
  const aheadTx = footCenterTx + (facing >= 0 ? 1 : -1);

  // If airborne and nothing directly under feet, place under feet
  if (!grounded && !isSolidTile(getTile(tiles, width, height, footCenterTx, footTy))) {
    return { tx: footCenterTx, ty: footTy };
  }
  // If ground edge ahead is empty (lava/gap bridging), bridge ahead!
  if (!isSolidTile(getTile(tiles, width, height, aheadTx, footTy))) {
    return { tx: aheadTx, ty: footTy };
  }
  // Otherwise place a step block ahead at foot height to climb cliffs
  return { tx: aheadTx, ty: footTy - 1 };
}

export function getAutoMineTarget(
  tiles: Uint8Array,
  width: number,
  height: number,
  px: number,
  py: number,
  facing: number,
  dyIntent: number
): { tx: number; ty: number } | null {
  const cx = Math.floor((px + PLAYER_WIDTH / 2) / TILE_SIZE);
  const headTy = Math.floor((py + 8) / TILE_SIZE);
  const footTy = Math.floor((py + PLAYER_HEIGHT - 4) / TILE_SIZE);
  const dir = facing >= 0 ? 1 : -1;

  // Vertical intent (digging straight down or straight up)
  if (dyIntent > 0) {
    const down = getTile(tiles, width, height, cx, footTy + 1);
    if (TILE_DEFS[down]?.mineable) return { tx: cx, ty: footTy + 1 };
  } else if (dyIntent < 0) {
    const up = getTile(tiles, width, height, cx, headTy - 1);
    if (TILE_DEFS[up]?.mineable) return { tx: cx, ty: headTy - 1 };
  }

  // Forward tunnel priority: chest/head height, then foot height, then reach 2 ahead
  const candidates: Array<[number, number]> = [
    [cx + dir, headTy],
    [cx + dir, footTy],
    [cx + dir * 2, headTy],
    [cx + dir * 2, footTy],
    [cx + dir, headTy - 1],
  ];

  for (const [tx, ty] of candidates) {
    const id = getTile(tiles, width, height, tx, ty);
    if (TILE_DEFS[id]?.mineable) {
      return { tx, ty };
    }
  }
  return null;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPlaceBlockAt,
  computeMedal,
  computeMineDuration,
  computeSprintSpeed,
  formatDelta,
  formatTime,
  getAutoBridgeTarget,
  getAutoMineTarget,
  getPickaxeTierForXp,
  getTile,
  interpolateGhost,
  resolvePlayerPhysics,
  setTile,
} from './rules';
import { buildStage, STAGE_CONFIGS } from './stages';
import { PLAYER_HEIGHT, PLAYER_WIDTH, TILE_SIZE, TileId } from './types';

test('stage generators produce safe open spawns and valid portals', () => {
  for (let i = 0; i < STAGE_CONFIGS.length; i++) {
    const stage = buildStage(i);
    const { width, height } = stage.config;
    assert.ok(stage.checkpoints.length === 3, `Stage ${i} must have 3 checkpoints`);

    // Verify player spawn has open headroom and solid floor nearby
    const spawnTx = Math.floor((stage.spawnX + PLAYER_WIDTH / 2) / TILE_SIZE);
    const spawnTy = Math.floor((stage.spawnY + PLAYER_HEIGHT) / TILE_SIZE);
    const headTile = getTile(stage.tiles, width, height, spawnTx, spawnTy - 1);
    assert.notEqual(headTile, TileId.LAVA, `Stage ${i} spawn head cannot be lava`);
    assert.equal(headTile, TileId.AIR, `Stage ${i} spawn headroom must be air`);

    // Portal tile is present
    const portalTile = getTile(stage.tiles, width, height, stage.portalTileX, stage.portalTileY);
    assert.equal(portalTile, TileId.PORTAL, `Stage ${i} must contain a reachable PORTAL tile`);
  }
});

test('pickaxe tier progression and mine duration scaling work accurately', () => {
  assert.equal(getPickaxeTierForXp(0), 0);
  assert.equal(getPickaxeTierForXp(4), 1);
  assert.equal(getPickaxeTierForXp(10), 2);
  assert.equal(getPickaxeTierForXp(18), 3);

  const woodDirt = computeMineDuration(TileId.DIRT, 0, 0);
  const diamondDirt = computeMineDuration(TileId.DIRT, 2, 0);
  const hastyDiamondDirt = computeMineDuration(TileId.DIRT, 2, 100);
  assert.ok(diamondDirt < woodDirt);
  assert.ok(hastyDiamondDirt <= diamondDirt);
  assert.equal(computeMineDuration(TileId.BEDROCK, 3, 100), Infinity);
});

test('sprint speed increases monotonically with haste', () => {
  assert.equal(computeSprintSpeed(200, 0), 200);
  assert.ok(computeSprintSpeed(200, 50) > 200);
  assert.ok(computeSprintSpeed(200, 100) > computeSprintSpeed(200, 50));
});

test('speedrun time, delta, and medal formatting', () => {
  assert.equal(formatTime(0), '00:00.00');
  assert.equal(formatTime(65.429), '01:05.42');
  assert.equal(formatDelta(-1.25), '-1.25s');
  assert.equal(formatDelta(0.75), '+0.75s');
  assert.equal(computeMedal(28, 36), 'Gold');
  assert.equal(computeMedal(36, 36), 'Silver');
  assert.equal(computeMedal(44, 36), 'Bronze');
  assert.equal(computeMedal(70, 36), 'Finish');
});

test('ghost interpolation smoothly blends recorded samples', () => {
  const samples = [
    { t: 0, x: 100, y: 200, facing: 1 },
    { t: 1, x: 300, y: 100, facing: 1 },
    { t: 2, x: 300, y: 150, facing: -1 },
  ];
  const mid = interpolateGhost(samples, 0.5);
  assert.ok(mid);
  assert.equal(mid.x, 200);
  assert.equal(mid.y, 150);
  assert.equal(interpolateGhost([], 1), null);
});

test('physics resolves solid floor, wall stop, hazard, and portal overlap', () => {
  const W = 10;
  const H = 10;
  const tiles = new Uint8Array(W * H);
  // Floor at y = 5
  for (let x = 0; x < W; x++) setTile(tiles, W, H, x, 5, TileId.STONE);
  // Wall at x = 6, y = 4
  setTile(tiles, W, H, 6, 4, TileId.STONE);
  // Portal at x = 8, y = 4
  setTile(tiles, W, H, 8, 4, TileId.PORTAL);
  // Lava at x = 2, y = 4
  setTile(tiles, W, H, 2, 4, TileId.LAVA);

  // Falling onto floor
  const land = resolvePlayerPhysics(tiles, W, H, 4 * TILE_SIZE, 5 * TILE_SIZE - PLAYER_HEIGHT - 4, 0, 200, 0.05);
  assert.equal(land.grounded, true);
  assert.equal(land.vy, 0);

  // Hitting wall right
  const wall = resolvePlayerPhysics(tiles, W, H, 6 * TILE_SIZE - PLAYER_WIDTH - 2, 4 * TILE_SIZE, 200, 0, 0.05);
  assert.equal(wall.hitWallRight, true);
  assert.equal(wall.vx, 0);

  // Portal overlap
  const portal = resolvePlayerPhysics(tiles, W, H, 8 * TILE_SIZE + 2, 4 * TILE_SIZE, 0, 0, 0.016);
  assert.equal(portal.touchedPortal, true);

  // Lava overlap
  const lava = resolvePlayerPhysics(tiles, W, H, 2 * TILE_SIZE + 2, 4 * TILE_SIZE, 0, 0, 0.016);
  assert.equal(lava.touchedLava, true);
  assert.equal(lava.touchedHazard, true);
});

test('block placement and auto-bridge / auto-mine targeting rules', () => {
  const W = 10;
  const H = 10;
  const tiles = new Uint8Array(W * H);
  setTile(tiles, W, H, 2, 5, TileId.STONE);
  setTile(tiles, W, H, 4, 4, TileId.DIRT);

  const playerBox = { x: 2 * TILE_SIZE, y: 5 * TILE_SIZE - PLAYER_HEIGHT - 0.01, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  assert.equal(canPlaceBlockAt(tiles, W, H, 3, 5, playerBox, 5), true);
  assert.equal(canPlaceBlockAt(tiles, W, H, 3, 5, playerBox, 0), false);
  assert.equal(canPlaceBlockAt(tiles, W, H, 2, 4, playerBox, 5), false); // overlaps player

  // Grounded with gap ahead at x = 3, y = 5 -> auto-bridge targets (3, 5)
  const bridge = getAutoBridgeTarget(tiles, W, H, playerBox.x, playerBox.y, 1, true);
  assert.deepEqual(bridge, { tx: 3, ty: 5 });

  // Auto-mine ahead targets dirt at (4, 4)
  const mine = getAutoMineTarget(tiles, W, H, playerBox.x, playerBox.y, 1, 0);
  assert.deepEqual(mine, { tx: 4, ty: 4 });
});

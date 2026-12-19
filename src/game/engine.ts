import { soundEngine } from './audio';
import { pokiPortal } from './poki';
import {
  boxesOverlap,
  canPlaceBlockAt,
  computeMineDuration,
  computeSprintSpeed,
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
import { createTileAtlas, TileAtlas } from './textures';
import {
  EnemyEntity,
  GameMode,
  GhostSample,
  HudSnapshot,
  MAX_HP,
  PICKAXE_TIERS,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  REACH_TILES,
  StageData,
  StageRecord,
  TILE_DEFS,
  TILE_SIZE,
  TileId,
  TntFuse,
} from './types';

const STORAGE_KEY = 'speed-xd:records:v1';
const PARTICLE_POOL_SIZE = 320;
const TRAIL_SIZE = 10;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface TrailNode {
  x: number;
  y: number;
  alpha: number;
  facing: number;
}

interface PersistedData {
  records: Record<string, StageRecord>;
  highestUnlockedStage: number;
  muted?: boolean;
}

export interface DirectDomRefs {
  timerEl: HTMLSpanElement | null;
  hasteBarEl: HTMLDivElement | null;
  hasteGhostEl: HTMLDivElement | null;
  progressMarkerEl: HTMLDivElement | null;
  ghostMarkerEl: HTMLDivElement | null;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas: TileAtlas;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private domRefs: DirectDomRefs = {
    timerEl: null,
    hasteBarEl: null,
    hasteGhostEl: null,
    progressMarkerEl: null,
    ghostMarkerEl: null,
  };

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private worldTime = 0;
  private mode: GameMode = GameMode.TITLE;
  private resizeObserver: ResizeObserver | null = null;
  private viewW = 1280;
  private viewH = 720;
  private zoom = 1.35;

  // Stage & persistence
  private stageIndex = 0;
  private stage!: StageData;
  private records: Record<string, StageRecord> = {};
  private highestUnlockedStage = 0;

  // Run state
  private runTime = 0;
  private timerRunning = false;
  private hitstopTimer = 0;
  private trauma = 0;
  private endBeatTimer = 0;
  private pendingEndMode: GameMode.VICTORY | GameMode.DEFEAT | null = null;
  private endSnapshotTime = 0;
  private endSplits: (number | null)[] = [];
  private isNewBest = false;
  private damageTaken = 0;
  private oresBroken = 0;
  private blocksMined = 0;
  private lastSplitDelta: number | null = null;
  private lastSplitLabel: string | null = null;
  private lastSplitKey = 0;
  private hudEmitAccum = 0;
  private adBreakActive = false;
  private lastTimerText = '';

  // Player state
  private px = 100;
  private py = 400;
  private pvx = 0;
  private pvy = 0;
  private facing = 1;
  private grounded = false;
  private wasGrounded = false;
  private wallSlideDir = 0; // -1 left, 1 right, 0 none
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private dashBufferTimer = 0;
  private dashCooldown = 0;
  private dashActiveTimer = 0;
  private invulnTimer = 0;
  private flashTimer = 0;
  private hp = MAX_HP;
  private blocks = 12;
  private oreXp = 0;
  private pickaxeTier = 0;
  private haste = 0;
  private hasteGhost = 0;
  private walkDist = 0;
  private squashX = 1;
  private squashY = 1;
  private swingTimer = 0;
  private lastCheckpointX = 100;
  private lastCheckpointY = 400;
  private scarfPoints: Array<{ x: number; y: number }> = [];

  // Mining state
  private mineTargetX = -1;
  private mineTargetY = -1;
  private mineProgress = 0;
  private mineHitSoundTimer = 0;
  private placeCooldown = 0;

  // Entities & pools
  private tntFuses: TntFuse[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;
  private floats: FloatingText[] = [];
  private trail: TrailNode[] = [];
  private trailAccum = 0;

  // Ghost recording
  private currentGhost: GhostSample[] = [];
  private ghostSampleAccum = 0;

  // Camera
  private camX = 0;
  private camY = 0;

  // Input state
  private keys = new Set<string>();
  private pointerScreenX = 0;
  private pointerScreenY = 0;
  private pointerMovedAt = -10;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private virtualInputs = {
    left: false,
    right: false,
    jumpHeld: false,
    mine: false,
  };

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.atlas = createTileAtlas();

    // Initialize fixed-size particle pool (zero GC in loop)
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, size: 4, life: 0, maxLife: 1, color: '#fff', gravity: 480,
      });
    }

    this.loadPersisted();
    this.loadStage(0, true);
    this.bindEvents();
    this.handleResize();

    // Support ?autostart=1 for fast entry & verification (skip audio unlock without gesture)
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startRun(0, true);
    } else {
      this.setMode(GameMode.TITLE);
    }

    this.lastFrameMs = performance.now();
    pokiPortal.gameLoadingFinished();
    this.loop(this.lastFrameMs);
  }

  public setDomRefs(refs: DirectDomRefs): void {
    this.domRefs = refs;
    this.syncDirectDom();
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  private loadPersisted(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedData;
        if (parsed.records) this.records = parsed.records;
        if (typeof parsed.highestUnlockedStage === 'number') {
          this.highestUnlockedStage = Math.max(0, Math.min(STAGE_CONFIGS.length - 1, parsed.highestUnlockedStage));
        }
        if (typeof parsed.muted === 'boolean') {
          soundEngine.setMuted(parsed.muted);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private savePersisted(): void {
    try {
      const data: PersistedData = {
        records: this.records,
        highestUnlockedStage: this.highestUnlockedStage,
        muted: soundEngine.isMuted(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(240, h);
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    // Comfortable framing across desktop and mobile viewports
    if (this.viewW < 640) {
      this.zoom = Math.max(0.88, this.viewH / 520);
    } else {
      this.zoom = Math.max(1.1, Math.min(1.75, this.viewH / 500));
    }
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.virtualInputs.left = false;
    this.virtualInputs.right = false;
    this.virtualInputs.jumpHeld = false;
    this.virtualInputs.mine = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.onBlur();
  };

  private onMouseMove = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerScreenX = e.clientX - rect.left;
    this.pointerScreenY = e.clientY - rect.top;
    this.pointerMovedAt = this.worldTime;
  };

  private onMouseDown = (e: MouseEvent): void => {
    soundEngine.unlock();
    const rect = this.canvas.getBoundingClientRect();
    this.pointerScreenX = e.clientX - rect.left;
    this.pointerScreenY = e.clientY - rect.top;
    this.pointerMovedAt = this.worldTime;

    if (this.mode !== GameMode.PLAYING || this.adBreakActive) return;
    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.startTimerIfIdle();
      this.swingTimer = 0.2;
      this.tryHitEnemyWithPickaxe();
    } else if (e.button === 2) {
      this.mouseRightDown = true;
      this.startTimerIfIdle();
      this.tryPlaceBlock(true);
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    soundEngine.unlock();
    const code = e.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    const isRepeat = e.repeat;
    this.keys.add(code);

    if (code === 'KeyM' && !isRepeat) {
      this.toggleMute();
      return;
    }

    if (this.adBreakActive) {
      return;
    }

    if (this.mode === GameMode.TITLE) {
      if ((code === 'Enter' || code === 'Space') && !isRepeat) {
        this.startRun(this.stageIndex);
      }
      return;
    }

    if (this.mode === GameMode.PAUSED) {
      if ((code === 'Escape' || code === 'KeyP') && !isRepeat) {
        this.resume();
      } else if (code === 'KeyR' && !isRepeat) {
        this.startRun(this.stageIndex);
      }
      return;
    }

    if (this.mode === GameMode.VICTORY || this.mode === GameMode.DEFEAT) {
      if ((code === 'KeyR' || code === 'Enter' || code === 'Space') && !isRepeat) {
        this.startRun(this.stageIndex);
      }
      return;
    }

    // PLAYING mode edges
    if ((code === 'Escape' || code === 'KeyP') && !isRepeat) {
      this.pause();
      return;
    }
    if (code === 'KeyR' && !isRepeat) {
      this.startRun(this.stageIndex);
      return;
    }
    if ((code === 'Space' || code === 'KeyW' || code === 'ArrowUp') && !isRepeat) {
      this.jumpBufferTimer = 0.13;
      this.startTimerIfIdle();
    }
    if ((code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL' || code === 'KeyX') && !isRepeat) {
      this.dashBufferTimer = 0.12;
      this.startTimerIfIdle();
    }
    if ((code === 'KeyE' || code === 'KeyK' || code === 'KeyC') && !isRepeat) {
      this.startTimerIfIdle();
      this.tryPlaceBlock(false);
    }
    if ((code === 'KeyF' || code === 'KeyJ' || code === 'KeyZ') && !isRepeat) {
      this.startTimerIfIdle();
      this.swingTimer = 0.2;
      this.tryHitEnemyWithPickaxe();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keys.delete(code);

    // Variable jump cut when releasing jump early while rising
    if (
      this.mode === GameMode.PLAYING &&
      (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') &&
      this.pvy < -150
    ) {
      this.pvy *= 0.48;
    }
  };

  // --- Public UI controls ---
  private executeStartRun(stageIdx?: number, silentUnlock = false): void {
    if (!silentUnlock) soundEngine.unlock();
    const target = typeof stageIdx === 'number' ? stageIdx : this.stageIndex;
    this.loadStage(target, false);
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.canvas.focus?.();
    this.setMode(GameMode.PLAYING);
  }

  public startRun(stageIdx?: number, silentUnlock = false): void {
    if (this.adBreakActive) return;
    // Trigger Poki commercialBreak right before restarting after a game over / victory
    if (this.mode === GameMode.VICTORY || this.mode === GameMode.DEFEAT) {
      void pokiPortal.runCommercialBreak({
        onPauseForAd: () => this.enterAdBreak(),
        onResumeAfterAd: () => {
          this.exitAdBreak();
          this.executeStartRun(stageIdx, silentUnlock);
        },
      });
      return;
    }
    this.executeStartRun(stageIdx, silentUnlock);
  }

  private enterAdBreak(): void {
    this.adBreakActive = true;
    this.onBlur();
    soundEngine.setAdMuted(true);
    document.body.dataset.ad = 'active';
  }

  private exitAdBreak(): void {
    this.adBreakActive = false;
    soundEngine.setAdMuted(false);
    this.lastFrameMs = performance.now();
    delete document.body.dataset.ad;
  }

  public selectStagePreview(stageIdx: number): void {
    if (this.adBreakActive) return;
    if (stageIdx < 0 || stageIdx >= STAGE_CONFIGS.length) return;
    if (stageIdx > this.highestUnlockedStage) return;
    this.loadStage(stageIdx, true);
    this.emitHud();
  }

  public pause(): void {
    if (this.mode !== GameMode.PLAYING || this.adBreakActive) return;
    this.onBlur();
    this.setMode(GameMode.PAUSED);
  }

  public resume(): void {
    if (this.mode !== GameMode.PAUSED || this.adBreakActive) return;
    this.onBlur();
    this.lastFrameMs = performance.now();
    this.setMode(GameMode.PLAYING);
  }

  public returnToTitle(): void {
    if (this.adBreakActive) return;
    this.onBlur();
    this.loadStage(this.stageIndex, true);
    this.setMode(GameMode.TITLE);
  }

  public toggleMute(): void {
    soundEngine.toggleMute();
    this.savePersisted();
    this.emitHud();
  }

  public nextStage(): void {
    if (this.adBreakActive) return;
    const next = Math.min(STAGE_CONFIGS.length - 1, this.stageIndex + 1);
    void pokiPortal.runCommercialBreak({
      onPauseForAd: () => this.enterAdBreak(),
      onResumeAfterAd: () => {
        this.exitAdBreak();
        this.executeStartRun(next, false);
      },
    });
  }

  // Mobile virtual controls
  public setVirtualControl(action: 'left' | 'right' | 'jump' | 'mine' | 'place' | 'dash', pressed: boolean): void {
    soundEngine.unlock();
    if (action === 'left') this.virtualInputs.left = pressed;
    if (action === 'right') this.virtualInputs.right = pressed;
    if (action === 'mine') {
      this.virtualInputs.mine = pressed;
      if (pressed) {
        this.startTimerIfIdle();
        this.swingTimer = 0.2;
        this.tryHitEnemyWithPickaxe();
      }
    }
    if (action === 'jump') {
      this.virtualInputs.jumpHeld = pressed;
      if (pressed) {
        this.jumpBufferTimer = 0.13;
        this.startTimerIfIdle();
      } else if (this.pvy < -150) {
        this.pvy *= 0.48;
      }
    }
    if (action === 'place' && pressed) {
      this.startTimerIfIdle();
      this.tryPlaceBlock(false);
    }
    if (action === 'dash' && pressed) {
      this.dashBufferTimer = 0.12;
      this.startTimerIfIdle();
    }
  }

  private setMode(mode: GameMode): void {
    this.mode = mode;
    document.body.dataset.state =
      mode === GameMode.VICTORY ? 'gameover' : mode;
    if (mode === GameMode.PLAYING && !this.adBreakActive) {
      pokiPortal.gameplayStart();
    } else {
      pokiPortal.gameplayStop();
    }
    this.emitHud();
  }

  private loadStage(idx: number, isPreview: boolean): void {
    this.stageIndex = Math.max(0, Math.min(STAGE_CONFIGS.length - 1, idx));
    this.stage = buildStage(this.stageIndex);

    this.px = this.stage.spawnX;
    this.py = this.stage.spawnY;
    this.lastCheckpointX = this.px;
    this.lastCheckpointY = this.py;
    this.pvx = 0;
    this.pvy = 0;
    this.facing = 1;
    this.grounded = false;
    this.wasGrounded = false;
    this.wallSlideDir = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dashBufferTimer = 0;
    this.dashCooldown = 0;
    this.dashActiveTimer = 0;
    this.invulnTimer = 0;
    this.flashTimer = 0;
    this.hp = MAX_HP;
    this.blocks = this.stage.config.startingBlocks;
    this.oreXp = 0;
    this.pickaxeTier = 0;
    this.haste = 0;
    this.hasteGhost = 0;
    this.walkDist = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.swingTimer = 0;
    this.runTime = 0;
    this.timerRunning = false;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.endBeatTimer = 0;
    this.pendingEndMode = null;
    this.endSnapshotTime = 0;
    this.endSplits = this.stage.checkpoints.map(() => null);
    this.isNewBest = false;
    this.damageTaken = 0;
    this.oresBroken = 0;
    this.blocksMined = 0;
    this.lastSplitDelta = null;
    this.lastSplitLabel = null;
    this.mineTargetX = -1;
    this.mineTargetY = -1;
    this.mineProgress = 0;
    this.tntFuses = [];
    this.floats = [];
    this.trail = [];
    this.currentGhost = [];
    this.ghostSampleAccum = 0;
    this.scarfPoints = Array.from({ length: 5 }, (_, i) => ({ x: this.px - i * 4, y: this.py + 10 }));

    // Clear active particles
    for (const p of this.particles) p.active = false;

    const halfViewW = this.viewW / (2 * this.zoom);
    const minCamX = halfViewW + TILE_SIZE;
    this.camX = Math.max(minCamX, this.px + (isPreview ? 210 : 140));
    this.camY = this.py - (isPreview ? 58 : 30);
    this.syncDirectDom();
  }

  private startTimerIfIdle(): void {
    if (this.mode === GameMode.PLAYING && !this.timerRunning && !this.pendingEndMode) {
      this.timerRunning = true;
      this.currentGhost = [{ t: 0, x: this.px, y: this.py, facing: this.facing }];
    }
  }

  private screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
    const wx = this.camX + (sx - this.viewW / 2) / this.zoom;
    const wy = this.camY + (sy - this.viewH / 2) / this.zoom;
    return { wx, wy };
  }

  // --- Particle Pool ---
  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speed = 130,
    size = 4,
    gravity = 460,
    life = 0.45
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.85);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 8;
      p.y = y + (Math.random() - 0.5) * 8;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 45;
      p.size = size * (0.7 + Math.random() * 0.7);
      p.life = life * (0.65 + Math.random() * 0.65);
      p.maxLife = p.life;
      p.color = color;
      p.gravity = gravity;
    }
  }

  private spawnFloat(x: number, y: number, text: string, color: string): void {
    this.floats.push({ x, y, vy: -46, text, color, life: 0.78, maxLife: 0.78 });
  }

  // --- Block Breaking & TNT ---
  private breakTile(tx: number, ty: number, fromDashOrBlast = false): void {
    const { width, height } = this.stage.config;
    const id = getTile(this.stage.tiles, width, height, tx, ty);
    const def = TILE_DEFS[id];
    if (!def || !def.mineable) return;

    setTile(this.stage.tiles, width, height, tx, ty, TileId.AIR);
    const cx = tx * TILE_SIZE + TILE_SIZE / 2;
    const cy = ty * TILE_SIZE + TILE_SIZE / 2;

    this.blocksMined++;
    this.blocks += def.cobbleDrop;

    // Trigger TNT fuse instead of silently destroying it
    if (id === TileId.TNT) {
      this.tntFuses.push({ tileX: tx, tileY: ty, timer: 0.58, maxTimer: 0.58 });
      this.spawnFloat(cx, cy - 12, 'TNT!', '#ff8459');
      soundEngine.playTelegraph();
      this.haste = Math.min(100, this.haste + 14);
      this.emitHud();
      return;
    }

    const isOre = def.oreXp > 0;
    this.spawnParticles(cx, cy, def.particleColor, isOre ? 14 : 9, isOre ? 175 : 130, isOre ? 5 : 4);
    this.spawnParticles(cx, cy, def.secondaryColor, 5, 110, 4);

    if (isOre) {
      this.oresBroken++;
      this.oreXp += def.oreXp;
      this.haste = Math.min(100, this.haste + def.oreBoost);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.028);
      this.trauma = Math.min(1, this.trauma + 0.22);
      // Forward momentum kick on ore shatter
      if (Math.abs(this.pvx) > 40) {
        this.pvx += Math.sign(this.pvx) * 48;
      }
      const newTier = getPickaxeTierForXp(this.oreXp);
      if (newTier > this.pickaxeTier) {
        this.pickaxeTier = newTier;
        const tierInfo = PICKAXE_TIERS[newTier];
        soundEngine.playUpgrade();
        this.spawnFloat(this.px + PLAYER_WIDTH / 2, this.py - 20, `${tierInfo.name} Pick`, tierInfo.highlight);
      } else {
        this.spawnFloat(cx, cy - 10, '+Haste', '#4be89a');
      }
      soundEngine.playBlockBreak(true);
    } else {
      if (def.oreBoost > 0) this.haste = Math.min(100, this.haste + def.oreBoost);
      soundEngine.playBlockBreak(false);
    }

    if (fromDashOrBlast) {
      this.trauma = Math.min(1, this.trauma + 0.14);
    }

    this.mineProgress = 0;
    this.mineTargetX = -1;
    this.mineTargetY = -1;
    this.emitHud();
  }

  private detonateTnt(tx: number, ty: number): void {
    const { width, height } = this.stage.config;
    const cx = tx * TILE_SIZE + TILE_SIZE / 2;
    const cy = ty * TILE_SIZE + TILE_SIZE / 2;

    soundEngine.playExplosion();
    this.hitstopTimer = 0.06;
    this.trauma = Math.min(1, this.trauma + 0.65);
    this.spawnParticles(cx, cy, '#ff8e2b', 28, 250, 7, 260, 0.65);
    this.spawnParticles(cx, cy, '#fff0b3', 14, 210, 5, 160, 0.45);
    this.spawnParticles(cx, cy, '#4d4644', 18, 170, 8, -40, 0.8);

    const radius = 2;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > 5) continue;
        const ntx = tx + dx;
        const nty = ty + dy;
        const tid = getTile(this.stage.tiles, width, height, ntx, nty);
        if (tid === TileId.TNT) {
          // Chain reaction
          setTile(this.stage.tiles, width, height, ntx, nty, TileId.AIR);
          this.tntFuses.push({ tileX: ntx, tileY: nty, timer: 0.25, maxTimer: 0.25 });
        } else if (tid !== TileId.BEDROCK && tid !== TileId.OBSIDIAN && tid !== TileId.PORTAL && tid !== TileId.TORCH && tid !== TileId.LAVA && tid !== TileId.WATER) {
          const def = TILE_DEFS[tid];
          if (def && def.mineable) {
            setTile(this.stage.tiles, width, height, ntx, nty, TileId.AIR);
            this.blocksMined++;
            this.blocks += def.cobbleDrop;
            if (def.oreXp > 0) {
              this.oresBroken++;
              this.oreXp += def.oreXp;
              this.haste = Math.min(100, this.haste + def.oreBoost * 0.6);
            }
          }
        }
      }
    }

    // Blast nearby enemies
    for (const enemy of this.stage.enemies) {
      if (enemy.state === 'ko') continue;
      const d = Math.hypot(enemy.x + enemy.w / 2 - cx, enemy.y + enemy.h / 2 - cy);
      if (d < TILE_SIZE * 3.8) {
        this.koEnemy(enemy, enemy.x >= cx ? 1 : -1);
      }
    }

    // Speedrun rocket-boost impulse on player if nearby (fair non-fatal knock)
    const pdx = this.px + PLAYER_WIDTH / 2 - cx;
    const pdy = this.py + PLAYER_HEIGHT / 2 - cy;
    const pdist = Math.hypot(pdx, pdy);
    if (pdist < TILE_SIZE * 3.5 && pdist > 1) {
      const push = (1 - pdist / (TILE_SIZE * 3.5)) * 290;
      this.pvx += (pdx / pdist) * push;
      this.pvy = Math.min(this.pvy, -190 - push * 0.4);
      this.haste = Math.min(100, this.haste + 20);
    }

    const newTier = getPickaxeTierForXp(this.oreXp);
    if (newTier > this.pickaxeTier) this.pickaxeTier = newTier;
    this.emitHud();
  }

  private tryPlaceBlock(preferCursor: boolean): void {
    if (this.placeCooldown > 0 || this.blocks <= 0) return;
    const { width, height } = this.stage.config;
    const playerBox = { x: this.px, y: this.py, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
    let target: { tx: number; ty: number } | null = null;

    if (preferCursor && this.worldTime - this.pointerMovedAt < 3) {
      const { wx, wy } = this.screenToWorld(this.pointerScreenX, this.pointerScreenY);
      const tx = Math.floor(wx / TILE_SIZE);
      const ty = Math.floor(wy / TILE_SIZE);
      const dist = Math.hypot(
        tx * TILE_SIZE + TILE_SIZE / 2 - (this.px + PLAYER_WIDTH / 2),
        ty * TILE_SIZE + TILE_SIZE / 2 - (this.py + PLAYER_HEIGHT / 2)
      );
      if (dist <= REACH_TILES * TILE_SIZE && canPlaceBlockAt(this.stage.tiles, width, height, tx, ty, playerBox, this.blocks)) {
        target = { tx, ty };
      }
    }

    if (!target) {
      const auto = getAutoBridgeTarget(this.stage.tiles, width, height, this.px, this.py, this.facing, this.grounded);
      if (canPlaceBlockAt(this.stage.tiles, width, height, auto.tx, auto.ty, playerBox, this.blocks)) {
        target = auto;
      }
    }

    if (target) {
      setTile(this.stage.tiles, width, height, target.tx, target.ty, TileId.COBBLESTONE);
      this.blocks--;
      this.placeCooldown = 0.09;
      this.swingTimer = 0.14;
      soundEngine.playPlace();
      this.spawnParticles(
        target.tx * TILE_SIZE + TILE_SIZE / 2,
        target.ty * TILE_SIZE + TILE_SIZE / 2,
        '#9ea5b0',
        6,
        75,
        3.5,
        300,
        0.28
      );
      this.emitHud();
    }
  }

  private getCurrentMineCandidate(): { tx: number; ty: number } | null {
    const { width, height } = this.stage.config;
    // Cursor aim takes priority when actively clicking left mouse
    if (this.mouseLeftDown) {
      const { wx, wy } = this.screenToWorld(this.pointerScreenX, this.pointerScreenY);
      const tx = Math.floor(wx / TILE_SIZE);
      const ty = Math.floor(wy / TILE_SIZE);
      const dist = Math.hypot(
        tx * TILE_SIZE + TILE_SIZE / 2 - (this.px + PLAYER_WIDTH / 2),
        ty * TILE_SIZE + TILE_SIZE / 2 - (this.py + PLAYER_HEIGHT / 2)
      );
      if (dist <= REACH_TILES * TILE_SIZE) {
        const id = getTile(this.stage.tiles, width, height, tx, ty);
        if (TILE_DEFS[id]?.mineable) return { tx, ty };
      }
    }
    const dyIntent =
      this.keys.has('KeyS') || this.keys.has('ArrowDown')
        ? 1
        : this.keys.has('KeyW') || this.keys.has('ArrowUp')
        ? -1
        : 0;
    return getAutoMineTarget(this.stage.tiles, width, height, this.px, this.py, this.facing, dyIntent);
  }

  private tryHitEnemyWithPickaxe(): void {
    const hitBox = {
      x: this.facing > 0 ? this.px + 6 : this.px - 34,
      y: this.py - 8,
      w: PLAYER_WIDTH + 28,
      h: PLAYER_HEIGHT + 16,
    };
    for (const enemy of this.stage.enemies) {
      if (enemy.state === 'ko') continue;
      if (boxesOverlap(hitBox, enemy)) {
        this.damageEnemy(enemy, this.facing);
      }
    }
  }

  private damageEnemy(enemy: EnemyEntity, knockDir: number): void {
    enemy.hp -= 1;
    enemy.flashTimer = 0.1;
    enemy.vx = knockDir * 190;
    enemy.vy = -170;
    if (enemy.hp <= 0) {
      this.koEnemy(enemy, knockDir);
    } else {
      soundEngine.playMineHit(true);
      this.spawnParticles(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, '#f4f1ea', 6, 110, 4);
    }
  }

  private koEnemy(enemy: EnemyEntity, knockDir: number): void {
    enemy.state = 'ko';
    enemy.koTimer = 0.42;
    enemy.vx = knockDir * 220;
    enemy.vy = -240;
    enemy.flashTimer = 0.12;
    this.haste = Math.min(100, this.haste + 18);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.036);
    this.trauma = Math.min(1, this.trauma + 0.2);
    soundEngine.playEnemyKo();
    this.spawnParticles(
      enemy.x + enemy.w / 2,
      enemy.y + enemy.h / 2,
      enemy.kind === 'slime' ? '#5ae056' : enemy.kind === 'creeper' ? '#57c947' : '#8570a8',
      14,
      160,
      5
    );
    this.spawnFloat(enemy.x + enemy.w / 2, enemy.y - 8, '+Boost', '#69ff9d');
  }

  private hurtPlayer(fromX: number, fellInLava: boolean): void {
    if (this.invulnTimer > 0 || this.pendingEndMode) return;
    this.hp = Math.max(0, this.hp - 1);
    this.damageTaken += 1;
    this.haste = Math.max(0, this.haste - 35);
    this.flashTimer = 0.14;
    this.invulnTimer = 1.15;
    this.hitstopTimer = 0.065;
    this.trauma = Math.min(1, this.trauma + 0.6);
    soundEngine.playHurt();

    this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py + PLAYER_HEIGHT / 2, '#ff5959', 16, 180, 5);

    if (this.hp <= 0) {
      this.pendingEndMode = GameMode.DEFEAT;
      this.endBeatTimer = 0.55;
      this.endSnapshotTime = this.runTime;
      this.timerRunning = false;
      soundEngine.playDefeat();
      this.emitHud();
      return;
    }

    if (fellInLava) {
      // Respawn swiftly at last checkpoint torch
      this.px = this.lastCheckpointX;
      this.py = this.lastCheckpointY - 6;
      this.pvx = 0;
      this.pvy = -120;
      this.spawnFloat(this.px + PLAYER_WIDTH / 2, this.py - 18, 'Checkpoint', '#ffd452');
    } else {
      const dir = this.px + PLAYER_WIDTH / 2 >= fromX ? 1 : -1;
      this.pvx = dir * 240;
      this.pvy = -250;
    }

    this.emitHud();
  }

  private finishVictory(): void {
    if (this.pendingEndMode) return;
    this.pendingEndMode = GameMode.VICTORY;
    this.endBeatTimer = 0.35;
    this.endSnapshotTime = this.runTime;
    this.timerRunning = false;
    this.endSplits = this.stage.checkpoints.map((cp) => cp.splitTime);

    const key = this.stage.config.id;
    const prev = this.records[key];
    if (!prev || this.endSnapshotTime < prev.bestTime) {
      this.isNewBest = true;
      this.records[key] = {
        bestTime: this.endSnapshotTime,
        bestSplits: this.stage.checkpoints.map((cp) => cp.splitTime ?? this.endSnapshotTime),
        ghost: this.currentGhost.slice(0, 900),
      };
    }
    if (this.stageIndex + 1 > this.highestUnlockedStage && this.stageIndex + 1 < STAGE_CONFIGS.length) {
      this.highestUnlockedStage = this.stageIndex + 1;
    }
    this.savePersisted();

    soundEngine.playVictory();
    this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py, '#2ee07d', 24, 240, 6, 220, 0.9);
    this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py, '#48e5ff', 18, 220, 5, 220, 0.85);
    this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py, '#ffd140', 18, 200, 6, 240, 0.95);
    this.emitHud();
  }

  // --- Main Fixed-Clamped Loop ---
  private loop = (now: number): void => {
    if (this.adBreakActive) {
      // Freeze simulation, timers, and animations while an ad break is playing
      this.lastFrameMs = now;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.worldTime += dt;

    if (this.mode === GameMode.PLAYING) {
      this.updatePlaying(dt);
    } else if (this.mode === GameMode.TITLE) {
      this.updateTitle(dt);
    }

    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateTitle(dt: number): void {
    // Scenic live world pan clamped inside the playable valley (never showing bedrock border)
    const halfViewW = this.viewW / (2 * this.zoom);
    const minCamX = halfViewW + TILE_SIZE;
    const desiredCamX = this.stage.spawnX + 260 + Math.sin(this.worldTime * 0.25) * 45;
    const targetCamX = Math.max(minCamX, desiredCamX);
    const targetCamY = this.stage.spawnY - 58 + Math.cos(this.worldTime * 0.22) * 8;
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 3);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 3);

    if (Math.random() < dt * 8) {
      this.spawnParticles(
        this.camX + (Math.random() - 0.5) * 480,
        this.camY + 60,
        this.stage.config.id === 'overworld' ? '#fff7d6' : this.stage.config.id === 'caverns' ? '#5ae8ff' : '#ff8e38',
        1,
        24,
        3,
        -22,
        1.8
      );
    }
    this.updateParticles(dt);
    this.updateScarf(dt, 1);
  }

  private updatePlaying(dt: number): void {
    // Always tick camera shake, hit flash & particles in real dt
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.updateParticles(dt);
    this.updateFloats(dt);

    // Delayed end-of-run beat for dramatic feel
    if (this.pendingEndMode) {
      this.endBeatTimer -= dt;
      if (this.endBeatTimer <= 0) {
        const finalMode = this.pendingEndMode;
        this.pendingEndMode = null;
        this.setMode(finalMode);
      }
      return;
    }

    // Sim-level hitstop freeze frame
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.timerRunning) {
      this.runTime += dt;
      this.ghostSampleAccum += dt;
      if (this.ghostSampleAccum >= 0.08 && this.currentGhost.length < 900) {
        this.ghostSampleAccum = 0;
        this.currentGhost.push({ t: Number(this.runTime.toFixed(2)), x: Math.round(this.px), y: Math.round(this.py), facing: this.facing });
      }
    }

    // Haste decay (slow enough to reward chaining ores & dashes)
    if (this.haste > 0) {
      this.haste = Math.max(0, this.haste - dt * 7.5);
    }
    this.hasteGhost += (this.haste - this.hasteGhost) * Math.min(1, dt * 4);

    // Read movement input
    const moveLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualInputs.left;
    const moveRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualInputs.right;
    const axis = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    if (axis !== 0) {
      this.facing = axis;
      this.startTimerIfIdle();
    }

    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    // Coyote timer
    if (this.grounded) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    // Execute buffered Dash
    if (this.dashBufferTimer > 0 && this.dashCooldown <= 0) {
      this.dashBufferTimer = 0;
      this.dashCooldown = 0.72;
      this.dashActiveTimer = 0.17;
      this.pvx = this.facing * 560;
      this.pvy = Math.min(this.pvy, 0) * 0.25;
      this.squashX = 1.28;
      this.squashY = 0.76;
      soundEngine.playDash();
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py + PLAYER_HEIGHT / 2, '#62ecff', 10, 140, 4, 80, 0.28);
    }

    // Horizontal acceleration
    const maxSpeed = computeSprintSpeed(275, this.haste);
    if (this.dashActiveTimer > 0) {
      this.dashActiveTimer = Math.max(0, this.dashActiveTimer - dt);
      this.trailAccum += dt;
      if (this.trailAccum >= 0.025) {
        this.trailAccum = 0;
        this.trail.push({ x: this.px, y: this.py, alpha: 0.7, facing: this.facing });
        if (this.trail.length > TRAIL_SIZE) this.trail.shift();
      }
      // Smash fragile blocks directly ahead while dashing!
      const aheadTx = Math.floor((this.px + (this.facing > 0 ? PLAYER_WIDTH + 6 : -6)) / TILE_SIZE);
      for (const oy of [6, PLAYER_HEIGHT - 6]) {
        const ty = Math.floor((this.py + oy) / TILE_SIZE);
        const tid = getTile(this.stage.tiles, this.stage.config.width, this.stage.config.height, aheadTx, ty);
        if (TILE_DEFS[tid]?.dashSmash) {
          this.breakTile(aheadTx, ty, true);
        }
      }
    } else {
      const accel = this.grounded ? 2100 : 1450;
      const targetVx = axis * maxSpeed;
      if (this.pvx < targetVx) this.pvx = Math.min(targetVx, this.pvx + accel * dt);
      else if (this.pvx > targetVx) this.pvx = Math.max(targetVx, this.pvx - accel * dt);
    }

    // Gravity
    const gravity = this.dashActiveTimer > 0 ? 180 : 1180;
    this.pvy = Math.min(720, this.pvy + gravity * dt);

    // Wall slide slowdown
    if (!this.grounded && this.wallSlideDir !== 0 && this.pvy > 140 && axis === this.wallSlideDir) {
      this.pvy = 140;
    }

    // Jump / Wall-Jump execution
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        this.pvy = -445;
        this.grounded = false;
        this.squashX = 0.82;
        this.squashY = 1.2;
        soundEngine.playJump(false);
        this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py + PLAYER_HEIGHT, '#dfd7c8', 6, 85, 4, 240, 0.3);
      } else if (this.wallSlideDir !== 0) {
        this.jumpBufferTimer = 0;
        this.pvy = -435;
        this.pvx = -this.wallSlideDir * 330;
        this.facing = -this.wallSlideDir;
        this.haste = Math.min(100, this.haste + 6);
        this.squashX = 0.8;
        this.squashY = 1.22;
        soundEngine.playJump(true);
        this.spawnParticles(
          this.px + (this.wallSlideDir > 0 ? PLAYER_WIDTH : 0),
          this.py + PLAYER_HEIGHT / 2,
          '#dfd7c8',
          6,
          100,
          4,
          200,
          0.3
        );
      }
    }

    // Resolve physics
    const res = resolvePlayerPhysics(
      this.stage.tiles,
      this.stage.config.width,
      this.stage.config.height,
      this.px,
      this.py,
      this.pvx,
      this.pvy,
      dt
    );
    const dxMoved = Math.abs(res.x - this.px);
    this.px = res.x;
    this.py = res.y;
    this.pvx = res.vx;
    this.pvy = res.vy;
    this.wasGrounded = this.grounded;
    this.grounded = res.grounded;
    this.wallSlideDir = res.hitWallRight ? 1 : res.hitWallLeft ? -1 : 0;

    if (res.inWater) {
      this.pvx *= 0.92;
      this.pvy = Math.min(this.pvy, 160);
    }

    if (this.grounded && !this.wasGrounded) {
      this.squashX = 1.22;
      this.squashY = 0.78;
      this.spawnParticles(this.px + PLAYER_WIDTH / 2, this.py + PLAYER_HEIGHT, '#c9c0b1', 5, 70, 3.5, 220, 0.25);
    }
    if (this.grounded) {
      this.walkDist += dxMoved;
    }

    // Damp squash/stretch back to (1,1)
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

    // Mining loop
    const isMining =
      this.mouseLeftDown ||
      this.keys.has('KeyF') ||
      this.keys.has('KeyJ') ||
      this.keys.has('KeyZ') ||
      this.virtualInputs.mine;

    if (isMining) {
      this.swingTimer = Math.max(this.swingTimer, 0.14);
      const target = this.getCurrentMineCandidate();
      if (target) {
        if (target.tx !== this.mineTargetX || target.ty !== this.mineTargetY) {
          this.mineTargetX = target.tx;
          this.mineTargetY = target.ty;
          this.mineProgress = 0;
        }
        const tid = getTile(this.stage.tiles, this.stage.config.width, this.stage.config.height, target.tx, target.ty);
        const duration = computeMineDuration(tid, this.pickaxeTier, this.haste);
        this.mineProgress += dt / duration;
        this.mineHitSoundTimer -= dt;
        if (this.mineHitSoundTimer <= 0) {
          this.mineHitSoundTimer = 0.12;
          soundEngine.playMineHit((TILE_DEFS[tid]?.hardness ?? 0) >= 0.38);
          this.spawnParticles(
            target.tx * TILE_SIZE + TILE_SIZE / 2,
            target.ty * TILE_SIZE + TILE_SIZE / 2,
            TILE_DEFS[tid]?.particleColor ?? '#aaa',
            2,
            85,
            3,
            360,
            0.22
          );
        }
        if (this.mineProgress >= 1) {
          this.breakTile(target.tx, target.ty);
        }
      } else {
        this.mineProgress = 0;
        this.mineTargetX = -1;
        this.mineTargetY = -1;
      }
    } else {
      this.mineProgress = Math.max(0, this.mineProgress - dt * 2.5);
    }

    // Continuous right-click speed bridging
    if (this.mouseRightDown) {
      this.tryPlaceBlock(true);
    }

    // Hazard / Portal / Checkpoints
    if (res.touchedPortal) {
      this.finishVictory();
      return;
    }
    if (res.touchedHazard || this.py > this.stage.config.height * TILE_SIZE + 40) {
      this.hurtPlayer(this.px, res.touchedLava || this.py > this.stage.config.height * TILE_SIZE + 20);
    }

    this.updateCheckpoints();
    this.updateTntFuses(dt);
    this.updateEnemies(dt);
    this.updateScarf(dt, this.facing);

    // Fade dash trail
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].alpha -= dt * 3.8;
      if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
    }

    // Camera follow with speed look-ahead (clamped past left/right bedrock walls)
    const lookAheadX = this.facing * 95 + this.pvx * 0.18;
    const halfViewW = this.viewW / (2 * this.zoom);
    const minCamX = halfViewW + TILE_SIZE;
    const maxCamX = this.stage.config.width * TILE_SIZE - halfViewW - TILE_SIZE;
    const targetCamX = Math.max(
      minCamX,
      Math.min(maxCamX, this.px + lookAheadX)
    );
    const targetCamY = Math.max(
      this.viewH / (2 * this.zoom),
      Math.min(this.stage.config.height * TILE_SIZE - this.viewH / (2 * this.zoom), this.py - 18)
    );
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 7.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 5.5);

    this.syncDirectDom();
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.12) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateCheckpoints(): void {
    const rec = this.records[this.stage.config.id];
    for (const cp of this.stage.checkpoints) {
      if (cp.activated) continue;
      const cx = cp.tileX * TILE_SIZE + TILE_SIZE / 2;
      if (this.px + PLAYER_WIDTH >= cx - 22) {
        cp.activated = true;
        cp.splitTime = this.runTime;
        this.lastCheckpointX = cp.tileX * TILE_SIZE;
        this.lastCheckpointY = (cp.tileY - 1) * TILE_SIZE;
        this.blocks += 4;
        soundEngine.playCheckpoint();
        this.spawnParticles(cx, (cp.tileY - 1) * TILE_SIZE, '#ffd452', 16, 160, 4.5, 180, 0.55);

        if (rec && typeof rec.bestSplits?.[cp.id] === 'number') {
          this.lastSplitDelta = this.runTime - rec.bestSplits[cp.id];
          this.lastSplitLabel = `CP${cp.id + 1}`;
          this.lastSplitKey++;
        } else {
          this.lastSplitDelta = null;
          this.lastSplitLabel = `CP${cp.id + 1} · ${formatTime(this.runTime)}`;
          this.lastSplitKey++;
        }
        this.emitHud();
      }
    }
  }

  private updateTntFuses(dt: number): void {
    for (let i = this.tntFuses.length - 1; i >= 0; i--) {
      const f = this.tntFuses[i];
      f.timer -= dt;
      if (Math.random() < dt * 16) {
        this.spawnParticles(
          f.tileX * TILE_SIZE + TILE_SIZE / 2,
          f.tileY * TILE_SIZE + 4,
          '#fff5b3',
          1,
          50,
          3,
          -40,
          0.2
        );
      }
      if (f.timer <= 0) {
        this.tntFuses.splice(i, 1);
        this.detonateTnt(f.tileX, f.tileY);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const pBox = { x: this.px, y: this.py, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
    const pCx = this.px + PLAYER_WIDTH / 2;
    const pCy = this.py + PLAYER_HEIGHT / 2;

    for (let i = this.stage.enemies.length - 1; i >= 0; i--) {
      const e = this.stage.enemies[i];
      e.animPhase += dt * 5;
      e.flashTimer = Math.max(0, e.flashTimer - dt);

      if (e.state === 'ko') {
        e.vy += 880 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.koTimer -= dt;
        if (e.koTimer <= 0) this.stage.enemies.splice(i, 1);
        continue;
      }

      const eCx = e.x + e.w / 2;
      const eCy = e.y + e.h / 2;
      const dist = Math.hypot(pCx - eCx, pCy - eCy);

      if (e.kind === 'slime') {
        // Policy 1: Hopping Slime (telegraphs crouch before leaping)
        e.vy = Math.min(600, e.vy + 1000 * dt);
        e.stateTimer -= dt;
        if (e.state === 'idle' && e.stateTimer <= 0 && e.grounded) {
          e.facing = pCx >= eCx ? 1 : -1;
          if (dist < 290) {
            e.state = 'telegraph';
            e.stateTimer = 0.34;
          } else {
            e.stateTimer = 0.8;
            e.vx = (Math.random() > 0.5 ? 1 : -1) * 65;
            e.vy = -210;
            e.grounded = false;
          }
        } else if (e.state === 'telegraph') {
          e.vx *= 0.7;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.vx = e.facing * 165;
            e.vy = -345;
            e.grounded = false;
          }
        } else if (e.state === 'attack' && e.grounded) {
          e.state = 'idle';
          e.stateTimer = 0.75;
          e.vx = 0;
        }
        const mr = resolvePlayerPhysics(this.stage.tiles, this.stage.config.width, this.stage.config.height, e.x, e.y, e.vx, e.vy, dt);
        e.x = mr.x; e.y = mr.y; e.vx = mr.vx; e.vy = mr.vy; e.grounded = mr.grounded;
      } else if (e.kind === 'bat') {
        // Policy 2: Swooping Bat (hovers, locks telegraph line, then dives)
        e.stateTimer -= dt;
        if (e.state === 'idle') {
          e.y = e.homeY + Math.sin(e.animPhase * 0.8) * 14;
          e.x = e.homeX + Math.cos(e.animPhase * 0.45) * 38;
          if (dist < 260 && e.stateTimer <= 0) {
            e.state = 'telegraph';
            e.stateTimer = 0.42;
            const ang = Math.atan2(pCy - eCy, pCx - eCx);
            e.vx = Math.cos(ang) * 265;
            e.vy = Math.sin(ang) * 265;
            soundEngine.playTelegraph();
          }
        } else if (e.state === 'telegraph') {
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.7;
          }
        } else if (e.state === 'attack') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = 1.0;
          }
        } else if (e.state === 'recover') {
          e.x += (e.homeX - e.x) * Math.min(1, dt * 2.5);
          e.y += (e.homeY - e.y) * Math.min(1, dt * 2.5);
          if (e.stateTimer <= 0) {
            e.state = 'idle';
            e.stateTimer = 0.9;
          }
        }
      } else if (e.kind === 'creeper') {
        // Policy 3: Telegraph Charger / Creeper (flashes & charges toward player)
        e.vy = Math.min(600, e.vy + 1000 * dt);
        e.stateTimer -= dt;
        if (e.state === 'idle') {
          e.facing = pCx >= eCx ? 1 : -1;
          if (dist < 210) {
            e.state = 'telegraph';
            e.stateTimer = 0.48;
            soundEngine.playTelegraph();
            e.vx = 0;
          } else {
            e.vx = Math.sin(e.animPhase * 0.35) * 45;
          }
        } else if (e.state === 'telegraph') {
          e.vx = 0;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.55;
            e.vx = e.facing * 235;
          }
        } else if (e.state === 'attack') {
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = 0.9;
            e.vx *= 0.2;
          }
        } else if (e.state === 'recover') {
          e.vx *= 0.8;
          if (e.stateTimer <= 0) e.state = 'idle';
        }
        const mr = resolvePlayerPhysics(this.stage.tiles, this.stage.config.width, this.stage.config.height, e.x, e.y, e.vx, e.vy, dt);
        e.x = mr.x; e.y = mr.y; e.vx = mr.vx; e.vy = mr.vy; e.grounded = mr.grounded;
      }

      // Player collision with enemy
      if (boxesOverlap(pBox, e)) {
        const isStomp = this.pvy > 40 && this.py + PLAYER_HEIGHT - 8 < e.y + e.h * 0.55;
        if (this.dashActiveTimer > 0) {
          this.koEnemy(e, this.facing);
        } else if (isStomp) {
          this.pvy = -370;
          this.koEnemy(e, this.facing);
        } else {
          this.hurtPlayer(eCx, false);
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateFloats(dt: number): void {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.y += f.vy * dt;
      f.life -= dt;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
  }

  private updateScarf(dt: number, facing: number): void {
    const anchorX = this.px + (facing > 0 ? 4 : PLAYER_WIDTH - 4);
    const anchorY = this.py + 12;
    this.scarfPoints[0].x = anchorX;
    this.scarfPoints[0].y = anchorY;
    for (let i = 1; i < this.scarfPoints.length; i++) {
      const prev = this.scarfPoints[i - 1];
      const curr = this.scarfPoints[i];
      const windX = -facing * (this.haste > 30 ? 7 : 4.5);
      const waveY = Math.sin(this.worldTime * 11 + i * 0.9) * 1.4;
      curr.x += (prev.x + windX - curr.x) * Math.min(1, dt * 18);
      curr.y += (prev.y + waveY - curr.y) * Math.min(1, dt * 18);
    }
  }

  private syncDirectDom(): void {
    if (this.domRefs.timerEl) {
      const nextText = formatTime(this.runTime);
      if (nextText !== this.lastTimerText) {
        this.lastTimerText = nextText;
        this.domRefs.timerEl.textContent = nextText;
      }
    }
    if (this.domRefs.hasteBarEl) {
      this.domRefs.hasteBarEl.style.transform = `scaleX(${Math.max(0, Math.min(1, this.haste / 100))})`;
    }
    if (this.domRefs.hasteGhostEl) {
      this.domRefs.hasteGhostEl.style.transform = `scaleX(${Math.max(0, Math.min(1, this.hasteGhost / 100))})`;
    }
    const goalX = this.stage.portalTileX * TILE_SIZE;
    const prog = Math.max(0, Math.min(1, (this.px - this.stage.spawnX) / Math.max(1, goalX - this.stage.spawnX)));
    if (this.domRefs.progressMarkerEl) {
      this.domRefs.progressMarkerEl.style.left = `${(prog * 100).toFixed(2)}%`;
    }
    if (this.domRefs.ghostMarkerEl) {
      const rec = this.records[this.stage.config.id];
      const g = rec && this.timerRunning ? interpolateGhost(rec.ghost, this.runTime) : null;
      if (g) {
        const gp = Math.max(0, Math.min(1, (g.x - this.stage.spawnX) / Math.max(1, goalX - this.stage.spawnX)));
        this.domRefs.ghostMarkerEl.style.opacity = '1';
        this.domRefs.ghostMarkerEl.style.left = `${(gp * 100).toFixed(2)}%`;
      } else {
        this.domRefs.ghostMarkerEl.style.opacity = '0';
      }
    }
  }

  private emitHud(): void {
    const goalX = this.stage.portalTileX * TILE_SIZE;
    const progress = Math.max(0, Math.min(1, (this.px - this.stage.spawnX) / Math.max(1, goalX - this.stage.spawnX)));
    const rec = this.records[this.stage.config.id];
    const g = rec && this.timerRunning ? interpolateGhost(rec.ghost, this.runTime) : null;
    const ghostProgress = g
      ? Math.max(0, Math.min(1, (g.x - this.stage.spawnX) / Math.max(1, goalX - this.stage.spawnX)))
      : null;

    this.onHudUpdate({
      mode: this.mode,
      stageIndex: this.stageIndex,
      stageName: this.stage.config.name,
      biome: this.stage.config.id,
      hp: this.hp,
      maxHp: MAX_HP,
      blocks: this.blocks,
      oresBroken: this.oresBroken,
      blocksMined: this.blocksMined,
      pickaxeTier: this.pickaxeTier,
      haste: this.haste,
      dashReady: Math.max(0, Math.min(1, 1 - this.dashCooldown / 0.72)),
      muted: soundEngine.isMuted(),
      progress,
      ghostProgress,
      checkpoints: this.stage.checkpoints.map((c) => c.activated),
      bestTime: rec ? rec.bestTime : null,
      lastSplitDelta: this.lastSplitDelta,
      lastSplitLabel: this.lastSplitLabel,
      lastSplitKey: this.lastSplitKey,
      damageTaken: this.damageTaken,
      timerRunning: this.timerRunning,
      isNewBest: this.isNewBest,
      highestUnlockedStage: this.highestUnlockedStage,
      endTime: this.endSnapshotTime || this.runTime,
      endSplits: this.endSplits.length ? this.endSplits : this.stage.checkpoints.map((c) => c.splitTime),
      distancePercent: Math.round(progress * 100),
    });
  }

  // --- Rendering ---
  private render(): void {
    const ctx = this.ctx;
    const { config } = this.stage;

    // 1. Sky / Biome Backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    skyGrad.addColorStop(0, config.skyTop);
    skyGrad.addColorStop(1, config.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    this.renderParallaxBackground(ctx);

    // 2. Camera transform with decaying trauma^2 shake
    const shakeAmt = this.trauma * this.trauma * 9;
    const shakeX = (Math.random() * 2 - 1) * shakeAmt;
    const shakeY = (Math.random() * 2 - 1) * shakeAmt;

    ctx.save();
    ctx.translate(this.viewW / 2 + shakeX, this.viewH / 2 + shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));
    ctx.imageSmoothingEnabled = false;

    // 3. Visible Tilemap
    const halfW = this.viewW / (2 * this.zoom) + TILE_SIZE * 2;
    const halfH = this.viewH / (2 * this.zoom) + TILE_SIZE * 2;
    const minTx = Math.max(0, Math.floor((this.camX - halfW) / TILE_SIZE));
    const maxTx = Math.min(config.width - 1, Math.ceil((this.camX + halfW) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor((this.camY - halfH) / TILE_SIZE));
    const maxTy = Math.min(config.height - 1, Math.ceil((this.camY + halfH) / TILE_SIZE));

    this.renderDecorations(ctx, minTx, maxTx);
    this.renderTiles(ctx, minTx, maxTx, minTy, maxTy);
    this.renderTntFuses(ctx);
    this.renderCheckpoints(ctx);
    this.renderMineHighlight(ctx);

    // 4. Ghost runner (PB replay)
    const rec = this.records[config.id];
    if (rec && this.mode === GameMode.PLAYING && this.timerRunning) {
      const g = interpolateGhost(rec.ghost, this.runTime);
      if (g) {
        this.renderGhostRunner(ctx, g.x, g.y, g.facing);
      }
    }

    // 5. Dash afterimages
    for (const tr of this.trail) {
      ctx.save();
      ctx.globalAlpha = tr.alpha * 0.45;
      ctx.fillStyle = '#4be8ff';
      ctx.fillRect(tr.x + 2, tr.y + 2, PLAYER_WIDTH - 4, PLAYER_HEIGHT - 4);
      ctx.restore();
    }

    // 6. Enemies
    this.renderEnemies(ctx);

    // 7. Player
    this.renderPlayer(ctx);

    // 8. Pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 9. Floating world cues (+Haste, Checkpoint, Upgrade)
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = '#0e1014';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Low HP peripheral danger vignette (1 heart left)
    if (this.mode === GameMode.PLAYING && this.hp === 1) {
      const pulse = 0.25 + Math.sin(this.worldTime * 5) * 0.08;
      const vig = ctx.createRadialGradient(
        this.viewW / 2, this.viewH / 2, this.viewH * 0.28,
        this.viewW / 2, this.viewH / 2, this.viewW * 0.72
      );
      vig.addColorStop(0, 'rgba(220, 38, 38, 0)');
      vig.addColorStop(1, `rgba(220, 38, 38, ${pulse.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }

  private renderParallaxBackground(ctx: CanvasRenderingContext2D): void {
    const id = this.stage.config.id;

    if (id === 'overworld') {
      // Crisp sunlit square voxel sun
      ctx.fillStyle = 'rgba(255, 248, 196, 0.35)';
      ctx.fillRect(this.viewW * 0.74 - 16, this.viewH * 0.14 - 16, 108, 108);
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(this.viewW * 0.74, this.viewH * 0.14, 76, 76);

      // Drifting blocky clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      const cloudShift = (this.camX * 0.08 + this.worldTime * 10) % (this.viewW + 240);
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 290 - cloudShift) % (this.viewW + 240) + (this.viewW + 240)) % (this.viewW + 240) - 120;
        const cy = 60 + (i % 3) * 58;
        ctx.fillRect(cx, cy, 96, 22);
        ctx.fillRect(cx + 18, cy - 14, 52, 16);
      }

      // Stepped blocky mountain ridge far (visible above horizon across full viewport)
      const farShift = Math.round(this.camX * 0.14);
      ctx.fillStyle = '#7cb3d9';
      for (let x = -farShift % 200 - 200; x < this.viewW + 200; x += 200) {
        const h = this.viewH * 0.42 + Math.abs(Math.sin(x * 0.01)) * 75;
        ctx.fillRect(x, this.viewH - h, 202, h);
        ctx.fillRect(x + 34, this.viewH - h - 46, 124, 46);
      }

      // Stepped green hills mid
      const midShift = Math.round(this.camX * 0.28);
      ctx.fillStyle = '#5c9e6d';
      for (let x = -midShift % 180 - 180; x < this.viewW + 180; x += 180) {
        const h = this.viewH * 0.34 + Math.abs(Math.cos(x * 0.02)) * 48;
        ctx.fillRect(x, this.viewH - h, 182, h);
        ctx.fillStyle = '#72b881';
        ctx.fillRect(x, this.viewH - h, 182, 10);
        ctx.fillStyle = '#5c9e6d';
      }
    } else if (id === 'caverns') {
      // Distant cavern pillars & crystal glints
      const shift = Math.round(this.camX * 0.18);
      ctx.fillStyle = '#1f2634';
      for (let x = -shift % 220 - 220; x < this.viewW + 220; x += 220) {
        ctx.fillRect(x, 0, 48, this.viewH);
        ctx.fillRect(x + 90, 0, 28, this.viewH * 0.35);
      }
      ctx.fillStyle = 'rgba(56, 217, 245, 0.22)';
      for (let i = 0; i < 8; i++) {
        const sx = ((i * 210 - shift * 0.6) % this.viewW + this.viewW) % this.viewW;
        const sy = 140 + (i % 4) * 110;
        ctx.fillRect(sx, sy, 8, 16);
      }
    } else {
      // Nether fortress silhouettes & lava glow horizon
      const glow = ctx.createLinearGradient(0, this.viewH * 0.55, 0, this.viewH);
      glow.addColorStop(0, 'rgba(255, 98, 25, 0)');
      glow.addColorStop(1, 'rgba(255, 102, 24, 0.38)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      const shift = Math.round(this.camX * 0.16);
      ctx.fillStyle = '#3d1514';
      for (let x = -shift % 240 - 240; x < this.viewW + 240; x += 240) {
        ctx.fillRect(x, this.viewH * 0.42, 42, this.viewH);
        ctx.fillRect(x - 16, this.viewH * 0.42, 130, 24);
      }
    }
  }

  private renderDecorations(ctx: CanvasRenderingContext2D, minTx: number, maxTx: number): void {
    for (const d of this.stage.decorations) {
      if (d.x < minTx || d.x > maxTx) continue;
      const x = d.x * TILE_SIZE;
      const y = d.y * TILE_SIZE;
      if (d.kind === 'grass_tuft') {
        ctx.fillStyle = '#53a334';
        ctx.fillRect(x + 6, y + 22, 4, 10);
        ctx.fillRect(x + 14, y + 18, 4, 14);
        ctx.fillRect(x + 22, y + 24, 4, 8);
      } else if (d.kind === 'flower') {
        ctx.fillStyle = '#408c28';
        ctx.fillRect(x + 14, y + 20, 4, 12);
        ctx.fillStyle = '#f5d245';
        ctx.fillRect(x + 11, y + 14, 10, 8);
        ctx.fillStyle = '#fff5b8';
        ctx.fillRect(x + 14, y + 16, 4, 4);
      } else if (d.kind === 'crystal') {
        ctx.fillStyle = 'rgba(72, 229, 255, 0.72)';
        ctx.fillRect(x + 10, y, 6, 16);
        ctx.fillRect(x + 18, y, 4, 10);
      } else if (d.kind === 'mushroom') {
        ctx.fillStyle = '#d4c3b2';
        ctx.fillRect(x + 13, y + 22, 6, 10);
        ctx.fillStyle = '#b84239';
        ctx.fillRect(x + 8, y + 16, 16, 7);
      } else if (d.kind === 'ember_vent') {
        ctx.fillStyle = 'rgba(255, 130, 35, 0.35)';
        const bob = Math.sin(this.worldTime * 4 + d.x) * 4;
        ctx.fillRect(x + 12, y + 22 + bob, 4, 4);
      }
    }
  }

  private renderTiles(ctx: CanvasRenderingContext2D, minTx: number, maxTx: number, minTy: number, maxTy: number): void {
    const { width, height } = this.stage.config;
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const id = getTile(this.stage.tiles, width, height, tx, ty);
        if (id === TileId.AIR) continue;
        const x = tx * TILE_SIZE;
        const y = ty * TILE_SIZE;

        if (id === TileId.PORTAL) {
          const pulse = 0.72 + Math.sin(this.worldTime * 6 + tx + ty) * 0.22;
          ctx.fillStyle = `rgba(146, 58, 255, ${pulse})`;
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = 'rgba(90, 232, 255, 0.52)';
          const swirlY = ((this.worldTime * 28 + ty * 12) % TILE_SIZE);
          ctx.fillRect(x + 4, y + swirlY * 0.7, 10, 6);
          ctx.fillRect(x + 16, y + ((swirlY + 14) % 24), 10, 6);
          continue;
        }

        if (id === TileId.LAVA) {
          const wave = Math.sin(this.worldTime * 4 + tx * 0.8) * 2;
          const img = this.atlas.tiles.get(TileId.LAVA);
          if (img) ctx.drawImage(img, x, y + wave * 0.4, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = 'rgba(255, 224, 92, 0.65)';
          ctx.fillRect(x, y + wave * 0.4, TILE_SIZE, 3);
          continue;
        }

        if (id === TileId.TORCH) {
          const img = this.atlas.tiles.get(TileId.TORCH);
          if (img) ctx.drawImage(img, x, y, TILE_SIZE, TILE_SIZE);
          ctx.globalAlpha = 0.72 + Math.sin(this.worldTime * 14 + tx) * 0.18;
          ctx.drawImage(this.atlas.torchGlow, x - 40, y - 46);
          ctx.globalAlpha = 1;
          continue;
        }

        const sprite = this.atlas.tiles.get(id);
        if (sprite) {
          ctx.drawImage(sprite, x, y, TILE_SIZE, TILE_SIZE);
          // Subtle contour lighting on exposed air-facing top edges
          if (TILE_DEFS[id]?.solid && id !== TileId.GRASS && id !== TileId.BRIDGE_WOOD) {
            const above = getTile(this.stage.tiles, width, height, tx, ty - 1);
            if (above === TileId.AIR) {
              ctx.fillStyle = 'rgba(255,255,255,0.16)';
              ctx.fillRect(x, y, TILE_SIZE, 2);
            }
          }
        }

        // Draw crack overlay if actively being mined
        if (tx === this.mineTargetX && ty === this.mineTargetY && this.mineProgress > 0.05) {
          const idx = Math.min(3, Math.floor(this.mineProgress * 4));
          ctx.drawImage(this.atlas.cracks[idx], x, y, TILE_SIZE, TILE_SIZE);
        }
      }
    }
  }

  private renderTntFuses(ctx: CanvasRenderingContext2D): void {
    const tntImg = this.atlas.tiles.get(TileId.TNT);
    for (const f of this.tntFuses) {
      const x = f.tileX * TILE_SIZE;
      const y = f.tileY * TILE_SIZE;
      const flash = Math.floor(f.timer * 14) % 2 === 0;
      const swell = 1 + (1 - f.timer / f.maxTimer) * 0.18;
      ctx.save();
      ctx.translate(x + TILE_SIZE / 2, y + TILE_SIZE / 2);
      ctx.scale(swell, swell);
      if (flash) {
        ctx.fillStyle = '#fff5e6';
        ctx.fillRect(-TILE_SIZE / 2, -TILE_SIZE / 2, TILE_SIZE, TILE_SIZE);
      } else if (tntImg) {
        ctx.drawImage(tntImg, -TILE_SIZE / 2, -TILE_SIZE / 2, TILE_SIZE, TILE_SIZE);
      }
      ctx.restore();
    }
  }

  private renderCheckpoints(ctx: CanvasRenderingContext2D): void {
    for (const cp of this.stage.checkpoints) {
      const x = cp.tileX * TILE_SIZE + TILE_SIZE / 2;
      const y = (cp.tileY - 1) * TILE_SIZE;
      // Subtle vertical beacon beam once activated
      if (cp.activated) {
        ctx.fillStyle = 'rgba(72, 232, 138, 0.22)';
        ctx.fillRect(x - 6, y - 96, 12, 96);
        ctx.fillStyle = '#3ef08e';
        ctx.fillRect(x - 5, y - 10, 10, 10);
      } else {
        ctx.fillStyle = 'rgba(255, 212, 82, 0.55)';
        ctx.fillRect(x - 3, y - 8, 6, 6);
      }
    }
  }

  private renderMineHighlight(ctx: CanvasRenderingContext2D): void {
    if (this.mode !== GameMode.PLAYING) return;
    const candidate = this.getCurrentMineCandidate();
    if (!candidate) return;
    const x = candidate.tx * TILE_SIZE;
    const y = candidate.ty * TILE_SIZE;
    ctx.strokeStyle = this.mineProgress > 0.05 ? 'rgba(255, 230, 110, 0.92)' : 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
  }

  private renderGhostRunner(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number): void {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.translate(x + PLAYER_WIDTH / 2, y + PLAYER_HEIGHT);
    ctx.scale(facing, 1);
    ctx.fillStyle = '#4be8ff';
    ctx.fillRect(-7, -26, 14, 10); // head
    ctx.fillRect(-6, -16, 12, 10); // torso
    ctx.fillRect(-5, -6, 4, 6);
    ctx.fillRect(1, -6, 4, 6);
    ctx.restore();
    ctx.save();
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(75, 232, 255, 0.85)';
    ctx.fillText('PB', x + PLAYER_WIDTH / 2, y - 4);
    ctx.restore();
  }

  private renderEnemies(ctx: CanvasRenderingContext2D): void {
    for (const e of this.stage.enemies) {
      const cx = e.x + e.w / 2;
      const cy = e.y + e.h / 2;

      // Telegraph visuals before attack
      if (e.state === 'telegraph') {
        if (e.kind === 'bat') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 115, 115, 0.75)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + e.vx * 0.42, cy + e.vy * 0.42);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(cx, e.y + e.h);
      if (e.state === 'ko') {
        ctx.rotate((0.42 - e.koTimer) * 9);
        ctx.globalAlpha = Math.max(0, e.koTimer / 0.42);
      }

      const isFlashing = e.flashTimer > 0 || (e.state === 'telegraph' && Math.floor(this.worldTime * 18) % 2 === 0);

      if (e.kind === 'slime') {
        const sq = e.state === 'telegraph' ? 0.68 : 1 + Math.sin(e.animPhase) * 0.08;
        ctx.scale(1 / sq, sq);
        ctx.fillStyle = isFlashing ? '#ffffff' : '#4ec946';
        ctx.fillRect(-12, -22, 24, 22);
        ctx.fillStyle = isFlashing ? '#e8f5e9' : '#2e8f28';
        ctx.fillRect(-12, -6, 24, 6);
        ctx.fillStyle = '#141f14';
        ctx.fillRect(-7, -14, 4, 4);
        ctx.fillRect(3, -14, 4, 4);
      } else if (e.kind === 'bat') {
        const wing = Math.sin(e.animPhase * 2.5) * 6;
        ctx.fillStyle = isFlashing ? '#ffffff' : '#4b3b63';
        ctx.fillRect(-6, -16, 12, 10);
        // Wings
        ctx.fillRect(-16, -14 + wing, 10, 6);
        ctx.fillRect(6, -14 + wing, 10, 6);
        ctx.fillStyle = '#ff6b6b';
        ctx.fillRect(-4, -13, 2, 2);
        ctx.fillRect(2, -13, 2, 2);
      } else if (e.kind === 'creeper') {
        ctx.fillStyle = isFlashing ? '#ffffff' : '#43b83d';
        ctx.fillRect(-9, -28, 18, 28);
        ctx.fillStyle = isFlashing ? '#f4fff4' : '#2d7d28';
        ctx.fillRect(-9, -8, 18, 8);
        // Iconic blocky creeper face
        ctx.fillStyle = '#101410';
        ctx.fillRect(-6, -24, 4, 4);
        ctx.fillRect(2, -24, 4, 4);
        ctx.fillRect(-2, -20, 4, 6);
        ctx.fillRect(-5, -18, 3, 4);
        ctx.fillRect(2, -18, 3, 4);
      }

      ctx.restore();
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    // Blink subtly during invulnerability
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0 && this.flashTimer <= 0) {
      ctx.globalAlpha = 0.52;
    }

    // Haste scarf/cape trail
    ctx.save();
    const scarfColor = this.haste > 65 ? '#48e5ff' : this.haste > 30 ? '#2ee07d' : '#e04f4f';
    ctx.fillStyle = scarfColor;
    for (let i = 0; i < this.scarfPoints.length - 1; i++) {
      const p = this.scarfPoints[i];
      const size = Math.max(3, 7 - i);
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.restore();

    const cx = this.px + PLAYER_WIDTH / 2;
    const footY = this.py + PLAYER_HEIGHT;
    const swingBob = this.grounded && Math.abs(this.pvx) > 15 ? Math.sin(this.walkDist * 0.14) : 0;

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(this.facing * this.squashX, this.squashY);

    const flash = this.flashTimer > 0;

    // Legs (synced to distance traveled)
    ctx.fillStyle = flash ? '#ffffff' : '#31446e';
    ctx.fillRect(-6, -8 + swingBob * 2.5, 5, 8);
    ctx.fillRect(1, -8 - swingBob * 2.5, 5, 8);

    // Torso (emerald runner jacket)
    ctx.fillStyle = flash ? '#ffffff' : '#26a868';
    ctx.fillRect(-7, -18, 14, 11);
    ctx.fillStyle = flash ? '#ffffff' : '#186b42';
    ctx.fillRect(-7, -10, 14, 3);

    // Head (crisp voxel face)
    ctx.fillStyle = flash ? '#ffffff' : '#e8be96';
    ctx.fillRect(-7, -30, 14, 12);
    // Hair / headband
    ctx.fillStyle = flash ? '#ffffff' : '#3b2c20';
    ctx.fillRect(-7, -31, 14, 4);
    ctx.fillRect(-7, -28, 3, 5);
    ctx.fillStyle = scarfColor;
    ctx.fillRect(-7, -27, 14, 2);
    // Eyes
    ctx.fillStyle = '#12151a';
    ctx.fillRect(2, -24, 3, 3);

    // Articulated Pickaxe in hand
    const tier = PICKAXE_TIERS[this.pickaxeTier];
    const swingAngle = this.swingTimer > 0 ? Math.sin((1 - this.swingTimer / 0.2) * Math.PI) * 1.45 - 0.5 : -0.35 + swingBob * 0.12;
    ctx.save();
    ctx.translate(4, -14);
    ctx.rotate(swingAngle);
    // Handle
    ctx.fillStyle = '#8c6239';
    ctx.fillRect(0, -1, 13, 3);
    // Pickaxe head
    ctx.fillStyle = tier.color;
    ctx.fillRect(10, -7, 4, 14);
    ctx.fillStyle = tier.highlight;
    ctx.fillRect(11, -6, 2, 5);
    ctx.restore();

    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

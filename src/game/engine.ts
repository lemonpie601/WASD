import {
  DirKey,
  FloatingText,
  LaserObstacle,
  NetworkStateSnapshot,
  OrbitObstacle,
  Particle,
  PatrolObstacle,
  PlayPhase,
  StageDefinition,
  Vec2,
} from './types';

export const TILE_SIZE = 48;
export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 600;
export const PLAYER_VISUAL_RADIUS = 18;
export const PLAYER_HITBOX_RADIUS = 12;
const DIAGONAL_GRACE_SECONDS = 0.078;
const RESPAWN_DELAY_SECONDS = 0.78;
const PORTAL_COOLDOWN_SECONDS = 0.65;

export interface CoinItem {
  id: number;
  x: number;
  y: number;
  col: number;
  row: number;
  collected: boolean;
}

export interface PortalPair {
  a: Vec2;
  b: Vec2;
}

export interface EngineCallbacks {
  onCoin?: (x: number, y: number, collected: number, total: number) => void;
  onGoalUnlock?: (x: number, y: number) => void;
  onSwitch?: (which: 'A' | 'B', x: number, y: number) => void;
  onPortal?: (x: number, y: number) => void;
  onStartMove?: () => void;
  onTurn?: () => void;
  onDeath?: (x: number, y: number, reason: string, deaths: number) => void;
  onClear?: (stageTime: number, deaths: number) => void;
  onRespawn?: () => void;
}

export function evaluatePatrolPosition(obs: PatrolObstacle, simTime: number): Vec2 {
  const wps = obs.waypoints;
  if (wps.length === 0) return { x: 0, y: 0 };
  if (wps.length === 1) return { x: wps[0].x * TILE_SIZE, y: wps[0].y * TILE_SIZE };

  const path = obs.loop
    ? [...wps, wps[0]]
    : [...wps, ...wps.slice(1, -1).reverse(), wps[0]];

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const len = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].y - path[i].y);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 0.0001) {
    return { x: wps[0].x * TILE_SIZE, y: wps[0].y * TILE_SIZE };
  }

  const phaseOffset = (obs.phase ?? 0) * totalLen;
  let dist = (simTime * obs.speed + phaseOffset) % totalLen;
  if (dist < 0) dist += totalLen;

  for (let i = 0; i < segLengths.length; i++) {
    const seg = segLengths[i];
    if (dist <= seg || i === segLengths.length - 1) {
      const t = seg > 0 ? dist / seg : 0;
      const x = path[i].x + (path[i + 1].x - path[i].x) * t;
      const y = path[i].y + (path[i + 1].y - path[i].y) * t;
      return { x: x * TILE_SIZE, y: y * TILE_SIZE };
    }
    dist -= seg;
  }

  return { x: wps[0].x * TILE_SIZE, y: wps[0].y * TILE_SIZE };
}

export function evaluateOrbitOrbs(obs: OrbitObstacle, simTime: number): Vec2[] {
  const arms = obs.arms ?? 1;
  const baseAngle = simTime * obs.angularSpeed + (obs.phase ?? 0);
  const cx = obs.cx * TILE_SIZE;
  const cy = obs.cy * TILE_SIZE;
  const orbs: Vec2[] = [];

  for (let a = 0; a < arms; a++) {
    const angle = baseAngle + (a * Math.PI * 2) / arms;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const r of obs.radii) {
      orbs.push({
        x: cx + cos * r * TILE_SIZE,
        y: cy + sin * r * TILE_SIZE,
      });
    }
  }
  return orbs;
}

export function evaluateLaserState(
  obs: LaserObstacle,
  simTime: number
): { state: 'off' | 'warning' | 'on'; progress: number } {
  const period = Math.max(0.5, obs.period);
  const t = ((simTime + (obs.phase ?? 0)) % period + period) % period;
  const onDur = Math.min(obs.onDuration, period - 0.3);
  const warnDur = Math.min(0.55, (period - onDur) * 0.6);

  if (t < onDur) {
    return { state: 'on', progress: t / onDur };
  }
  if (t >= period - warnDur) {
    return { state: 'warning', progress: (t - (period - warnDur)) / warnDur };
  }
  return { state: 'off', progress: 0 };
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

export class GameEngine {
  stage: StageDefinition;
  stageIdx: number;
  phase: PlayPhase = 'ready';

  // Dynamic map dimensions
  cols = 42;
  rows = 26;
  worldWidth = 42 * TILE_SIZE;
  worldHeight = 26 * TILE_SIZE;

  // Smooth scrolling camera (top-left of viewport in world px)
  camX = 0;
  camY = 0;

  // Player kinematics
  x = 0;
  y = 0;
  startPos: Vec2 = { x: 0, y: 0 };
  goalPos: Vec2 = { x: 0, y: 0 };
  dirX = 1;
  dirY = 0;
  facingLeft = false;
  moving = false;
  speedMultiplier = 1.0;
  speedBoost = 1.0;

  // Timers & counters
  simTime = 0;
  stageTime = 0;
  deaths = 0;
  respawnTimer = 0;
  portalCooldown = 0;
  portalFlash = 0;
  shakeTime = 0;
  shakeMagnitude = 0;
  deathReason = '';

  // Input & 8-way diagonal grace
  heldKeys: Set<DirKey> = new Set();
  conflictAxis: 'none' | 'x' | 'y' | 'both' = 'none';
  private diagonalGraceTimer = 0;
  private wasHoldingTwoAxes = false;

  // Level state
  coins: CoinItem[] = [];
  switchA = false;
  switchB = false;
  switchAPos: Vec2[] = [];
  switchBPos: Vec2[] = [];
  portalP: PortalPair | null = null;
  portalQ: PortalPair | null = null;

  // Juice & visuals
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];
  trail: Array<{ x: number; y: number; alpha: number; color: string }> = [];
  private trailTimer = 0;
  wallDanger = 0;

  callbacks: EngineCallbacks;

  constructor(stage: StageDefinition, stageIdx: number, callbacks: EngineCallbacks = {}) {
    this.stage = stage;
    this.stageIdx = stageIdx;
    this.callbacks = callbacks;
    this.loadStage(stage, stageIdx, true);
  }

  loadStage(stage: StageDefinition, stageIdx: number, resetDeaths = true): void {
    this.stage = stage;
    this.stageIdx = stageIdx;
    this.rows = stage.grid.length;
    this.cols = stage.grid[0]?.length ?? 40;
    this.worldWidth = this.cols * TILE_SIZE;
    this.worldHeight = this.rows * TILE_SIZE;

    if (resetDeaths) {
      this.deaths = 0;
    }
    this.simTime = 0;
    this.parseGrid();
    this.resetAttempt();
  }

  private parseGrid(): void {
    this.coins = [];
    this.switchAPos = [];
    this.switchBPos = [];
    const pList: Vec2[] = [];
    const qList: Vec2[] = [];

    let coinId = 0;
    for (let r = 0; r < this.rows; r++) {
      const row = this.stage.grid[r];
      for (let c = 0; c < this.cols; c++) {
        const ch = row[c];
        const cx = (c + 0.5) * TILE_SIZE;
        const cy = (r + 0.5) * TILE_SIZE;
        if (ch === 'S') this.startPos = { x: cx, y: cy };
        else if (ch === 'G') this.goalPos = { x: cx, y: cy };
        else if (ch === 'C') {
          this.coins.push({ id: coinId++, x: cx, y: cy, col: c, row: r, collected: false });
        } else if (ch === '1') this.switchAPos.push({ x: cx, y: cy });
        else if (ch === '2') this.switchBPos.push({ x: cx, y: cy });
        else if (ch === 'P') pList.push({ x: cx, y: cy });
        else if (ch === 'Q') qList.push({ x: cx, y: cy });
      }
    }

    this.portalP = pList.length === 2 ? { a: pList[0], b: pList[1] } : null;
    this.portalQ = qList.length === 2 ? { a: qList[0], b: qList[1] } : null;
  }

  resetAttempt(): void {
    this.phase = 'ready';
    this.x = this.startPos.x;
    this.y = this.startPos.y;
    this.dirX = 1;
    this.dirY = 0;
    this.facingLeft = false;
    this.moving = false;
    this.stageTime = 0;
    this.respawnTimer = 0;
    this.portalCooldown = 0;
    this.portalFlash = 0;
    this.speedBoost = 1.0;
    this.switchA = false;
    this.switchB = false;
    this.deathReason = '';
    this.diagonalGraceTimer = 0;
    this.wasHoldingTwoAxes = false;
    this.wallDanger = 0;
    this.trail = [];
    for (const c of this.coins) c.collected = false;
    this.snapCameraToPlayer();
    this.callbacks.onRespawn?.();
  }

  snapCameraToPlayer(): void {
    const maxCamX = Math.max(0, this.worldWidth - CANVAS_WIDTH);
    const maxCamY = Math.max(0, this.worldHeight - CANVAS_HEIGHT);
    this.camX = Math.max(0, Math.min(maxCamX, this.x - CANVAS_WIDTH / 2));
    this.camY = Math.max(0, Math.min(maxCamY, this.y - CANVAS_HEIGHT / 2));
  }

  updateCamera(dt: number): void {
    const maxCamX = Math.max(0, this.worldWidth - CANVAS_WIDTH);
    const maxCamY = Math.max(0, this.worldHeight - CANVAS_HEIGHT);

    // Subtle look-ahead in movement direction so upcoming turns & orbs are clearly visible!
    const lookX = this.moving ? this.dirX * 64 : 0;
    const lookY = this.moving ? this.dirY * 42 : 0;

    const targetX = Math.max(0, Math.min(maxCamX, this.x + lookX - CANVAS_WIDTH / 2));
    const targetY = Math.max(0, Math.min(maxCamY, this.y + lookY - CANVAS_HEIGHT / 2));

    const smooth = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetX - this.camX) * smooth;
    this.camY += (targetY - this.camY) * smooth;
  }

  setHeldKeys(keys: Set<DirKey>): void {
    let newlyPressed = false;
    for (const k of keys) {
      if (!this.heldKeys.has(k)) {
        newlyPressed = true;
        break;
      }
    }
    const prevCount = this.heldKeys.size;
    this.heldKeys = new Set(keys);

    if (newlyPressed) {
      this.diagonalGraceTimer = 0;
    } else if (this.wasHoldingTwoAxes && keys.size === 1 && prevCount >= 2) {
      this.diagonalGraceTimer = DIAGONAL_GRACE_SECONDS;
    }

    if (this.phase === 'ready' && this.heldKeys.size > 0) {
      const { dx, dy } = this.computeDesiredAxes();
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        this.dirX = dx / len;
        this.dirY = dy / len;
        if (this.dirX < -0.1) this.facingLeft = true;
        else if (this.dirX > 0.1) this.facingLeft = false;
        this.moving = true;
        this.phase = 'playing';
        this.wasHoldingTwoAxes = dx !== 0 && dy !== 0;
        this.spawnBurst(this.x, this.y, '#FFFFFF', 10);
        this.callbacks.onStartMove?.();
      }
    }
  }

  private computeDesiredAxes(): { dx: number; dy: number } {
    const up = this.heldKeys.has('W');
    const down = this.heldKeys.has('S');
    const left = this.heldKeys.has('A');
    const right = this.heldKeys.has('D');

    const conflictX = left && right;
    const conflictY = up && down;
    if (conflictX && conflictY) this.conflictAxis = 'both';
    else if (conflictX) this.conflictAxis = 'x';
    else if (conflictY) this.conflictAxis = 'y';
    else this.conflictAxis = 'none';

    const dx = (right ? 1 : 0) - (left ? 1 : 0);
    const dy = (down ? 1 : 0) - (up ? 1 : 0);
    return { dx, dy };
  }

  getCollectedCount(): number {
    let n = 0;
    for (const c of this.coins) if (c.collected) n++;
    return n;
  }

  allCoinsCollected(): boolean {
    return this.coins.every((c) => c.collected);
  }

  update(dt: number, trailColor = '#FFCC33'): void {
    const clampedDt = Math.min(dt, 0.05);
    this.simTime += clampedDt;

    this.updateVisuals(clampedDt);
    this.updateCamera(clampedDt);

    if (this.phase === 'dead') {
      this.respawnTimer -= clampedDt;
      if (this.respawnTimer <= 0) {
        this.resetAttempt();
      }
      return;
    }

    if (this.phase === 'cleared') {
      return;
    }

    if (this.phase === 'ready') {
      if (this.heldKeys.size > 0) {
        const { dx, dy } = this.computeDesiredAxes();
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          this.dirX = dx / len;
          this.dirY = dy / len;
          if (this.dirX < -0.1) this.facingLeft = true;
          else if (this.dirX > 0.1) this.facingLeft = false;
          this.moving = true;
          this.phase = 'playing';
          this.wasHoldingTwoAxes = dx !== 0 && dy !== 0;
          this.spawnBurst(this.x, this.y, '#FFFFFF', 10);
          this.callbacks.onStartMove?.();
        }
      }
      return;
    }

    // PLAYING PHASE
    this.stageTime += clampedDt;
    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - clampedDt);

    const { dx, dy } = this.computeDesiredAxes();
    if (this.diagonalGraceTimer > 0) {
      this.diagonalGraceTimer -= clampedDt;
    }

    if (dx !== 0 || dy !== 0) {
      const bothAxes = dx !== 0 && dy !== 0;
      if (bothAxes || this.diagonalGraceTimer <= 0) {
        const len = Math.hypot(dx, dy);
        const ndx = dx / len;
        const ndy = dy / len;
        const dot = ndx * this.dirX + ndy * this.dirY;
        if (dot < 0.99) {
          this.dirX = ndx;
          this.dirY = ndy;
          if (ndx < -0.1) this.facingLeft = true;
          else if (ndx > 0.1) this.facingLeft = false;
          this.callbacks.onTurn?.();
        }
        this.wasHoldingTwoAxes = bothAxes;
      }
    } else {
      this.wasHoldingTwoAxes = false;
      this.diagonalGraceTimer = 0;
    }

    const col = Math.floor(this.x / TILE_SIZE);
    const row = Math.floor(this.y / TILE_SIZE);
    const onTurbo =
      row >= 0 &&
      row < this.rows &&
      col >= 0 &&
      col < this.cols &&
      this.stage.grid[row][col] === 'F';
    const targetBoost = onTurbo ? 1.32 : 1.0;
    this.speedBoost += (targetBoost - this.speedBoost) * Math.min(1, clampedDt * 10);

    const totalMove = this.stage.speed * this.speedMultiplier * this.speedBoost * clampedDt;
    const steps = Math.max(1, Math.ceil(totalMove / 3.5));
    const stepMove = totalMove / steps;

    for (let s = 0; s < steps; s++) {
      this.x += this.dirX * stepMove;
      this.y += this.dirY * stepMove;

      if (this.checkWallOrTileHazard()) return;
      this.checkPickupsAndInteractions();
      if (this.phase !== 'playing') return;
    }

    if (this.checkDynamicObstacles()) return;
    this.wallDanger = this.computeWallDanger();

    this.trailTimer += clampedDt;
    if (this.trailTimer >= 0.028) {
      this.trailTimer = 0;
      this.trail.push({ x: this.x, y: this.y + 8, alpha: 0.65, color: trailColor });
      if (this.trail.length > 16) this.trail.shift();
    }
  }

  private checkWallOrTileHazard(): boolean {
    const r = PLAYER_HITBOX_RADIUS;
    const minCol = Math.max(0, Math.floor((this.x - r - 2) / TILE_SIZE));
    const maxCol = Math.min(this.cols - 1, Math.floor((this.x + r + 2) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((this.y - r - 2) / TILE_SIZE));
    const maxRow = Math.min(this.rows - 1, Math.floor((this.y + r + 2) / TILE_SIZE));

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        const ch = this.stage.grid[row][col];
        const tx = col * TILE_SIZE;
        const ty = row * TILE_SIZE;

        if (ch === '#') {
          if (circleIntersectsRect(this.x, this.y, r, tx, ty, TILE_SIZE, TILE_SIZE)) {
            this.triggerDeath('길 밖으로 이탈!');
            return true;
          }
        } else if (ch === 'A' && !this.switchA) {
          if (circleIntersectsRect(this.x, this.y, r, tx, ty, TILE_SIZE, TILE_SIZE)) {
            this.triggerDeath('닫힌 문(A)에 충돌!');
            return true;
          }
        } else if (ch === 'B' && !this.switchB) {
          if (circleIntersectsRect(this.x, this.y, r, tx, ty, TILE_SIZE, TILE_SIZE)) {
            this.triggerDeath('닫힌 문(B)에 충돌!');
            return true;
          }
        } else if (ch === 'X') {
          const inset = 6;
          if (
            circleIntersectsRect(
              this.x,
              this.y,
              r,
              tx + inset,
              ty + inset,
              TILE_SIZE - inset * 2,
              TILE_SIZE - inset * 2
            )
          ) {
            this.triggerDeath('위험 구역 접촉!');
            return true;
          }
        }
      }
    }
    return false;
  }

  private checkDynamicObstacles(): boolean {
    const pr = PLAYER_HITBOX_RADIUS;
    for (const obs of this.stage.obstacles) {
      if (obs.type === 'patrol') {
        const pos = evaluatePatrolPosition(obs, this.simTime);
        const hitDist = pr + obs.radius * 0.85;
        if ((this.x - pos.x) ** 2 + (this.y - pos.y) ** 2 < hitDist * hitDist) {
          const label =
            obs.style === 'orb'
              ? '에너지 구체에 피격!'
              : obs.style === 'saw'
                ? '회전 톱날에 스침!'
                : obs.style === 'slime'
                  ? '슬라임과 충돌!'
                  : obs.style === 'scarab'
                    ? '수호 풍뎅이와 충돌!'
                    : obs.style === 'magma'
                      ? '마그마 구체에 피격!'
                      : '드론과 충돌!';
          this.triggerDeath(label);
          return true;
        }
      } else if (obs.type === 'orbit') {
        const orbs = evaluateOrbitOrbs(obs, this.simTime);
        const hitDist = pr + obs.orbRadius * 0.85;
        const hitDistSq = hitDist * hitDist;
        for (const orb of orbs) {
          if ((this.x - orb.x) ** 2 + (this.y - orb.y) ** 2 < hitDistSq) {
            const label =
              obs.style === 'fire'
                ? '회전 화염 바에 피격!'
                : obs.style === 'ice'
                  ? '수정 회전자에 충돌!'
                  : obs.style === 'plasma'
                    ? '플라즈마 궤도에 피격!'
                    : obs.style === 'orb'
                      ? '회전 에너지 구체에 피격!'
                      : '회전 가시에 충돌!';
            this.triggerDeath(label);
            return true;
          }
        }
      } else if (obs.type === 'laser') {
        const lState = evaluateLaserState(obs, this.simTime);
        if (lState.state === 'on') {
          const distSq = pointToSegmentDistSq(
            this.x,
            this.y,
            obs.x1 * TILE_SIZE,
            obs.y1 * TILE_SIZE,
            obs.x2 * TILE_SIZE,
            obs.y2 * TILE_SIZE
          );
          const hitDist = pr + 4.5;
          if (distSq < hitDist * hitDist) {
            this.triggerDeath('레이저에 피격!');
            return true;
          }
        }
      }
    }
    return false;
  }

  private checkPickupsAndInteractions(): void {
    const coinDistSq = 28 * 28;
    for (const coin of this.coins) {
      if (coin.collected) continue;
      if ((this.x - coin.x) ** 2 + (this.y - coin.y) ** 2 <= coinDistSq) {
        coin.collected = true;
        const collected = this.getCollectedCount();
        this.spawnBurst(coin.x, coin.y, '#FFD700', 14);
        this.addFloatingText(coin.x, coin.y - 12, `${collected}/${this.coins.length}`, '#FFE066');
        this.callbacks.onCoin?.(coin.x, coin.y, collected, this.coins.length);

        if (collected === this.coins.length) {
          this.spawnRing(this.goalPos.x, this.goalPos.y, '#4ADE80');
          this.addFloatingText(this.x, this.y - 30, '골인 개방!', '#86EFAC');
          this.callbacks.onGoalUnlock?.(this.goalPos.x, this.goalPos.y);
        }
      }
    }

    if (!this.switchA) {
      for (const sw of this.switchAPos) {
        if ((this.x - sw.x) ** 2 + (this.y - sw.y) ** 2 <= 25 * 25) {
          this.switchA = true;
          this.spawnBurst(sw.x, sw.y, '#4ADE80', 18);
          this.addFloatingText(sw.x, sw.y - 16, 'A 문 열림!', '#4ADE80');
          this.callbacks.onSwitch?.('A', sw.x, sw.y);
          break;
        }
      }
    }
    if (!this.switchB) {
      for (const sw of this.switchBPos) {
        if ((this.x - sw.x) ** 2 + (this.y - sw.y) ** 2 <= 25 * 25) {
          this.switchB = true;
          this.spawnBurst(sw.x, sw.y, '#38BDF8', 18);
          this.addFloatingText(sw.x, sw.y - 16, 'B 문 열림!', '#38BDF8');
          this.callbacks.onSwitch?.('B', sw.x, sw.y);
          break;
        }
      }
    }

    if (this.portalCooldown <= 0) {
      const checkPortal = (pair: PortalPair | null, color: string) => {
        if (!pair) return false;
        if ((this.x - pair.a.x) ** 2 + (this.y - pair.a.y) ** 2 <= 21 * 21) {
          this.x = pair.b.x;
          this.y = pair.b.y;
          this.portalCooldown = PORTAL_COOLDOWN_SECONDS;
          this.portalFlash = 1.0;
          this.trail = [];
          this.snapCameraToPlayer();
          this.spawnBurst(pair.a.x, pair.a.y, color, 14);
          this.spawnBurst(pair.b.x, pair.b.y, color, 18);
          this.callbacks.onPortal?.(pair.b.x, pair.b.y);
          return true;
        }
        if ((this.x - pair.b.x) ** 2 + (this.y - pair.b.y) ** 2 <= 21 * 21) {
          this.x = pair.a.x;
          this.y = pair.a.y;
          this.portalCooldown = PORTAL_COOLDOWN_SECONDS;
          this.portalFlash = 1.0;
          this.trail = [];
          this.snapCameraToPlayer();
          this.spawnBurst(pair.b.x, pair.b.y, color, 14);
          this.spawnBurst(pair.a.x, pair.a.y, color, 18);
          this.callbacks.onPortal?.(pair.a.x, pair.a.y);
          return true;
        }
        return false;
      };
      if (!checkPortal(this.portalP, '#C084FC')) {
        checkPortal(this.portalQ, '#F472B6');
      }
    }

    if (this.allCoinsCollected()) {
      if ((this.x - this.goalPos.x) ** 2 + (this.y - this.goalPos.y) ** 2 <= 26 * 26) {
        this.phase = 'cleared';
        this.moving = false;
        this.spawnConfetti(this.goalPos.x, this.goalPos.y);
        this.callbacks.onClear?.(this.stageTime, this.deaths);
      }
    }
  }

  private computeWallDanger(): number {
    const col = Math.floor(this.x / TILE_SIZE);
    const row = Math.floor(this.y / TILE_SIZE);
    let minGap = 999;
    for (let r = Math.max(0, row - 1); r <= Math.min(this.rows - 1, row + 1); r++) {
      for (let c = Math.max(0, col - 1); c <= Math.min(this.cols - 1, col + 1); c++) {
        const ch = this.stage.grid[r][c];
        const deadly =
          ch === '#' ||
          ch === 'X' ||
          (ch === 'A' && !this.switchA) ||
          (ch === 'B' && !this.switchB);
        if (!deadly) continue;
        const rx = c * TILE_SIZE;
        const ry = r * TILE_SIZE;
        const closestX = Math.max(rx, Math.min(this.x, rx + TILE_SIZE));
        const closestY = Math.max(ry, Math.min(this.y, ry + TILE_SIZE));
        const d = Math.hypot(this.x - closestX, this.y - closestY) - PLAYER_HITBOX_RADIUS;
        if (d < minGap) minGap = d;
      }
    }
    if (minGap > 20) return 0;
    return Math.max(0, Math.min(1, 1 - minGap / 20));
  }

  triggerDeath(reason: string): void {
    if (this.phase === 'dead' || this.phase === 'cleared') return;
    this.phase = 'dead';
    this.moving = false;
    this.deaths += 1;
    this.deathReason = reason;
    this.respawnTimer = RESPAWN_DELAY_SECONDS;
    this.shakeTime = 0.14;
    this.shakeMagnitude = 3.2;
    this.spawnBurst(this.x, this.y, '#FF5E6C', 24);
    this.spawnBurst(this.x, this.y, '#FFE066', 12);
    this.addFloatingText(this.x, this.y - 18, reason, '#FF8A94');
    this.callbacks.onDeath?.(this.x, this.y, reason, this.deaths);
  }

  spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 70 + Math.random() * 170;
      const maxLife = 0.28 + Math.random() * 0.34;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        size: 3.5 + Math.random() * 4.5,
        color,
        shape: i % 3 === 0 ? 'star' : 'circle',
      });
    }
  }

  spawnRing(x: number, y: number, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.55,
      maxLife: 0.55,
      size: 16,
      color,
      shape: 'ring',
    });
  }

  spawnConfetti(x: number, y: number): void {
    const colors = ['#FF5E6C', '#FFD700', '#4ADE80', '#38BDF8', '#C084FC', '#FFFFFF'];
    for (let i = 0; i < 42; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 240;
      const maxLife = 0.65 + Math.random() * 0.6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: maxLife,
        maxLife,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        shape: i % 2 === 0 ? 'square' : 'star',
      });
    }
  }

  addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  updateVisuals(dt: number): void {
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.portalFlash > 0) this.portalFlash = Math.max(0, this.portalFlash - dt * 2.8);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.shape === 'ring') {
        p.size += dt * 120;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y -= dt * 36;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].alpha -= dt * 2.4;
      if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
    }
  }

  toSnapshot(): NetworkStateSnapshot {
    return {
      stageIdx: this.stageIdx,
      phase: this.phase,
      x: Math.round(this.x * 10) / 10,
      y: Math.round(this.y * 10) / 10,
      dirX: Math.round(this.dirX * 1000) / 1000,
      dirY: Math.round(this.dirY * 1000) / 1000,
      moving: this.moving,
      simTime: this.simTime,
      stageTime: this.stageTime,
      deaths: this.deaths,
      collectedCoins: this.coins.filter((c) => c.collected).map((c) => c.id),
      switchA: this.switchA,
      switchB: this.switchB,
      activeKeys: Array.from(this.heldKeys),
      conflictAxis: this.conflictAxis,
      speedBoost: this.speedBoost,
      deathReason: this.deathReason,
      portalFlash: this.portalFlash,
    };
  }

  applySnapshot(snap: NetworkStateSnapshot, trailColor = '#FFCC33'): void {
    const dist = Math.hypot(snap.x - this.x, snap.y - this.y);
    if (dist > 100 || snap.phase === 'ready') {
      this.x = snap.x;
      this.y = snap.y;
      this.snapCameraToPlayer();
    } else {
      this.x += (snap.x - this.x) * 0.55;
      this.y += (snap.y - this.y) * 0.55;
    }
    this.dirX = snap.dirX;
    this.dirY = snap.dirY;
    if (snap.dirX < -0.1) this.facingLeft = true;
    else if (snap.dirX > 0.1) this.facingLeft = false;
    this.moving = snap.moving;
    this.phase = snap.phase;
    this.simTime = snap.simTime;
    this.stageTime = snap.stageTime;
    this.deaths = snap.deaths;
    this.switchA = snap.switchA;
    this.switchB = snap.switchB;
    this.heldKeys = new Set(snap.activeKeys);
    this.conflictAxis = snap.conflictAxis;
    this.speedBoost = snap.speedBoost;
    this.deathReason = snap.deathReason ?? '';
    if (snap.portalFlash !== undefined && snap.portalFlash > this.portalFlash) {
      this.portalFlash = snap.portalFlash;
    }

    const collectedSet = new Set(snap.collectedCoins);
    for (const c of this.coins) {
      c.collected = collectedSet.has(c.id);
    }

    if (this.phase === 'playing' && dist > 1) {
      this.trail.push({ x: this.x, y: this.y + 8, alpha: 0.65, color: trailColor });
      if (this.trail.length > 16) this.trail.shift();
    }
    this.wallDanger = this.phase === 'playing' ? this.computeWallDanger() : 0;
  }
}

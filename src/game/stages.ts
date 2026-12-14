import type { DynamicObstacle, PatrolObstacle, StageDefinition, WorldId } from './types';

// TWISTED CO-OP LABYRINTH BUILDER (80x48 up to 110x64 tiles, 30 remade stages!)
// Designed so ALL 4 players (W, A, S, D) must constantly hand off turns, synchronize diagonals,
// circle holding donuts together, hook into U-turn coin pockets, and survive rhythm traps!
// '#' = Deadly terrain | '.' = Carved path | 'S' = Start | 'G' = Goal | 'C' = Coin
// 'X' = Spike hazard | '1'/'A' & '2'/'B' = Switches/Gates | 'P'/'Q' = Portals
// 'F' = Turbo (+38% speed) | 'M' = Sticky Mud (-38% speed)

class TwistedMapBuilder {
  readonly cols: number;
  readonly rows: number;
  private cells: string[][];

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.cells = Array.from({ length: rows }, () => Array(cols).fill('#'));
  }

  private writeSafe(c: number, r: number, ch: string) {
    const ci = Math.round(c);
    const ri = Math.round(r);
    if (ci <= 1 || ci >= this.cols - 2 || ri <= 1 || ri >= this.rows - 2) return;
    this.cells[ri][ci] = ch;
  }

  rect(c1: number, r1: number, c2: number, r2: number, ch = '.'): this {
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        this.writeSafe(c, r, ch);
      }
    }
    return this;
  }

  circle(cx: number, cy: number, radius: number, ch = '.'): this {
    const rCeil = Math.ceil(radius);
    for (let r = cy - rCeil; r <= cy + rCeil; r++) {
      for (let c = cx - rCeil; c <= cx + rCeil; c++) {
        if (Math.hypot(c - cx, r - cy) <= radius + 0.15) {
          this.writeSafe(c, r, ch);
        }
      }
    }
    return this;
  }

  /** Hollow 4-player co-op holding donut! Deadly island in center forces W->D->S->A circling! */
  donut(cx: number, cy: number, outerR = 4.6, innerR = 1.7): this {
    this.circle(cx, cy, outerR, '.');
    this.circle(cx, cy, innerR, '#');
    return this;
  }

  /** Intertwining Figure-8 knot (two hollow donuts seamlessly bridged through center) */
  knot8(cx: number, cy: number, offset = 5, outerR = 4.4, innerR = 1.6): this {
    this.circle(cx - offset, cy, outerR, '.');
    this.circle(cx + offset, cy, outerR, '.');
    this.road([[cx - offset, cy], [cx + offset, cy]], 3, '.');
    this.circle(cx - offset, cy, innerR, '#');
    this.circle(cx + offset, cy, innerR, '#');
    this.rect(cx - 1, cy - 1, cx + 1, cy + 1, '.');
    return this;
  }

  road(points: Array<[number, number]>, width = 2, ch = '.'): this {
    const halfLow = Math.floor((width - 1) / 2);
    const halfHigh = Math.ceil((width - 1) / 2);

    const stamp = (cx: number, cy: number) => {
      for (let dr = -halfLow; dr <= halfHigh; dr++) {
        for (let dc = -halfLow; dc <= halfHigh; dc++) {
          this.writeSafe(cx + dc, cy + dr, ch);
        }
      }
    };

    for (let i = 0; i < points.length - 1; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1) * 2;
      let prevX = Math.round(x1);
      let prevY = Math.round(y1);
      stamp(prevX, prevY);
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const cx = Math.round(x1 + (x2 - x1) * t);
        const cy = Math.round(y1 + (y2 - y1) * t);
        if (width === 1 && cx !== prevX && cy !== prevY) {
          // Prevent diagonal 0px corner pinch on 1-tile roads
          stamp(cx, prevY);
        }
        stamp(cx, cy);
        prevX = cx;
        prevY = cy;
      }
    }
    return this;
  }

  /** Rapid alternating staircase forcing relentless 2-player rhythm handoffs (e.g. D->S->D->S) */
  staircase(
    startX: number,
    startY: number,
    steps: number,
    dx: number,
    dy: number,
    width = 2,
    pivotPads = false
  ): this {
    const pts: Array<[number, number]> = [[startX, startY]];
    let cx = startX;
    let cy = startY;
    for (let i = 0; i < steps; i++) {
      cx += dx;
      pts.push([cx, cy]);
      if (pivotPads) this.safePad(cx, cy);
      cy += dy;
      pts.push([cx, cy]);
      if (pivotPads) this.safePad(cx, cy);
    }
    return this.road(pts, width);
  }

  /** Twisted accordion comb (D -> down -> D -> up -> D -> down) forcing ALL 4 keys rapidly */
  accordion(
    startX: number,
    startY: number,
    teeth: number,
    toothW: number,
    toothH: number,
    width = 2,
    pivotPads = false
  ): this {
    const pts: Array<[number, number]> = [[startX, startY]];
    let cx = startX;
    let cy = startY;
    for (let i = 0; i < teeth; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      cy += dir * toothH;
      pts.push([cx, cy]);
      if (pivotPads) this.safePad(cx, cy);
      cx += toothW;
      pts.push([cx, cy]);
      if (pivotPads) this.safePad(cx, cy);
    }
    return this.road(pts, width);
  }

  /** Continuous 45-degree diagonal wave (W+D <-> S+D) forcing synchronized 2-key combos! */
  diamondWave(
    startX: number,
    startY: number,
    peaks: number,
    stepX: number,
    ampY: number,
    width = 2
  ): this {
    const pts: Array<[number, number]> = [[startX, startY]];
    let cx = startX;
    for (let i = 0; i < peaks; i++) {
      cx += stepX;
      pts.push([cx, startY + (i % 2 === 0 ? ampY : -ampY)]);
    }
    cx += stepX;
    pts.push([cx, startY]);
    return this.road(pts, width);
  }

  /** Tight U-turn coin hook branching off a corridor (forces rapid 4-key U-turn!) */
  uHook(
    entryX: number,
    entryY: number,
    dirX: number,
    dirY: number,
    depth: number,
    span: number,
    width = 2,
    coinInside = true
  ): this {
    const ux = Math.sign(dirX);
    const uy = Math.sign(dirY);
    const perpX = uy !== 0 ? 1 : 0;
    const perpY = ux !== 0 ? 1 : 0;
    const x1 = entryX + ux * depth;
    const y1 = entryY + uy * depth;
    const x2 = x1 + perpX * span;
    const y2 = y1 + perpY * span;
    const x3 = entryX + perpX * span;
    const y3 = entryY + perpY * span;
    this.road(
      [
        [entryX, entryY],
        [x1, y1],
        [x2, y2],
        [x3, y3],
        [entryX, entryY],
      ],
      width
    );
    if (coinInside) {
      this.set(Math.round((x1 + x2) / 2), Math.round((y1 + y2) / 2), 'C');
    }
    return this;
  }

  /** 3-wide slalom corridor with alternating X spike teeth forcing diagonal weaving! */
  chicaneH(x1: number, x2: number, y: number, spacing = 5): this {
    this.road([[x1, y], [x2, y]], 3);
    const minX = Math.min(x1, x2) + 3;
    const maxX = Math.max(x1, x2) - 3;
    let toggle = 0;
    for (let x = minX; x <= maxX; x += spacing) {
      this.set(x, toggle % 2 === 0 ? y - 1 : y + 1, 'X');
      toggle++;
    }
    return this;
  }

  chicaneV(x: number, y1: number, y2: number, spacing = 5): this {
    this.road([[x, y1], [x, y2]], 3);
    const minY = Math.min(y1, y2) + 3;
    const maxY = Math.max(y1, y2) - 3;
    let toggle = 0;
    for (let y = minY; y <= maxY; y += spacing) {
      this.set(toggle % 2 === 0 ? x - 1 : x + 1, y, 'X');
      toggle++;
    }
    return this;
  }

  /** Rectangular inward spiral with west-side entry ramp */
  spiral(cx: number, cy: number, rings: number, gap = 4, width = 2): this {
    const pts: Array<[number, number]> = [];
    let r = rings * gap;
    // Start at west midline and climb to top-left outer corner so connecting from the west always works
    pts.push([cx - r, cy]);
    let x = cx - r;
    let y = cy - r;
    pts.push([x, y]);
    while (r >= gap) {
      x = cx + r;
      pts.push([x, y]);
      y = cy + r;
      pts.push([x, y]);
      r -= gap;
      if (r < 2) break;
      x = cx - r;
      pts.push([x, y]);
      y = cy - r;
      pts.push([x, y]);
      r -= gap;
    }
    pts.push([cx, cy]);
    return this.road(pts, width);
  }

  set(c: number, r: number, ch: string): this {
    this.writeSafe(c, r, ch);
    return this;
  }

  safePad(c: number, r: number): this {
    return this.rect(c - 1, r - 1, c + 1, r + 1, '.');
  }

  coins(coords: Array<[number, number]>): this {
    for (const [c, r] of coords) this.set(c, r, 'C');
    return this;
  }

  hazards(coords: Array<[number, number]>): this {
    for (const [c, r] of coords) this.set(c, r, 'X');
    return this;
  }

  gateV(col: number, r1: number, r2: number, gateChar: 'A' | 'B'): this {
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      if (this.cells[r]?.[col] && this.cells[r][col] !== '#') {
        this.cells[r][col] = gateChar;
      }
    }
    return this;
  }

  gateH(row: number, c1: number, c2: number, gateChar: 'A' | 'B'): this {
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
      if (this.cells[row]?.[c] && this.cells[row][c] !== '#') {
        this.cells[row][c] = gateChar;
      }
    }
    return this;
  }

  build(): string[] {
    return this.cells.map((row) => row.join(''));
  }
}

function waveV(
  xs: number[],
  yTop: number,
  yBot: number,
  speed: number,
  style: PatrolObstacle['style'],
  radius = 15
): DynamicObstacle[] {
  return xs.map((x, idx) => ({
    type: 'patrol',
    waypoints:
      idx % 2 === 0
        ? [{ x: x + 0.5, y: yTop + 0.5 }, { x: x + 0.5, y: yBot + 0.5 }]
        : [{ x: x + 0.5, y: yBot + 0.5 }, { x: x + 0.5, y: yTop + 0.5 }],
    speed: speed + (idx % 3) * 0.28,
    radius,
    style,
    phase: (idx / Math.max(1, xs.length)) % 1,
  }));
}

function waveH(
  ys: number[],
  xLeft: number,
  xRight: number,
  speed: number,
  style: PatrolObstacle['style'],
  radius = 15
): DynamicObstacle[] {
  return ys.map((y, idx) => ({
    type: 'patrol',
    waypoints:
      idx % 2 === 0
        ? [{ x: xLeft + 0.5, y: y + 0.5 }, { x: xRight + 0.5, y: y + 0.5 }]
        : [{ x: xRight + 0.5, y: y + 0.5 }, { x: xLeft + 0.5, y: y + 0.5 }],
    speed: speed + (idx % 3) * 0.28,
    radius,
    style,
    phase: (idx / Math.max(1, ys.length)) % 1,
  }));
}

function makeStage(
  id: string,
  world: WorldId,
  worldIndex: number,
  stageIndex: number,
  name: string,
  subtitle: string,
  speed: number,
  parTime: number,
  grid: string[],
  obstacles: DynamicObstacle[],
  tip?: string
): StageDefinition {
  return {
    id,
    world,
    worldIndex,
    stageIndex,
    name,
    subtitle,
    speed,
    parTime,
    grid,
    obstacles,
    tip,
  };
}

export const STAGES: StageDefinition[] = [
  // =========================================================================
  // WORLD 1: EMERALD FOREST (에메랄드 숲) — 80x48 ~ 88x52
  // =========================================================================
  makeStage(
    '1-1',
    'forest',
    1,
    1,
    '지그재그 숲계단',
    '직선은 없다! 계단 꺾기 + 4인 대기 도넛 + 코인 유턴 갈고리!',
    218,
    46,
    new TwistedMapBuilder(80, 48)
      .road([[5, 8], [13, 8]], 2)
      .staircase(13, 8, 5, 7, 5, 2) // -> (48, 33)
      .donut(54, 33, 4.6, 1.7)
      .road([[48, 33], [58, 33]], 2)
      .staircase(58, 33, 3, 5, -7, 2) // -> (73, 12)
      .uHook(27, 18, 0, -7, 6, 6, 2, true)
      .uHook(34, 23, 0, 7, 6, 6, 2, true)
      .uHook(63, 26, 7, 0, 6, 6, 2, true)
      .safePad(5, 8)
      .safePad(73, 12)
      .set(5, 8, 'S')
      .coins([[20, 13], [41, 28], [54, 29], [54, 37], [68, 19]])
      .set(73, 12, 'G')
      .build(),
    [
      ...waveV([18, 28, 38, 46, 63, 70], 3, 44, 5.2, 'orb', 15),
      { type: 'orbit', cx: 54.5, cy: 33.5, radii: [3.2], angularSpeed: 2.1, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'patrol', waypoints: [{ x: 10.5, y: 18.5 }, { x: 46.5, y: 18.5 }], speed: 5.0, radius: 14, style: 'slime' },
    ],
    '계단식 꺾기와 도넛 회전! W·A·S·D 담당자끼리 박자를 맞춰 소리지르며 꺾어보세요!'
  ),

  makeStage(
    '1-2',
    'forest',
    1,
    2,
    '45도 대각선 웨이브',
    '쉴 틈 없는 45도 대각선 파도타기! 두 키 동시 입력 팀워크가 핵심!',
    224,
    46,
    new TwistedMapBuilder(82, 48)
      .road([[5, 24], [11, 24]], 2)
      .diamondWave(11, 24, 6, 10, 13, 2) // -> (81? clamp: 11+7*10=81 -> use stepX=9: 11+63=74)
      .road([[71, 24], [76, 24]], 2)
      // Return lower diamond detour loop
      .diamondWave(14, 24, 4, 12, -16, 2)
      .safePad(5, 24)
      .safePad(76, 24)
      .set(5, 24, 'S')
      .coins([
        [21, 37], [31, 11], [41, 37], [51, 11],
        [61, 37], [26, 8], [38, 40], [50, 8], [62, 40],
      ])
      .set(76, 24, 'G')
      .build(),
    [
      ...waveV([18, 27, 36, 45, 54, 63, 70], 3, 45, 5.5, 'orb', 15),
      ...waveH([15, 24, 33], 10, 74, 6.0, 'slime', 14),
    ],
    '대각선 정점에서 바로 다음 대각선(W+D → S+D)으로 빠르게 손발을 맞추세요!'
  ),

  makeStage(
    '1-3',
    'forest',
    1,
    3,
    '삼중 8자 매듭 숲',
    '꼬이고 꼬인 8자 매듭 3개와 가시 치케인! 방향 감각을 잃지 마세요!',
    230,
    50,
    new TwistedMapBuilder(84, 50)
      .road([[5, 25], [14, 25]], 2)
      .knot8(22, 25, 6, 5.0, 1.8)
      .chicaneH(32, 44, 25, 4)
      .knot8(52, 16, 6, 5.0, 1.8)
      .road([[44, 25], [44, 16], [46, 16]], 2)
      .road([[62, 16], [62, 34]], 2)
      .knot8(54, 34, 6, 5.0, 1.8)
      .road([[64, 34], [78, 34]], 2)
      .uHook(22, 20, 0, -9, 7, 7, 2, true)
      .uHook(22, 30, 0, 9, 7, 7, 2, true)
      .safePad(5, 25)
      .safePad(78, 34)
      .set(5, 25, 'S')
      .coins([
        [16, 21], [28, 29], [46, 12], [58, 20],
        [48, 30], [60, 38], [38, 25], [70, 34],
      ])
      .set(78, 34, 'G')
      .build(),
    [
      { type: 'orbit', cx: 16.5, cy: 25.5, radii: [3.2], angularSpeed: 2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 28.5, cy: 25.5, radii: [3.2], angularSpeed: -2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 46.5, cy: 16.5, radii: [3.2], angularSpeed: 2.4, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 58.5, cy: 16.5, radii: [3.2], angularSpeed: -2.4, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 48.5, cy: 34.5, radii: [3.2], angularSpeed: 2.4, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 60.5, cy: 34.5, radii: [3.2], angularSpeed: -2.4, orbRadius: 12, style: 'spike', arms: 2 },
      ...waveV([36, 41, 68, 74], 4, 46, 5.6, 'orb', 15),
    ]
  ),

  makeStage(
    '1-4',
    'forest',
    1,
    4,
    '진흙과 가속의 지네길',
    '아코디언처럼 접힌 지네 도로! 끈적한 진흙(M)과 가속(F)이 타이밍을 흔듭니다!',
    236,
    54,
    new TwistedMapBuilder(86, 50)
      .road([[5, 10], [11, 10]], 2)
      .accordion(11, 10, 9, 7, 28, 2) // winds up & down 9 times across x=11..74!
      .road([[74, 38], [80, 38]], 2)
      // Cross-shortcut bridge locked by A & B
      .road([[11, 24], [74, 24]], 2)
      // Sticky Mud & Turbo rhythm traps right along the comb!
      .road([[11, 18], [11, 28]], 2, 'M')
      .road([[25, 16], [25, 28]], 2, 'F')
      .road([[39, 18], [39, 30]], 2, 'M')
      .road([[53, 16], [53, 28]], 2, 'F')
      .road([[67, 18], [67, 30]], 2, 'M')
      .safePad(5, 10)
      .safePad(80, 38)
      .gateV(76, 36, 40, 'A')
      .gateH(24, 34, 44, 'B')
      .set(5, 10, 'S')
      .set(18, 38, '1')
      .set(60, 10, '2')
      .coins([
        [11, 36], [25, 10], [32, 38], [39, 10],
        [46, 38], [53, 10], [67, 10], [67, 38], [46, 24],
      ])
      .set(80, 38, 'G')
      .build(),
    [
      ...waveH([14, 20, 29, 35], 9, 76, 6.2, 'orb', 15),
      ...waveV([18, 32, 46, 60, 71], 5, 44, 5.4, 'slime', 14),
    ],
    '갈색 진흙(M)은 느려지고 황금 발판(F)은 빨라집니다! 속도 변화에 맞춰 코너를 꺾으세요!'
  ),

  makeStage(
    '1-5',
    'forest',
    1,
    5,
    '에메랄드 쌍둥이 소용돌이',
    '88x52 두 개의 거대 소용돌이 미로와 대각선 치케인 다리!',
    242,
    58,
    new TwistedMapBuilder(88, 52)
      .spiral(24, 26, 3, 5, 2)
      .spiral(64, 26, 3, 5, 2)
      .chicaneH(39, 49, 26, 4)
      .road([[24, 26], [39, 26]], 2)
      .road([[49, 26], [64, 26]], 2)
      .uHook(24, 11, 0, -6, 5, 8, 2, true)
      .uHook(64, 41, 0, 6, 5, 8, 2, true)
      .safePad(9, 11)
      .safePad(64, 26)
      .set(9, 11, 'S')
      .coins([
        [39, 11], [39, 41], [14, 36], [29, 26],
        [44, 26], [49, 11], [79, 11], [79, 41], [54, 36], [69, 26],
      ])
      .set(64, 26, 'G')
      .build(),
    [
      { type: 'orbit', cx: 24.5, cy: 26.5, radii: [2.2, 5.2, 8.2, 11.2], angularSpeed: 1.55, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 64.5, cy: 26.5, radii: [2.2, 5.2, 8.2, 11.2], angularSpeed: -1.6, orbRadius: 12, style: 'spike', arms: 2 },
      ...waveV([42, 46], 4, 48, 5.8, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 2: GOLDEN DESERT RUINS (황금 사막 유적) — 84x50 ~ 94x54
  // =========================================================================
  makeStage(
    '2-1',
    'desert',
    2,
    1,
    '사막 아코디언 지옥',
    '86x50 끝없이 접히는 모래 지네 길과 4중 치케인 슬라럼!',
    246,
    54,
    new TwistedMapBuilder(86, 50)
      .road([[5, 40], [11, 40]], 2)
      .accordion(11, 40, 10, 6, -30, 2)
      .chicaneH(11, 71, 25, 5)
      .uHook(23, 10, 0, -5, 4, 6, 2, true)
      .uHook(47, 10, 0, -5, 4, 6, 2, true)
      .uHook(35, 40, 0, 5, 4, 6, 2, true)
      .uHook(59, 40, 0, 5, 4, 6, 2, true)
      .safePad(5, 40)
      .safePad(71, 40)
      .road([[71, 40], [80, 40]], 2)
      .safePad(80, 40)
      .set(5, 40, 'S')
      .coins([[17, 10], [29, 40], [41, 10], [53, 40], [65, 10], [41, 25]])
      .set(80, 40, 'G')
      .build(),
    [
      ...waveH([14, 21, 29, 36], 8, 76, 6.4, 'orb', 15),
      ...waveV([17, 29, 41, 53, 65, 75], 4, 46, 5.7, 'scarab', 14),
    ]
  ),

  makeStage(
    '2-2',
    'desert',
    2,
    2,
    '톱날 대각선 계단 협곡',
    '88x50 올라갔다 내려가는 2단 대각선 계단과 12연속 고속 톱날!',
    252,
    54,
    new TwistedMapBuilder(88, 50)
      .road([[5, 42], [10, 42]], 2)
      .staircase(10, 42, 6, 6, -6, 2) // -> (46, 6)
      .staircase(46, 6, 6, 6, 6, 2) // -> (82, 42)
      // Twisted diagonal lower return loop
      .diamondWave(14, 38, 6, 10, -10, 2)
      .road([[10, 42], [14, 38]], 2)
      .road([[74, 38], [82, 42]], 2)
      .safePad(5, 42)
      .safePad(82, 42)
      .set(5, 42, 'S')
      .coins([
        [22, 30], [34, 18], [46, 6], [58, 18], [70, 30],
        [24, 28], [44, 28], [64, 28], [34, 46], [54, 46],
      ])
      .set(82, 42, 'G')
      .build(),
    [
      ...waveV([15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75], 3, 47, 6.1, 'saw', 15),
      ...waveH([16, 32], 8, 84, 6.4, 'orb', 15),
    ]
  ),

  makeStage(
    '2-3',
    'desert',
    2,
    3,
    '쌍둥이 8자 유적 봉인',
    '88x52 두 개의 꼬인 8자 피라미드 + 갈고리 끝의 A·B 스위치!',
    256,
    58,
    new TwistedMapBuilder(88, 52)
      .road([[44, 46], [44, 36]], 2)
      .donut(44, 32, 4.4, 1.6)
      .road([[44, 28], [44, 6]], 2)
      // West twisted Figure-8 wing
      .road([[40, 32], [28, 32]], 2)
      .knot8(20, 22, 6, 4.8, 1.7)
      .road([[26, 27], [26, 32]], 2)
      .uHook(14, 17, 0, -8, 7, 7, 2, false)
      // East twisted Figure-8 wing
      .road([[48, 32], [60, 32]], 2)
      .knot8(68, 22, 6, 4.8, 1.7)
      .road([[62, 27], [62, 32]], 2)
      .uHook(74, 17, 0, -8, 7, 7, 2, false)
      // Upper diagonal cross-bridge
      .chicaneH(26, 62, 18, 5)
      .safePad(44, 46)
      .safePad(44, 6)
      .gateH(14, 42, 46, 'A')
      .gateH(10, 42, 46, 'B')
      .set(44, 46, 'S')
      .set(17, 9, '1')
      .set(77, 9, '2')
      .coins([
        [14, 18], [26, 26], [20, 22], [62, 18], [74, 26],
        [68, 22], [34, 18], [54, 18], [44, 28], [44, 36],
      ])
      .set(44, 6, 'G')
      .build(),
    [
      { type: 'orbit', cx: 14.5, cy: 22.5, radii: [3.2], angularSpeed: 2.3, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 26.5, cy: 22.5, radii: [3.2], angularSpeed: -2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 62.5, cy: 22.5, radii: [3.2], angularSpeed: 2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 74.5, cy: 22.5, radii: [3.2], angularSpeed: -2.3, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 44.5, cy: 32.5, radii: [3.0], angularSpeed: 2.4, orbRadius: 12, style: 'spike', arms: 2 },
      ...waveV([32, 38, 50, 56], 5, 44, 5.8, 'scarab', 14),
    ]
  ),

  makeStage(
    '2-4',
    'desert',
    2,
    4,
    '유사(流沙)와 모래폭풍 파도',
    '90x52 늪(M)과 폭풍 가속(F)이 뒤섞인 2중 대각선 파도 코스!',
    262,
    54,
    new TwistedMapBuilder(90, 52)
      .road([[5, 26], [10, 26]], 2)
      .diamondWave(10, 26, 7, 9, 16, 2)
      .diamondWave(10, 26, 7, 9, -16, 2)
      // Rhythm traps at every crossing!
      .rect(18, 25, 20, 27, 'F')
      .rect(27, 25, 29, 27, 'M')
      .rect(36, 25, 38, 27, 'F')
      .rect(45, 25, 47, 27, 'M')
      .rect(54, 25, 56, 27, 'F')
      .rect(63, 25, 65, 27, 'M')
      .road([[80, 26], [85, 26]], 2)
      .safePad(5, 26)
      .safePad(85, 26)
      .set(5, 26, 'S')
      .coins([
        [19, 42], [28, 10], [37, 42], [46, 10], [55, 42], [64, 10],
        [19, 10], [28, 42], [37, 10], [46, 42],
      ])
      .set(85, 26, 'G')
      .build(),
    [
      ...waveV([15, 25, 35, 45, 55, 65, 75], 4, 48, 6.2, 'saw', 15),
      ...waveH([16, 26, 36], 10, 82, 6.6, 'orb', 15),
    ]
  ),

  makeStage(
    '2-5',
    'desert',
    2,
    5,
    '파라오의 꼬인 대미궁',
    '94x54 나선 + 계단 + 8자 매듭 + 유턴 갈고리가 전부 얽힌 사막 보스!',
    268,
    64,
    new TwistedMapBuilder(94, 54)
      .road([[5, 8], [11, 8]], 2)
      .staircase(11, 8, 4, 6, 5, 2) // -> (35, 28)
      .knot8(46, 28, 6, 4.8, 1.7)
      .road([[35, 28], [40, 28]], 2)
      .road([[56, 28], [62, 28]], 2)
      .spiral(74, 28, 3, 4, 2)
      .uHook(23, 18, 0, -8, 6, 6, 2, true)
      .uHook(29, 23, 0, 9, 7, 7, 2, true)
      .uHook(46, 23, 0, -10, 8, 8, 2, true)
      .uHook(46, 33, 0, 10, 8, 8, 2, true)
      .safePad(5, 8)
      .safePad(74, 28)
      .set(5, 8, 'S')
      .coins([
        [17, 13], [40, 24], [52, 32], [62, 16], [86, 16],
        [86, 40], [66, 36], [74, 20],
      ])
      .set(74, 28, 'G')
      .build(),
    [
      ...waveV([17, 26, 35, 57, 65, 83], 4, 50, 6.2, 'saw', 15),
      { type: 'orbit', cx: 40.5, cy: 28.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 52.5, cy: 28.5, radii: [3.2], angularSpeed: -2.5, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 74.5, cy: 28.5, radii: [2.4, 5.4, 8.6], angularSpeed: 1.85, orbRadius: 12, style: 'spike', arms: 3 },
    ]
  ),

  // =========================================================================
  // WORLD 3: CRYSTAL ICE CAVERN (수정 얼음 동굴) — 88x52 ~ 96x56
  // =========================================================================
  makeStage(
    '3-1',
    'ice',
    3,
    1,
    '빙하 대기 도넛 레이저',
    '88x52 레이저 앞에서 4명이 도넛을 돌며(W→D→S→A) 타이밍을 노리세요!',
    266,
    56,
    new TwistedMapBuilder(88, 52)
      .road([[5, 26], [12, 26]], 2)
      .donut(18, 26, 4.6, 1.7)
      .road([[22, 26], [30, 26]], 2)
      .donut(36, 26, 4.6, 1.7)
      .road([[40, 26], [48, 26]], 2)
      .donut(54, 26, 4.6, 1.7)
      .road([[58, 26], [66, 26]], 2)
      .donut(72, 26, 4.6, 1.7)
      .road([[76, 26], [83, 26]], 2)
      // Twisted diagonal upper & lower coin arcs between donuts
      .diamondWave(18, 21, 4, 14, -12, 2)
      .diamondWave(18, 31, 4, 14, 12, 2)
      .safePad(5, 26)
      .safePad(83, 26)
      .set(5, 26, 'S')
      .coins([
        [18, 22], [36, 30], [54, 22], [72, 30],
        [32, 9], [60, 9], [32, 43], [60, 43], [46, 33], [46, 19],
      ])
      .set(83, 26, 'G')
      .build(),
    [
      { type: 'laser', x1: 26.0, y1: 24.0, x2: 26.0, y2: 28.5, period: 2.1, onDuration: 0.95, phase: 0 },
      { type: 'laser', x1: 44.0, y1: 24.0, x2: 44.0, y2: 28.5, period: 2.1, onDuration: 0.95, phase: 0.7 },
      { type: 'laser', x1: 62.0, y1: 24.0, x2: 62.0, y2: 28.5, period: 2.1, onDuration: 0.95, phase: 1.4 },
      { type: 'laser', x1: 46.0, y1: 7.0, x2: 46.0, y2: 14.0, period: 2.0, onDuration: 0.9, phase: 0.3 },
      { type: 'laser', x1: 46.0, y1: 38.0, x2: 46.0, y2: 45.0, period: 2.0, onDuration: 0.9, phase: 1.1 },
      ...waveV([26, 44, 62, 78], 4, 48, 6.0, 'orb', 15),
    ],
    '레이저가 켜져 있으면 앞쪽 도넛을 4명이서 빙글빙글(W→D→S→A) 돌며 기다리세요!'
  ),

  makeStage(
    '3-2',
    'ice',
    3,
    2,
    '1칸 얼음 계단 칼날',
    '90x52 1칸짜리 빙하 계단과 고드름 치케인! 숨도 못 쉬는 정밀 협동!',
    272,
    56,
    new TwistedMapBuilder(90, 52)
      .road([[5, 8], [12, 8]], 2)
      .staircase(12, 8, 5, 6, 6, 1, true) // -> (42, 38)
      .chicaneH(42, 60, 38, 4)
      .staircase(60, 38, 4, 5, -7, 1, true) // -> (80, 10)
      .road([[80, 10], [85, 10]], 2)
      // Twisted coin side hooks
      .uHook(24, 20, 0, -8, 6, 6, 2, true)
      .uHook(36, 32, 0, 8, 6, 6, 2, true)
      .uHook(70, 24, 8, 0, 6, 6, 2, true)
      .safePad(5, 8)
      .safePad(85, 10)
      .set(5, 8, 'S')
      .coins([[18, 14], [30, 26], [51, 38], [65, 31], [75, 17], [80, 10]])
      .set(85, 10, 'G')
      .build(),
    [
      ...waveV([18, 28, 38, 48, 58, 68, 78], 3, 48, 6.2, 'orb', 14),
      ...waveH([16, 26, 36], 8, 84, 6.6, 'drone', 14),
    ]
  ),

  makeStage(
    '3-3',
    'ice',
    3,
    3,
    '수정 4연속 역회전 매듭',
    '92x52 네 개의 8자 수정 매듭이 엮인 얼음 결정 미궁!',
    276,
    58,
    new TwistedMapBuilder(92, 52)
      .road([[5, 26], [12, 26]], 2)
      .knot8(22, 18, 6, 4.8, 1.7)
      .road([[12, 26], [16, 18]], 2)
      .knot8(44, 34, 6, 4.8, 1.7)
      .road([[28, 18], [38, 34]], 2)
      .knot8(66, 18, 6, 4.8, 1.7)
      .road([[50, 34], [60, 18]], 2)
      .donut(80, 32, 4.8, 1.7)
      .road([[72, 18], [76, 32]], 2)
      .road([[84, 32], [88, 32]], 2)
      .safePad(5, 26)
      .safePad(88, 32)
      .set(5, 26, 'S')
      .coins([
        [16, 14], [28, 22], [38, 30], [50, 38],
        [60, 14], [72, 22], [80, 28], [80, 36], [33, 26], [55, 26],
      ])
      .set(88, 32, 'G')
      .build(),
    [
      { type: 'orbit', cx: 16.5, cy: 18.5, radii: [3.2], angularSpeed: 2.4, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 28.5, cy: 18.5, radii: [3.2], angularSpeed: -2.4, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 38.5, cy: 34.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 50.5, cy: 34.5, radii: [3.2], angularSpeed: -2.5, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 60.5, cy: 18.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 72.5, cy: 18.5, radii: [3.2], angularSpeed: -2.5, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 80.5, cy: 32.5, radii: [3.3], angularSpeed: 2.6, orbRadius: 12, style: 'ice', arms: 3 },
      ...waveV([33, 55, 76], 4, 48, 6.2, 'drone', 14),
    ]
  ),

  makeStage(
    '3-4',
    'ice',
    3,
    4,
    '블리자드 진흙 아코디언',
    '94x54 눈 진창(M) + 레이저 교차로 + 11연속 아코디언 미로!',
    280,
    60,
    new TwistedMapBuilder(94, 54)
      .road([[5, 10], [11, 10]], 2)
      .accordion(11, 10, 11, 6, 34, 2) // x=11..77
      .road([[77, 44], [88, 44]], 2)
      .chicaneH(11, 77, 27, 6)
      .rect(16, 26, 20, 28, 'M')
      .rect(34, 26, 38, 28, 'F')
      .rect(52, 26, 56, 28, 'M')
      .rect(70, 26, 74, 28, 'F')
      .safePad(5, 10)
      .safePad(88, 44)
      .set(5, 10, 'S')
      .coins([
        [11, 44], [23, 10], [35, 44], [47, 10], [59, 44],
        [71, 10], [77, 44], [27, 27], [45, 27], [63, 27],
      ])
      .set(88, 44, 'G')
      .build(),
    [
      ...waveH([15, 22, 33, 40], 8, 82, 6.6, 'drone', 14),
      { type: 'laser', x1: 23.0, y1: 24.5, x2: 23.0, y2: 29.5, period: 2.0, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 41.0, y1: 24.5, x2: 41.0, y2: 29.5, period: 2.0, onDuration: 0.9, phase: 0.65 },
      { type: 'laser', x1: 59.0, y1: 24.5, x2: 59.0, y2: 29.5, period: 2.0, onDuration: 0.9, phase: 1.3 },
      ...waveV([17, 35, 53, 71, 82], 5, 49, 6.1, 'orb', 15),
    ]
  ),

  makeStage(
    '3-5',
    'ice',
    3,
    5,
    '절대영도 꼬인 대원정',
    '96x56 대각선 파도 + 소용돌이 + 1칸 빙하 다리 + 이중 스위치!',
    286,
    66,
    new TwistedMapBuilder(96, 56)
      .road([[5, 28], [10, 28]], 2)
      .diamondWave(10, 28, 3, 10, -16, 2) // -> (50, 28)
      .donut(50, 28, 5.0, 1.8)
      .road([[54, 28], [64, 28]], 1) // 1-tile bridge!
      .spiral(76, 28, 3, 4, 2)
      // South Switch 2 branch via staircase
      .staircase(20, 28, 3, 5, 6, 2) // -> (35, 46)
      .road([[35, 46], [56, 46], [56, 32]], 2)
      // North Switch 1 U-hook off peak
      .uHook(30, 12, 0, -6, 5, 8, 2, false)
      .safePad(5, 28)
      .safePad(76, 28)
      .gateV(58, 26, 30, 'A')
      .gateV(62, 26, 30, 'B')
      .set(5, 28, 'S')
      .set(34, 6, '1')
      .set(46, 46, '2')
      .coins([
        [20, 12], [40, 12], [30, 44], [50, 24], [50, 32],
        [56, 40], [64, 16], [88, 16], [88, 40], [68, 36], [76, 20],
      ])
      .set(76, 28, 'G')
      .build(),
    [
      { type: 'orbit', cx: 50.5, cy: 28.5, radii: [3.4], angularSpeed: 2.4, orbRadius: 12, style: 'ice', arms: 3 },
      { type: 'orbit', cx: 76.5, cy: 28.5, radii: [2.4, 5.4, 8.6], angularSpeed: -1.9, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'laser', x1: 56.0, y1: 26.0, x2: 56.0, y2: 30.5, period: 2.0, onDuration: 0.9, phase: 0 },
      ...waveV([16, 26, 36, 44, 66, 84], 4, 52, 6.2, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 4: MAGMA VOLCANO FORTRESS (마그마 화산 요새) — 90x52 ~ 100x58
  // =========================================================================
  makeStage(
    '4-1',
    'volcano',
    4,
    1,
    '용암 계단 외나무 지옥',
    '90x52 1칸 용암 계단과 유턴 갈고리! 한 번만 늦게 꺾어도 용암행!',
    284,
    58,
    new TwistedMapBuilder(90, 52)
      .road([[5, 44], [11, 44]], 2)
      .staircase(11, 44, 5, 6, -7, 1, true) // -> (41, 9)
      .donut(48, 9, 4.4, 1.6)
      .road([[41, 9], [44, 9]], 2)
      .road([[52, 9], [56, 9]], 2)
      .staircase(56, 9, 5, 5, 7, 1, true) // -> (81, 44)
      .uHook(23, 30, -7, 0, 6, 6, 2, true)
      .uHook(35, 16, 0, 8, 6, 6, 2, true)
      .uHook(66, 23, 8, 0, 6, 6, 2, true)
      .uHook(71, 30, -8, 0, 6, 6, 2, true)
      .safePad(5, 44)
      .safePad(81, 44)
      .set(5, 44, 'S')
      .coins([[17, 37], [29, 23], [48, 5], [48, 13], [61, 16], [76, 37]])
      .set(81, 44, 'G')
      .build(),
    [
      ...waveH([15, 23, 31, 39], 8, 84, 6.6, 'magma', 14),
      ...waveV([20, 34, 58, 72], 4, 48, 6.2, 'saw', 15),
      { type: 'orbit', cx: 48.5, cy: 9.5, radii: [3.0], angularSpeed: 2.5, orbRadius: 12, style: 'fire', arms: 2 },
    ]
  ),

  makeStage(
    '4-2',
    'volcano',
    4,
    2,
    '화염 8자 대투기장',
    '94x54 역회전 화염 바가 지키는 3개의 초대형 8자 화산 투기장!',
    290,
    60,
    new TwistedMapBuilder(94, 54)
      .road([[5, 27], [11, 27]], 2)
      .knot8(22, 27, 7, 5.4, 1.7)
      .chicaneH(33, 41, 27, 4)
      .knot8(52, 16, 7, 5.4, 1.7)
      .road([[41, 27], [41, 16], [45, 16]], 2)
      .road([[63, 16], [63, 38]], 2)
      .knot8(74, 38, 7, 5.4, 1.7)
      .road([[63, 38], [67, 38]], 2)
      .road([[85, 38], [90, 38]], 2)
      .safePad(5, 27)
      .safePad(90, 38)
      .set(5, 27, 'S')
      .coins([
        [15, 23], [29, 31], [37, 27], [45, 12], [59, 20],
        [63, 27], [67, 34], [81, 42], [22, 27], [74, 38],
      ])
      .set(90, 38, 'G')
      .build(),
    [
      { type: 'orbit', cx: 15.5, cy: 27.5, radii: [2.2, 4.0], angularSpeed: 2.1, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 29.5, cy: 27.5, radii: [2.2, 4.0], angularSpeed: -2.2, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 45.5, cy: 16.5, radii: [2.2, 4.0], angularSpeed: 2.2, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 59.5, cy: 16.5, radii: [2.2, 4.0], angularSpeed: -2.3, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 67.5, cy: 38.5, radii: [2.2, 4.0], angularSpeed: 2.3, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 81.5, cy: 38.5, radii: [2.2, 4.0], angularSpeed: -2.4, orbRadius: 12, style: 'fire', arms: 2 },
      ...waveV([37, 63], 4, 50, 6.4, 'magma', 15),
    ]
  ),

  makeStage(
    '4-3',
    'volcano',
    4,
    3,
    '용광로 치케인 슬라럼',
    '94x54 끝없는 가시 슬라럼(X) + 레이저 + 이중 스위치 유턴 요새!',
    294,
    62,
    new TwistedMapBuilder(94, 54)
      .chicaneH(6, 86, 12, 5)
      .chicaneV(86, 12, 42, 5)
      .chicaneH(86, 10, 42, 5)
      .chicaneV(10, 42, 27, 5)
      .chicaneH(10, 76, 27, 5)
      .donut(48, 27, 4.6, 1.7)
      .uHook(30, 12, 0, -6, 5, 7, 2, false)
      .uHook(62, 42, 0, 6, 5, 7, 2, false)
      .safePad(6, 12)
      .safePad(76, 27)
      .gateV(68, 25, 29, 'A')
      .gateV(72, 25, 29, 'B')
      .set(6, 12, 'S')
      .set(33, 6, '1')
      .set(65, 48, '2')
      .coins([
        [20, 12], [50, 12], [75, 12], [86, 27],
        [70, 42], [40, 42], [18, 42], [28, 27], [48, 23], [48, 31],
      ])
      .set(76, 27, 'G')
      .build(),
    [
      { type: 'laser', x1: 40.0, y1: 10.0, x2: 40.0, y2: 14.5, period: 2.0, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 66.0, y1: 10.0, x2: 66.0, y2: 14.5, period: 2.0, onDuration: 0.9, phase: 0.7 },
      { type: 'laser', x1: 54.0, y1: 40.0, x2: 54.0, y2: 44.5, period: 2.0, onDuration: 0.9, phase: 1.4 },
      { type: 'laser', x1: 28.0, y1: 40.0, x2: 28.0, y2: 44.5, period: 2.0, onDuration: 0.9, phase: 0.4 },
      { type: 'orbit', cx: 48.5, cy: 27.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 12, style: 'fire', arms: 3 },
      ...waveV([22, 36, 60, 78], 4, 50, 6.4, 'saw', 15),
    ]
  ),

  makeStage(
    '4-4',
    'volcano',
    4,
    4,
    '마그마 가속-진흙 아코디언',
    '96x54 가속(F)으로 쏘아 올리고 진흙(M)으로 묶어버리는 지옥의 12단 지네길!',
    298,
    60,
    new TwistedMapBuilder(96, 54)
      .road([[5, 10], [11, 10]], 2)
      .accordion(11, 10, 12, 6, 34, 2) // x=11..83
      .road([[83, 10], [90, 10]], 2)
      .road([[11, 27], [83, 27]], 2)
      // Alternating turbo & mud traps inside the teeth
      .road([[11, 16], [11, 24]], 2, 'F')
      .road([[17, 30], [17, 38]], 2, 'M')
      .road([[29, 16], [29, 24]], 2, 'F')
      .road([[35, 30], [35, 38]], 2, 'M')
      .road([[47, 16], [47, 24]], 2, 'F')
      .road([[53, 30], [53, 38]], 2, 'M')
      .road([[65, 16], [65, 24]], 2, 'F')
      .road([[71, 30], [71, 38]], 2, 'M')
      .safePad(5, 10)
      .safePad(90, 10)
      .set(5, 10, 'S')
      .coins([
        [11, 44], [23, 10], [35, 44], [47, 10], [59, 44],
        [71, 10], [77, 44], [29, 27], [53, 27], [77, 27],
      ])
      .set(90, 10, 'G')
      .build(),
    [
      ...waveH([14, 21, 33, 40], 8, 88, 7.0, 'saw', 15),
      ...waveV([20, 38, 56, 74], 5, 49, 6.4, 'magma', 14),
    ]
  ),

  makeStage(
    '4-5',
    'volcano',
    4,
    5,
    '화산 분화구 대매듭',
    '100x58 거대 화산 소용돌이 + 4모서리 도넛 + 4갈래 화염 코어!',
    306,
    68,
    new TwistedMapBuilder(100, 58)
      .spiral(50, 29, 4, 5, 2)
      .donut(18, 14, 4.6, 1.7)
      .donut(82, 14, 4.6, 1.7)
      .donut(18, 44, 4.6, 1.7)
      .donut(82, 44, 4.6, 1.7)
      .road([[18, 14], [30, 9]], 2)
      .road([[82, 14], [70, 9]], 2)
      .road([[18, 44], [36, 49]], 2)
      .road([[82, 44], [70, 49]], 2)
      .safePad(10, 14)
      .road([[10, 14], [14, 14]], 2)
      .safePad(50, 29)
      .set(10, 14, 'S')
      .coins([
        [18, 11], [82, 11], [18, 47], [82, 47],
        [50, 9], [70, 29], [50, 49], [35, 29],
        [50, 14], [60, 29], [50, 39], [45, 29],
      ])
      .set(50, 29, 'G')
      .build(),
    [
      { type: 'orbit', cx: 50.5, cy: 29.5, radii: [2.2, 5.2, 8.6, 12.2, 15.8], angularSpeed: 1.5, orbRadius: 12, style: 'fire', arms: 4 },
      { type: 'orbit', cx: 18.5, cy: 14.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 11, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 82.5, cy: 14.5, radii: [3.2], angularSpeed: -2.5, orbRadius: 11, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 18.5, cy: 44.5, radii: [3.2], angularSpeed: -2.5, orbRadius: 11, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 82.5, cy: 44.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 11, style: 'fire', arms: 2 },
      ...waveV([28, 72], 4, 54, 6.5, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 5: STARLIGHT SPACE STATION (별빛 우주 정거장) — 94x54 ~ 104x60
  // =========================================================================
  makeStage(
    '5-1',
    'space',
    5,
    1,
    '워프 급커브 함정',
    '94x54 포탈에서 나오자마자 급커브 & 대각선 계단! 팀원 반사신경 테스트!',
    300,
    58,
    new TwistedMapBuilder(94, 54)
      // Sector 1: Staircase into Portal P
      .road([[5, 10], [11, 10]], 2)
      .staircase(11, 10, 4, 6, 4, 2) // -> (35, 26)
      // Sector 2: Diamond wave from Portal P to Portal Q
      .diamondWave(46, 16, 4, 7, 9, 2) // -> (81, 16)
      // Sector 3: Knot8 from Portal Q to Switch 1
      .knot8(26, 41, 7, 4.8, 1.7)
      .road([[12, 41], [19, 41]], 2)
      // Sector 4: Chicane bridge into Goal
      .chicaneH(36, 86, 41, 5)
      .safePad(5, 10)
      .safePad(86, 41)
      .gateV(42, 39, 43, 'A')
      .set(5, 10, 'S')
      .set(35, 26, 'P')
      .set(47, 16, 'P')
      .set(81, 16, 'Q')
      .set(14, 41, 'Q')
      .set(26, 41, '1')
      .coins([
        [17, 14], [29, 22], [53, 25], [60, 7], [67, 25],
        [19, 37], [33, 45], [52, 41], [66, 41], [78, 41],
      ])
      .set(86, 41, 'G')
      .build(),
    [
      ...waveV([17, 27, 54, 64, 74, 56, 72], 4, 50, 6.4, 'orb', 14),
      { type: 'orbit', cx: 19.5, cy: 41.5, radii: [3.2], angularSpeed: 2.5, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 33.5, cy: 41.5, radii: [3.2], angularSpeed: -2.5, orbRadius: 12, style: 'plasma', arms: 2 },
      ...waveH([16, 41], 45, 86, 6.6, 'drone', 14),
    ],
    '포탈 출구 직후 바로 커브가 이어집니다! 워프 직전에 다음 방향 담당자가 대기하세요!'
  ),

  makeStage(
    '5-2',
    'space',
    5,
    2,
    '쌍둥이 우주 8자 정거장',
    '96x54 이중 8자 궤도 매듭과 5중 플라즈마 회전 팔!',
    306,
    60,
    new TwistedMapBuilder(96, 54)
      .knot8(26, 27, 11, 9.0, 4.6)
      .knot8(70, 27, 11, 9.0, 4.6)
      .road([[6, 27], [10, 27]], 2)
      .road([[86, 27], [91, 27]], 2)
      .safePad(6, 27)
      .safePad(91, 27)
      .set(6, 27, 'S')
      .set(42, 27, 'P')
      .set(54, 27, 'P')
      .coins([
        [15, 20], [15, 34], [37, 20], [37, 34], [26, 27],
        [59, 20], [59, 34], [81, 20], [81, 34], [70, 27],
      ])
      .set(91, 27, 'G')
      .build(),
    [
      { type: 'orbit', cx: 15.5, cy: 27.5, radii: [5.5, 8.2], angularSpeed: 2.0, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 37.5, cy: 27.5, radii: [5.5, 8.2], angularSpeed: -2.1, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 59.5, cy: 27.5, radii: [5.5, 8.2], angularSpeed: 2.1, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 81.5, cy: 27.5, radii: [5.5, 8.2], angularSpeed: -2.2, orbRadius: 12, style: 'plasma', arms: 2 },
      ...waveH([20, 34], 8, 88, 6.8, 'drone', 14),
    ]
  ),

  makeStage(
    '5-3',
    'space',
    5,
    3,
    '10중 레이저 도넛 감옥',
    '98x56 도넛과 아코디언 사이에 10개의 보안 레이저가 숨 쉴 틈 없이 터집니다!',
    312,
    64,
    new TwistedMapBuilder(98, 56)
      .road([[5, 12], [15, 12]], 2)
      .donut(18, 12, 4.4, 1.6)
      .road([[22, 12], [35, 12]], 2)
      .donut(38, 12, 4.4, 1.6)
      .road([[42, 12], [55, 12]], 2)
      .donut(58, 12, 4.4, 1.6)
      .road([[62, 12], [75, 12]], 2)
      .donut(78, 12, 4.4, 1.6)
      .road([[82, 12], [90, 12], [90, 44]], 2)
      .accordion(12, 44, 10, 7, -18, 2) // x=12..82
      .road([[82, 44], [90, 44]], 2)
      .road([[12, 44], [12, 26], [18, 16]], 2)
      .safePad(5, 12)
      .safePad(90, 44)
      .gateH(24, 88, 92, 'A')
      .gateH(34, 88, 92, 'B')
      .set(5, 12, 'S')
      .set(19, 26, '1')
      .set(61, 26, '2')
      .coins([
        [18, 8], [38, 16], [58, 8], [78, 16], [90, 29],
        [26, 44], [40, 26], [54, 44], [68, 26], [82, 44],
      ])
      .set(90, 44, 'G')
      .build(),
    [
      { type: 'laser', x1: 27.0, y1: 10.0, x2: 27.0, y2: 14.5, period: 1.9, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 47.0, y1: 10.0, x2: 47.0, y2: 14.5, period: 1.9, onDuration: 0.9, phase: 0.5 },
      { type: 'laser', x1: 67.0, y1: 10.0, x2: 67.0, y2: 14.5, period: 1.9, onDuration: 0.9, phase: 1.0 },
      { type: 'laser', x1: 26.0, y1: 24.0, x2: 26.0, y2: 28.5, period: 1.9, onDuration: 0.9, phase: 0.3 },
      { type: 'laser', x1: 47.0, y1: 24.0, x2: 47.0, y2: 28.5, period: 1.9, onDuration: 0.9, phase: 0.9 },
      { type: 'laser', x1: 68.0, y1: 24.0, x2: 68.0, y2: 28.5, period: 1.9, onDuration: 0.9, phase: 1.5 },
      { type: 'laser', x1: 33.0, y1: 42.0, x2: 33.0, y2: 46.5, period: 1.9, onDuration: 0.9, phase: 0.2 },
      { type: 'laser', x1: 54.0, y1: 42.0, x2: 54.0, y2: 46.5, period: 1.9, onDuration: 0.9, phase: 0.8 },
      { type: 'laser', x1: 75.0, y1: 42.0, x2: 75.0, y2: 46.5, period: 1.9, onDuration: 0.9, phase: 1.4 },
      ...waveV([32, 52, 72], 18, 50, 6.4, 'drone', 14),
    ]
  ),

  makeStage(
    '5-4',
    'space',
    5,
    4,
    '성간 이중 다이아몬드 고속로',
    '100x58 서로 엇갈리는 2중 45도 우주 파도와 워프 가속 톱날 지옥!',
    318,
    58,
    new TwistedMapBuilder(100, 58)
      .road([[5, 29], [10, 29]], 2)
      .diamondWave(10, 29, 8, 10, 20, 2) // x=10..100 -> clamp with step 9: 10+81=91
      .diamondWave(10, 29, 8, 9, -20, 2)
      .road([[88, 29], [95, 29]], 2)
      // Turbo & Mud alternating along the diamond intersections
      .rect(24, 28, 27, 30, 'F')
      .rect(42, 28, 45, 30, 'M')
      .rect(60, 28, 63, 30, 'F')
      .rect(78, 28, 81, 30, 'M')
      .safePad(5, 29)
      .safePad(95, 29)
      .set(5, 29, 'S')
      .coins([
        [19, 9], [28, 49], [37, 9], [46, 49], [55, 9], [64, 49],
        [20, 49], [30, 9], [50, 9], [70, 9], [80, 49], [73, 9],
      ])
      .set(95, 29, 'G')
      .build(),
    [
      ...waveV([16, 24, 32, 40, 48, 56, 64, 72, 80, 88], 4, 54, 6.8, 'saw', 15),
      ...waveH([16, 29, 42], 10, 92, 7.2, 'orb', 15),
    ]
  ),

  makeStage(
    '5-5',
    'space',
    5,
    5,
    '은하 꼬인 최종 요새',
    '104x60 계단·파도·소용돌이·1칸 다리·워프·이중 스위치 총동원!',
    326,
    72,
    new TwistedMapBuilder(104, 60)
      // NW Staircase sector
      .road([[5, 8], [10, 8]], 2)
      .staircase(10, 8, 4, 6, 4, 2) // -> (34, 24)
      // NE Diamond Wave sector
      .diamondWave(52, 16, 4, 9, 9, 2) // -> (97)
      // SW Spiral sector
      .spiral(24, 43, 3, 4, 2)
      // SE Knot8 sector
      .knot8(76, 43, 8, 5.4, 1.7)
      .road([[36, 43], [60, 43]], 1) // 1-tile bridge B!
      .road([[60, 43], [68, 43]], 2)
      .road([[84, 43], [98, 43]], 2)
      // Connect NW to SW via gated 1-tile vertical bridge A
      .road([[24, 20], [24, 31]], 1)
      .road([[34, 24], [24, 24]], 2)
      .safePad(5, 8)
      .safePad(98, 43)
      .gateH(27, 22, 26, 'A')
      .gateV(48, 41, 45, 'B')
      .set(5, 8, 'S')
      .set(34, 24, 'P')
      .set(53, 16, 'P')
      .set(95, 16, '1')
      .set(24, 43, '2')
      .coins([
        [16, 12], [28, 20], [61, 25], [70, 7], [79, 25], [88, 7],
        [12, 31], [36, 31], [36, 55], [16, 51],
        [48, 43], [68, 39], [84, 47], [76, 43],
      ])
      .set(98, 43, 'G')
      .build(),
    [
      { type: 'orbit', cx: 24.5, cy: 43.5, radii: [2.4, 5.4, 8.6], angularSpeed: 1.9, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 68.5, cy: 43.5, radii: [3.6], angularSpeed: 2.5, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 84.5, cy: 43.5, radii: [3.6], angularSpeed: -2.5, orbRadius: 12, style: 'plasma', arms: 2 },
      ...waveV([16, 28, 58, 68, 78, 88], 4, 28, 6.5, 'orb', 15),
      ...waveV([44, 54, 92], 32, 56, 6.6, 'drone', 14),
    ]
  ),

  // =========================================================================
  // WORLD 6: CRIMSON NIGHTMARE (극악의 시련) — 96x56 ~ 110x64 (ABSOLUTE HELL!)
  // =========================================================================
  makeStage(
    '6-1',
    'hell',
    6,
    1,
    '1칸 계단 아코디언 지옥',
    '96x56 전 구간이 1칸 초정밀 계단과 꺾기! 한 박자만 어긋나면 즉사!',
    320,
    66,
    new TwistedMapBuilder(96, 56)
      .road([[5, 8], [10, 8]], 2)
      .staircase(10, 8, 6, 5, 6, 1, true) // -> (40, 44)
      .donut(48, 44, 4.4, 1.6)
      .road([[40, 44], [44, 44]], 2)
      .road([[52, 44], [56, 44]], 2)
      .staircase(56, 44, 6, 5, -6, 1, true) // -> (86, 8)
      .road([[86, 8], [91, 8]], 2)
      .uHook(20, 20, 0, -8, 6, 6, 2, true)
      .uHook(30, 32, -8, 0, 6, 6, 2, true)
      .uHook(66, 32, 8, 0, 6, 6, 2, true)
      .uHook(76, 20, 0, -8, 6, 6, 2, true)
      .safePad(5, 8)
      .safePad(91, 8)
      .set(5, 8, 'S')
      .coins([
        [15, 14], [25, 26], [35, 38], [48, 40], [48, 48],
        [61, 38], [71, 26], [81, 14],
      ])
      .set(91, 8, 'G')
      .build(),
    [
      ...waveV([15, 25, 35, 61, 71, 81], 4, 52, 6.7, 'orb', 14),
      ...waveH([14, 24, 34, 44], 8, 90, 7.0, 'saw', 14),
      { type: 'orbit', cx: 48.5, cy: 44.5, radii: [3.0], angularSpeed: 2.7, orbRadius: 12, style: 'fire', arms: 3 },
    ],
    '🔥 극악의 시련: 1칸 계단과 교차 톱날! 4명이 박자를 소리 내어 맞춰보세요!'
  ),

  makeStage(
    '6-2',
    'hell',
    6,
    2,
    '가속-진흙 갈고리 폭풍',
    '100x58 14연속 톱날 폭풍 속에서 갈고리 코인을 따내고 도망치세요!',
    328,
    66,
    new TwistedMapBuilder(100, 58)
      .road([[5, 12], [11, 12]], 2)
      .accordion(11, 12, 13, 6, 34, 2) // x=11..89
      .road([[89, 46], [95, 46]], 2)
      .chicaneH(11, 89, 29, 5)
      // Rhythm breaker traps
      .road([[11, 18], [11, 25]], 2, 'F')
      .road([[23, 33], [23, 41]], 2, 'M')
      .road([[35, 18], [35, 25]], 2, 'F')
      .road([[47, 33], [47, 41]], 2, 'M')
      .road([[59, 18], [59, 25]], 2, 'F')
      .road([[71, 33], [71, 41]], 2, 'M')
      .road([[83, 18], [83, 25]], 2, 'F')
      .uHook(23, 12, 0, -6, 5, 6, 2, true)
      .uHook(47, 12, 0, -6, 5, 6, 2, true)
      .uHook(71, 12, 0, -6, 5, 6, 2, true)
      .uHook(35, 46, 0, 6, 5, 6, 2, true)
      .uHook(59, 46, 0, 6, 5, 6, 2, true)
      .safePad(5, 12)
      .safePad(95, 46)
      .set(5, 12, 'S')
      .coins([
        [11, 46], [29, 12], [41, 46], [53, 12], [65, 46],
        [77, 12], [89, 46], [30, 29], [54, 29], [78, 29],
      ])
      .set(95, 46, 'G')
      .build(),
    [
      ...waveH([16, 23, 35, 42], 8, 94, 7.4, 'saw', 15),
      ...waveV([17, 29, 41, 53, 65, 77, 86], 4, 54, 6.8, 'magma', 14),
    ]
  ),

  makeStage(
    '6-3',
    'hell',
    6,
    3,
    '지옥의 6중 역회전 매듭',
    '102x58 1칸 다리로 이어진 3쌍의 역회전 8자 지옥 로터리!',
    336,
    68,
    new TwistedMapBuilder(102, 58)
      .road([[5, 29], [10, 29]], 2)
      .knot8(22, 18, 7, 5.4, 1.7)
      .road([[10, 29], [15, 18]], 1)
      .knot8(50, 40, 7, 5.4, 1.7)
      .road([[29, 18], [43, 40]], 1)
      .knot8(78, 18, 7, 5.4, 1.7)
      .road([[57, 40], [71, 18]], 1)
      .donut(90, 40, 5.2, 1.7)
      .road([[85, 18], [90, 35]], 1)
      .road([[95, 40], [98, 40]], 2)
      .safePad(5, 29)
      .safePad(98, 40)
      .set(5, 29, 'S')
      .coins([
        [15, 14], [29, 22], [43, 36], [57, 44],
        [71, 14], [85, 22], [90, 36], [90, 44],
        [36, 29], [64, 29], [22, 18], [78, 18],
      ])
      .set(98, 40, 'G')
      .build(),
    [
      { type: 'orbit', cx: 15.5, cy: 18.5, radii: [2.4, 4.2], angularSpeed: 2.5, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 29.5, cy: 18.5, radii: [2.4, 4.2], angularSpeed: -2.6, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 43.5, cy: 40.5, radii: [2.4, 4.2], angularSpeed: 2.6, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 57.5, cy: 40.5, radii: [2.4, 4.2], angularSpeed: -2.6, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 71.5, cy: 18.5, radii: [2.4, 4.2], angularSpeed: 2.7, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 85.5, cy: 18.5, radii: [2.4, 4.2], angularSpeed: -2.7, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 90.5, cy: 40.5, radii: [3.6], angularSpeed: 2.8, orbRadius: 12, style: 'spike', arms: 3 },
      ...waveV([36, 64, 88], 4, 54, 7.0, 'orb', 14),
    ]
  ),

  makeStage(
    '6-4',
    'hell',
    6,
    4,
    '초고속 대각선 치케인 지옥',
    '106x60 45도 파도 + 워프 급커브 + 가속 치케인! 우정이 시험대에 오릅니다.',
    342,
    68,
    new TwistedMapBuilder(106, 60)
      // Upper diamond wave into Portal P
      .road([[5, 16], [10, 16]], 2)
      .diamondWave(10, 16, 8, 10, 10, 2) // -> (100, 16)
      // Lower chicane + staircase from Portal P to Portal Q
      .chicaneH(10, 96, 46, 5)
      // Central twisted bridge from Portal Q to Goal
      .diamondWave(12, 31, 7, 11, 7, 2) // -> (100, 31)
      .rect(28, 45, 34, 47, 'F')
      .rect(58, 45, 64, 47, 'M')
      .rect(78, 45, 84, 47, 'F')
      .safePad(5, 16)
      .safePad(99, 31)
      .set(5, 16, 'S')
      .set(98, 16, 'P')
      .set(12, 46, 'P')
      .set(95, 46, 'Q')
      .set(14, 31, 'Q')
      .coins([
        [20, 26], [40, 26], [60, 26], [80, 26],
        [30, 6], [50, 6], [70, 6],
        [30, 46], [60, 46], [82, 46],
        [34, 24], [56, 24], [78, 24],
      ])
      .set(99, 31, 'G')
      .build(),
    [
      ...waveV([18, 27, 36, 45, 54, 63, 72, 81, 90], 4, 56, 7.2, 'saw', 15),
      ...waveH([16, 31, 46], 10, 98, 7.6, 'orb', 14),
    ]
  ),

  makeStage(
    '6-5',
    'hell',
    6,
    5,
    '우정 파괴 최종 대미궁',
    '110x64 최대 규모! 계단·파도·소용돌이·치케인·1칸 다리·워프·이중 스위치 + 코인 16개!',
    350,
    90,
    new TwistedMapBuilder(110, 64)
      // Quadrant 1 (NW): Staircase -> Portal P
      .road([[5, 8], [10, 8]], 2)
      .staircase(10, 8, 5, 6, 4, 2) // -> (40, 28)
      .uHook(22, 16, 0, -7, 6, 6, 2, true)
      // Quadrant 2 (NE): Diamond Wave -> Switch 1 & Portal Q
      .diamondWave(56, 16, 5, 8, 10, 2) // -> (104, 16)
      // Quadrant 3 (SW): Spiral -> Switch 2
      .spiral(26, 46, 3, 4, 2)
      // Quadrant 4 (SE): Knot8 + Chicane -> Goal
      .knot8(78, 46, 9, 5.6, 1.7)
      .chicaneH(40, 62, 46, 5)
      .road([[38, 46], [42, 46]], 1) // 1-tile bridge B!
      .road([[62, 46], [69, 46]], 2)
      .road([[87, 46], [103, 46]], 1) // 1-tile final victory bridge!
      // Connect NW to SW via 1-tile bridge A
      .road([[26, 24], [26, 34]], 1)
      .road([[40, 28], [26, 28]], 2)
      .safePad(5, 8)
      .safePad(103, 46)
      .gateH(30, 24, 28, 'A')
      .gateV(42, 44, 48, 'B')
      .set(5, 8, 'S')
      .set(40, 28, 'P')
      .set(57, 16, 'P')
      .set(103, 16, 'Q')
      .set(14, 34, 'Q')
      .set(96, 26, '1')
      .set(26, 46, '2')
      .coins([
        [16, 12], [28, 20], [34, 24],
        [64, 26], [72, 6], [80, 26], [88, 6],
        [38, 34], [38, 58], [18, 54], [30, 42],
        [52, 46], [69, 42], [87, 50], [78, 46],
      ])
      .set(103, 46, 'G')
      .build(),
    [
      { type: 'orbit', cx: 26.5, cy: 46.5, radii: [2.6, 5.8, 9.0], angularSpeed: 2.1, orbRadius: 12, style: 'fire', arms: 3 },
      { type: 'orbit', cx: 69.5, cy: 46.5, radii: [3.8], angularSpeed: 2.6, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 87.5, cy: 46.5, radii: [3.8], angularSpeed: -2.6, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'laser', x1: 48.0, y1: 44.0, x2: 48.0, y2: 48.5, period: 1.85, onDuration: 0.85, phase: 0 },
      { type: 'laser', x1: 58.0, y1: 44.0, x2: 58.0, y2: 48.5, period: 1.85, onDuration: 0.85, phase: 0.9 },
      { type: 'laser', x1: 96.0, y1: 44.0, x2: 96.0, y2: 48.5, period: 1.85, onDuration: 0.85, phase: 0.45 },
      ...waveV([16, 28, 36, 64, 76, 88, 96], 4, 30, 6.8, 'orb', 15),
      ...waveV([46, 56, 94], 34, 60, 7.0, 'saw', 14),
    ]
  ),
];

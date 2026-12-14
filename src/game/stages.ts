import type { DynamicObstacle, PatrolObstacle, StageDefinition, WorldId } from './types';

// EXTREME CO-OP GIANT SCROLLING PATH BUILDER (70x42 up to 98x58 tiles, 30 stages!)
// '#' = Deadly surrounding terrain
// '.' = Safe carved road (width 1 = 48px ultra-narrow bridge, width 2 = 96px tight road)
// 'S' = Start Pad (3x3 safe launch zone)
// 'G' = Goal Portal (unlocks after collecting ALL 'C' coins)
// 'C' = Golden Coin
// 'X' = Deadly road hazard / chicane
// '1' / 'A' = Switch A & Gate A
// '2' / 'B' = Switch B & Gate B
// 'P' / 'Q' = Warp Portal pairs
// 'F' = Turbo Speed Road (+32% speed)

class PathMapBuilder {
  readonly cols: number;
  readonly rows: number;
  private cells: string[][];

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.cells = Array.from({ length: rows }, () => Array(cols).fill('#'));
  }

  private writeSafe(c: number, r: number, ch: string) {
    if (c <= 0 || c >= this.cols - 1 || r <= 0 || r >= this.rows - 1) return;
    this.cells[r][c] = ch;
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
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = Math.round(x1 + (x2 - x1) * t);
        const cy = Math.round(y1 + (y2 - y1) * t);
        stamp(cx, cy);
      }
    }
    return this;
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

/** Staggered vertical patrol curtain across horizontal lanes */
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
        ? [
            { x: x + 0.5, y: yTop + 0.5 },
            { x: x + 0.5, y: yBot + 0.5 },
          ]
        : [
            { x: x + 0.5, y: yBot + 0.5 },
            { x: x + 0.5, y: yTop + 0.5 },
          ],
    speed: speed + (idx % 3) * 0.25,
    radius,
    style,
    phase: (idx / Math.max(1, xs.length)) % 1,
  }));
}

/** Staggered horizontal patrol curtain across vertical lanes */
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
        ? [
            { x: xLeft + 0.5, y: y + 0.5 },
            { x: xRight + 0.5, y: y + 0.5 },
          ]
        : [
            { x: xRight + 0.5, y: y + 0.5 },
            { x: xLeft + 0.5, y: y + 0.5 },
          ],
    speed: speed + (idx % 3) * 0.25,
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
  // WORLD 1: EMERALD FOREST (에메랄드 숲) — 70x42 ~ 78x46
  // =========================================================================
  makeStage(
    '1-1',
    'forest',
    1,
    1,
    '깊은 숲 대오솔길',
    '72x42 초대형 5단 굽잇길! 7개의 에너지 구체 웨이브를 뚫고 코인 8개를 모으세요.',
    218,
    38,
    new PathMapBuilder(72, 42)
      .road(
        [
          [5, 6],
          [64, 6],
          [64, 14],
          [10, 14],
          [10, 22],
          [64, 22],
          [64, 30],
          [10, 30],
          [10, 36],
          [64, 36],
        ],
        2
      )
      .safePad(5, 6)
      .safePad(64, 36)
      .set(5, 6, 'S')
      .coins([
        [24, 6],
        [52, 6],
        [38, 14],
        [24, 22],
        [52, 22],
        [38, 30],
        [26, 36],
        [52, 36],
      ])
      .set(64, 36, 'G')
      .build(),
    [
      ...waveV([16, 24, 32, 40, 48, 56, 61], 3, 39, 5.1, 'orb', 15),
      { type: 'patrol', waypoints: [{ x: 10.5, y: 14.5 }, { x: 10.5, y: 36.5 }], speed: 4.5, radius: 14, style: 'slime' },
    ],
    '출발하면 정지 불가! 좁은 2칸 흙길에서 경계에 스치면 즉사하니 미리 방향을 꺾으세요.'
  ),

  makeStage(
    '1-2',
    'forest',
    1,
    2,
    '대각선 햇살 급경사',
    '74x44 연속 대각선 2칸 도로와 교차 구체 장벽! 완벽한 동시 입력이 필요합니다.',
    224,
    40,
    new PathMapBuilder(74, 44)
      .road(
        [
          [5, 7],
          [16, 7],
          [29, 20],
          [42, 7],
          [55, 20],
          [67, 8],
          [67, 24],
          [53, 38],
          [39, 24],
          [25, 38],
          [11, 24],
          [6, 29],
          [6, 38],
          [25, 38],
        ],
        2
      )
      .road([[53, 38], [68, 38]], 2)
      .safePad(5, 7)
      .safePad(68, 38)
      .set(5, 7, 'S')
      .coins([
        [22, 13],
        [36, 13],
        [49, 14],
        [67, 16],
        [60, 31],
        [39, 24],
        [18, 31],
        [12, 38],
      ])
      .set(68, 38, 'G')
      .build(),
    [
      ...waveV([19, 29, 39, 49, 59], 3, 41, 5.3, 'orb', 15),
      ...waveH([14, 29], 9, 69, 5.8, 'slime', 14),
      { type: 'orbit', cx: 29.5, cy: 20.5, radii: [2.4], angularSpeed: 2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 55.5, cy: 20.5, radii: [2.4], angularSpeed: -2.3, orbRadius: 12, style: 'orb', arms: 2 },
    ],
    '두 방향키를 동시에 눌러 45도 대각선 숲길을 빠르게 주파하세요!'
  ),

  makeStage(
    '1-3',
    'forest',
    1,
    3,
    '사방 캠프 대순환',
    '76x44 초대형 다중 루프 & 3연속 회전 로터리! 코인 9개를 놓치지 마세요.',
    230,
    44,
    new PathMapBuilder(76, 44)
      .road([[5, 22], [70, 22]], 2)
      .road([[14, 22], [14, 6], [62, 6], [62, 22]], 2)
      .road([[14, 22], [14, 38], [62, 38], [62, 22]], 2)
      .road([[30, 6], [30, 38]], 2)
      .road([[46, 6], [46, 38]], 2)
      .circle(22, 22, 3.6)
      .circle(38, 22, 3.6)
      .circle(54, 22, 3.6)
      .safePad(5, 22)
      .safePad(70, 22)
      .set(5, 22, 'S')
      .coins([
        [22, 6],
        [38, 6],
        [54, 6],
        [30, 14],
        [46, 30],
        [22, 38],
        [38, 38],
        [54, 38],
        [62, 14],
      ])
      .set(70, 22, 'G')
      .build(),
    [
      ...waveV([18, 26, 34, 42, 50, 58], 3, 41, 5.4, 'orb', 15),
      { type: 'orbit', cx: 22.5, cy: 22.5, radii: [2.2], angularSpeed: 2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 38.5, cy: 22.5, radii: [2.2], angularSpeed: -2.4, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 54.5, cy: 22.5, radii: [2.2], angularSpeed: 2.5, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'patrol', waypoints: [{ x: 14.5, y: 22.5 }, { x: 64.5, y: 22.5 }], speed: 5.5, radius: 14, style: 'slime' },
    ]
  ),

  makeStage(
    '1-4',
    'forest',
    1,
    4,
    '이중 수문장 깊은 숲',
    '76x46 북쪽·남쪽 미로 끝의 A·B 스위치를 모두 눌러 봉인 문을 여세요!',
    235,
    46,
    new PathMapBuilder(76, 46)
      .road([[5, 23], [70, 23]], 2)
      .road([[14, 23], [14, 7], [28, 7], [28, 15], [44, 15], [44, 6], [58, 6], [58, 23]], 2)
      .road([[14, 23], [14, 39], [30, 39], [30, 31], [46, 31], [46, 40], [58, 40], [58, 23]], 2)
      .road([[36, 15], [36, 31]], 2)
      .safePad(5, 23)
      .safePad(70, 23)
      .gateV(62, 21, 25, 'A')
      .gateV(66, 21, 25, 'B')
      .set(5, 23, 'S')
      .set(52, 6, '1')
      .set(52, 40, '2')
      .coins([
        [21, 7],
        [36, 15],
        [58, 13],
        [22, 39],
        [38, 31],
        [58, 33],
        [36, 23],
        [48, 23],
      ])
      .set(70, 23, 'G')
      .build(),
    [
      ...waveV([20, 30, 40, 50, 56], 3, 43, 5.5, 'orb', 15),
      ...waveH([11, 19, 27, 35], 12, 60, 5.8, 'slime', 14),
    ]
  ),

  makeStage(
    '1-5',
    'forest',
    1,
    5,
    '에메랄드 가시 대미궁',
    '78x46 숲의 최종 관문! 좁은 가시 슬라럼과 4개의 회전 가시 로터리!',
    242,
    50,
    new PathMapBuilder(78, 46)
      .road([[5, 6], [72, 6], [72, 40], [6, 40], [6, 23], [72, 23]], 2)
      .road([[22, 6], [22, 40]], 2)
      .road([[40, 6], [40, 40]], 2)
      .road([[58, 6], [58, 40]], 2)
      .circle(22, 23, 4.0)
      .circle(40, 23, 4.0)
      .circle(58, 23, 4.0)
      .circle(40, 6, 3.6)
      .safePad(5, 6)
      .safePad(72, 40)
      .hazards([[14, 6], [31, 6], [49, 6], [65, 6], [14, 40], [31, 40], [49, 40], [65, 40]])
      .set(5, 6, 'S')
      .coins([
        [40, 3],
        [72, 14],
        [22, 14],
        [58, 14],
        [31, 23],
        [49, 23],
        [6, 32],
        [22, 32],
        [58, 32],
        [72, 32],
      ])
      .set(72, 40, 'G')
      .build(),
    [
      { type: 'orbit', cx: 22.5, cy: 23.5, radii: [1.6, 3.0], angularSpeed: 2.2, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 40.5, cy: 23.5, radii: [1.6, 3.0], angularSpeed: -2.3, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 58.5, cy: 23.5, radii: [1.6, 3.0], angularSpeed: 2.2, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 40.5, cy: 6.5, radii: [2.2], angularSpeed: 2.6, orbRadius: 11, style: 'spike', arms: 2 },
      ...waveV([14, 31, 49, 65], 3, 43, 5.7, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 2: GOLDEN DESERT RUINS (황금 사막 유적) — 76x44 ~ 84x48
  // =========================================================================
  makeStage(
    '2-1',
    'desert',
    2,
    1,
    '끝없는 사막 급커브',
    '78x44 8연속 초장거리 급커브 사막 도로와 4중 교차 웨이브!',
    244,
    46,
    new PathMapBuilder(78, 44)
      .road(
        [
          [5, 38],
          [5, 6],
          [16, 6],
          [16, 38],
          [28, 38],
          [28, 6],
          [40, 6],
          [40, 38],
          [52, 38],
          [52, 6],
          [64, 6],
          [64, 38],
          [73, 38],
          [73, 6],
        ],
        2
      )
      .safePad(5, 38)
      .safePad(73, 6)
      .set(5, 38, 'S')
      .coins([
        [10, 6],
        [16, 22],
        [22, 38],
        [28, 22],
        [34, 6],
        [40, 22],
        [46, 38],
        [52, 22],
        [64, 22],
        [73, 22],
      ])
      .set(73, 6, 'G')
      .build(),
    [
      ...waveH([11, 18, 25, 32], 3, 75, 6.4, 'orb', 15),
      ...waveV([22, 46, 69], 3, 41, 5.4, 'scarab', 14),
    ]
  ),

  makeStage(
    '2-2',
    'desert',
    2,
    2,
    '톱날 지옥 협곡',
    '80x44 5층 평행 사막 도로 위를 휩쓰는 10연속 고속 회전 톱날!',
    250,
    46,
    new PathMapBuilder(80, 44)
      .road(
        [
          [5, 6],
          [74, 6],
          [74, 14],
          [8, 14],
          [8, 22],
          [74, 22],
          [74, 30],
          [8, 30],
          [8, 38],
          [74, 38],
        ],
        2
      )
      .safePad(5, 6)
      .safePad(74, 38)
      .set(5, 6, 'S')
      .coins([
        [24, 6],
        [56, 6],
        [40, 14],
        [24, 22],
        [56, 22],
        [40, 30],
        [24, 38],
        [56, 38],
      ])
      .set(74, 38, 'G')
      .build(),
    [
      ...waveV([13, 20, 27, 34, 41, 48, 55, 62, 69], 3, 41, 5.6, 'saw', 16),
      { type: 'patrol', waypoints: [{ x: 10.5, y: 22.5 }, { x: 72.5, y: 22.5 }], speed: 6.5, radius: 14, style: 'scarab' },
    ]
  ),

  makeStage(
    '2-3',
    'desert',
    2,
    3,
    '거대 피라미드 이중 미로',
    '80x46 동서 거대 피라미드 날개와 이중 봉인 신전!',
    254,
    50,
    new PathMapBuilder(80, 46)
      .road([[40, 40], [40, 5]], 2)
      .road([[40, 30], [8, 30], [8, 8], [28, 8], [28, 19], [16, 19], [16, 30]], 2)
      .road([[40, 30], [72, 30], [72, 8], [52, 8], [52, 19], [64, 19], [64, 30]], 2)
      .road([[28, 19], [52, 19]], 2)
      .circle(40, 30, 3.8)
      .safePad(40, 40)
      .safePad(40, 5)
      .gateH(14, 38, 42, 'A')
      .gateH(10, 38, 42, 'B')
      .set(40, 40, 'S')
      .set(16, 19, '1')
      .set(64, 19, '2')
      .coins([
        [8, 19],
        [18, 8],
        [28, 13],
        [72, 19],
        [62, 8],
        [52, 13],
        [34, 19],
        [46, 19],
        [40, 24],
      ])
      .set(40, 5, 'G')
      .build(),
    [
      ...waveV([14, 24, 56, 66], 4, 34, 5.4, 'scarab', 15),
      ...waveH([12, 23, 35], 6, 74, 6.2, 'orb', 15),
      { type: 'orbit', cx: 40.5, cy: 30.5, radii: [1.8, 3.0], angularSpeed: 2.3, orbRadius: 12, style: 'spike', arms: 2 },
    ]
  ),

  makeStage(
    '2-4',
    'desert',
    2,
    4,
    '모래폭풍 초고속 대각선',
    '82x46 연속 가속 대각선 사막 고속도로와 8연속 톱날 장벽!',
    260,
    44,
    new PathMapBuilder(82, 46)
      .road(
        [
          [5, 40],
          [22, 23],
          [37, 38],
          [54, 21],
          [71, 38],
          [76, 33],
          [76, 8],
          [60, 8],
          [44, 24],
          [28, 8],
          [12, 24],
          [6, 18],
          [6, 8],
        ],
        2
      )
      .road([[11, 34], [18, 27]], 2, 'F')
      .road([[42, 33], [49, 26]], 2, 'F')
      .road([[52, 16], [46, 22]], 2, 'F')
      .road([[22, 14], [16, 20]], 2, 'F')
      .safePad(5, 40)
      .safePad(6, 8)
      .set(5, 40, 'S')
      .coins([
        [22, 23],
        [37, 38],
        [54, 21],
        [71, 38],
        [76, 20],
        [60, 8],
        [44, 24],
        [28, 8],
        [12, 24],
      ])
      .set(6, 8, 'G')
      .build(),
    [
      ...waveV([16, 26, 36, 46, 56, 66], 4, 42, 5.7, 'saw', 15),
      ...waveH([15, 31], 8, 78, 6.4, 'orb', 15),
      { type: 'orbit', cx: 44.5, cy: 24.5, radii: [2.6], angularSpeed: 2.5, orbRadius: 12, style: 'spike', arms: 2 },
    ]
  ),

  makeStage(
    '2-5',
    'desert',
    2,
    5,
    '파라오의 4중 나선 미궁',
    '84x48 4겹으로 감아 들어가는 끝없는 사막 나선 신전!',
    265,
    56,
    new PathMapBuilder(84, 48)
      .road(
        [
          [5, 5],
          [78, 5],
          [78, 42],
          [6, 42],
          [6, 11],
          [71, 11],
          [71, 36],
          [13, 36],
          [13, 17],
          [63, 17],
          [63, 30],
          [22, 30],
          [22, 23],
          [42, 23],
        ],
        2
      )
      .circle(42, 23, 3.6)
      .safePad(5, 5)
      .set(5, 5, 'S')
      .coins([
        [42, 5],
        [78, 24],
        [42, 42],
        [6, 26],
        [42, 11],
        [71, 24],
        [42, 36],
        [13, 26],
        [42, 17],
        [42, 30],
      ])
      .set(42, 23, 'G')
      .build(),
    [
      ...waveV([18, 30, 42, 54, 66], 3, 44, 5.7, 'orb', 15),
      ...waveH([14, 24, 34], 3, 80, 6.3, 'saw', 15),
      { type: 'orbit', cx: 42.5, cy: 23.5, radii: [2.6], angularSpeed: 2.3, orbRadius: 12, style: 'spike', arms: 3 },
    ]
  ),

  // =========================================================================
  // WORLD 3: CRYSTAL ICE CAVERN (수정 얼음 동굴) — 80x46 ~ 88x52
  // =========================================================================
  makeStage(
    '3-1',
    'ice',
    3,
    1,
    '서리 6중 레이저 회랑',
    '82x46 6연속 서리 레이저와 순환 대기 로터리! 타이밍을 완벽히 맞추세요.',
    265,
    46,
    new PathMapBuilder(82, 46)
      .road([[5, 23], [76, 23]], 2)
      .circle(15, 23, 3.2)
      .circle(29, 23, 3.2)
      .circle(43, 23, 3.2)
      .circle(57, 23, 3.2)
      .road([[15, 23], [15, 8], [57, 8], [57, 23]], 2)
      .road([[29, 23], [29, 38], [69, 38], [69, 23]], 2)
      .safePad(5, 23)
      .safePad(76, 23)
      .set(5, 23, 'S')
      .coins([
        [15, 20],
        [29, 8],
        [43, 8],
        [43, 26],
        [57, 20],
        [43, 38],
        [57, 38],
        [69, 30],
      ])
      .set(76, 23, 'G')
      .build(),
    [
      { type: 'laser', x1: 22.0, y1: 21.0, x2: 22.0, y2: 25.5, period: 2.2, onDuration: 0.95, phase: 0 },
      { type: 'laser', x1: 36.0, y1: 21.0, x2: 36.0, y2: 25.5, period: 2.2, onDuration: 0.95, phase: 0.55 },
      { type: 'laser', x1: 50.0, y1: 21.0, x2: 50.0, y2: 25.5, period: 2.2, onDuration: 0.95, phase: 1.1 },
      { type: 'laser', x1: 64.0, y1: 21.0, x2: 64.0, y2: 25.5, period: 2.2, onDuration: 0.95, phase: 1.65 },
      { type: 'laser', x1: 36.0, y1: 6.0, x2: 36.0, y2: 10.5, period: 2.1, onDuration: 0.95, phase: 0.3 },
      { type: 'laser', x1: 50.0, y1: 36.0, x2: 50.0, y2: 40.5, period: 2.1, onDuration: 0.95, phase: 1.3 },
      ...waveV([22, 36, 50, 63], 4, 42, 5.6, 'orb', 15),
    ]
  ),

  makeStage(
    '3-2',
    'ice',
    3,
    2,
    '빙하 1칸 외나무 협곡',
    '82x46 곳곳에 1칸 초정밀 얼음 다리가 등장합니다! 숨 막히는 정밀 조종!',
    268,
    48,
    new PathMapBuilder(82, 46)
      .road([[5, 7], [24, 7]], 2)
      .road([[24, 7], [36, 7]], 1) // 1-tile ice bridge!
      .road([[36, 7], [46, 7], [46, 19], [14, 19], [14, 31]], 2)
      .road([[14, 31], [28, 31]], 1) // 1-tile bridge!
      .road([[28, 31], [58, 31], [58, 12], [72, 12], [72, 26]], 2)
      .road([[72, 26], [72, 39]], 1) // 1-tile vertical bridge!
      .road([[72, 39], [42, 39]], 2)
      .safePad(5, 7)
      .safePad(42, 39)
      .set(5, 7, 'S')
      .coins([
        [30, 7],
        [46, 13],
        [28, 19],
        [21, 31],
        [44, 31],
        [58, 21],
        [66, 12],
        [72, 32],
        [56, 39],
      ])
      .set(42, 39, 'G')
      .build(),
    [
      ...waveV([18, 30, 42, 52, 65], 3, 43, 5.7, 'orb', 14),
      ...waveH([13, 25, 35], 8, 76, 6.2, 'drone', 14),
    ],
    '1칸짜리 좁은 얼음 다리가 등장합니다! 흔들리지 말고 일직선으로 통과하세요!'
  ),

  makeStage(
    '3-3',
    'ice',
    3,
    3,
    '수정 5연속 역회전 로터리',
    '86x46 5개의 수정 로터리 + 이중 역회전 링! 코인 10개를 전부 쟁취하세요!',
    274,
    48,
    new PathMapBuilder(86, 46)
      .road([[5, 23], [80, 23]], 2)
      .circle(16, 23, 5.2)
      .circle(30, 23, 5.2)
      .circle(44, 23, 5.2)
      .circle(58, 23, 5.2)
      .circle(72, 23, 5.2)
      .safePad(5, 23)
      .safePad(80, 23)
      .set(5, 23, 'S')
      .coins([
        [16, 19], [16, 27],
        [30, 19], [30, 27],
        [44, 19], [44, 27],
        [58, 19], [58, 27],
        [72, 19], [72, 27],
      ])
      .set(80, 23, 'G')
      .build(),
    [
      { type: 'orbit', cx: 16.5, cy: 23.5, radii: [1.5, 2.9, 4.3], angularSpeed: 2.1, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 30.5, cy: 23.5, radii: [1.5, 2.9, 4.3], angularSpeed: -2.2, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 44.5, cy: 23.5, radii: [1.5, 2.9], angularSpeed: 2.4, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 44.5, cy: 23.5, radii: [4.3], angularSpeed: -2.0, orbRadius: 12, style: 'orb', arms: 3 },
      { type: 'orbit', cx: 58.5, cy: 23.5, radii: [1.5, 2.9, 4.3], angularSpeed: -2.3, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 72.5, cy: 23.5, radii: [1.5, 2.9, 4.3], angularSpeed: 2.4, orbRadius: 12, style: 'ice', arms: 2 },
    ]
  ),

  makeStage(
    '3-4',
    'ice',
    3,
    4,
    '설원 초고속 격자망',
    '84x48 4x3 설원 대격자 고속도로와 전방위 드론+레이저 봉쇄망!',
    278,
    52,
    new PathMapBuilder(84, 48)
      .road([[6, 6], [77, 6], [77, 42], [6, 42], [6, 6]], 2)
      .road([[6, 18], [77, 18]], 2)
      .road([[6, 30], [77, 30]], 2)
      .road([[20, 6], [20, 42]], 2)
      .road([[35, 6], [35, 42]], 2)
      .road([[50, 6], [50, 42]], 2)
      .road([[64, 6], [64, 42]], 2)
      .safePad(6, 6)
      .safePad(77, 42)
      .set(6, 6, 'S')
      .coins([
        [28, 6], [57, 6],
        [13, 18], [42, 18], [70, 18],
        [28, 30], [57, 30],
        [13, 42], [42, 42], [64, 36],
      ])
      .set(77, 42, 'G')
      .build(),
    [
      ...waveV([20, 35, 50, 64], 6, 42, 6.0, 'drone', 14),
      ...waveH([18, 30], 6, 77, 6.6, 'orb', 15),
      { type: 'laser', x1: 13.0, y1: 4.5, x2: 13.0, y2: 8.5, period: 2.2, onDuration: 0.95, phase: 0 },
      { type: 'laser', x1: 42.0, y1: 4.5, x2: 42.0, y2: 8.5, period: 2.2, onDuration: 0.95, phase: 0.8 },
      { type: 'laser', x1: 70.0, y1: 4.5, x2: 70.0, y2: 8.5, period: 2.2, onDuration: 0.95, phase: 1.5 },
      { type: 'laser', x1: 28.0, y1: 40.5, x2: 28.0, y2: 44.5, period: 2.2, onDuration: 0.95, phase: 0.4 },
      { type: 'laser', x1: 57.0, y1: 40.5, x2: 57.0, y2: 44.5, period: 2.2, onDuration: 0.95, phase: 1.3 },
    ]
  ),

  makeStage(
    '3-5',
    'ice',
    3,
    5,
    '절대영도 대장정',
    '88x52 1칸 빙하 다리 + 이중 스위치 + 3연속 로터리 + 5중 레이저!',
    284,
    58,
    new PathMapBuilder(88, 52)
      .road([[5, 10], [32, 10], [46, 24], [81, 24]], 2)
      .road([[32, 10], [68, 10], [68, 24]], 2)
      .road([[14, 10], [14, 42], [60, 42], [60, 24]], 2)
      .road([[38, 42], [48, 42]], 1) // 1-tile ice bridge on south loop!
      .circle(26, 42, 4.4)
      .circle(46, 24, 4.0)
      .circle(58, 10, 3.8)
      .safePad(5, 10)
      .safePad(81, 24)
      .gateV(73, 22, 26, 'A')
      .gateV(77, 22, 26, 'B')
      .set(5, 10, 'S')
      .set(66, 10, '1')
      .set(56, 42, '2')
      .coins([
        [44, 10], [58, 7], [68, 17],
        [14, 26], [26, 39], [26, 45],
        [43, 42], [60, 33], [46, 24], [71, 24],
      ])
      .set(81, 24, 'G')
      .build(),
    [
      { type: 'orbit', cx: 26.5, cy: 42.5, radii: [1.8, 3.3], angularSpeed: 2.3, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 46.5, cy: 24.5, radii: [2.6], angularSpeed: -2.5, orbRadius: 12, style: 'orb', arms: 3 },
      { type: 'orbit', cx: 58.5, cy: 10.5, radii: [2.4], angularSpeed: 2.5, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'laser', x1: 22.0, y1: 8.0, x2: 22.0, y2: 12.5, period: 2.1, onDuration: 0.95, phase: 0 },
      { type: 'laser', x1: 51.0, y1: 8.0, x2: 51.0, y2: 12.5, period: 2.1, onDuration: 0.95, phase: 0.9 },
      { type: 'laser', x1: 64.0, y1: 22.0, x2: 64.0, y2: 26.5, period: 2.1, onDuration: 0.95, phase: 1.5 },
      ...waveV([20, 34, 48, 62], 4, 48, 5.9, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 4: MAGMA VOLCANO FORTRESS (마그마 화산 요새) — 84x48 ~ 92x54
  // =========================================================================
  makeStage(
    '4-1',
    'volcano',
    4,
    1,
    '용암 외나무 절벽교',
    '84x48 용암 바다 위 1~2칸 돌다리! 마그마 웨이브와 톱날 사이를 뚫으세요.',
    282,
    50,
    new PathMapBuilder(84, 48)
      .road([[5, 42], [20, 42], [20, 8], [36, 8], [36, 40], [54, 40], [54, 8], [72, 8], [72, 40], [78, 40]], 2)
      .road([[20, 24], [9, 24], [9, 8], [20, 8]], 2)
      .road([[54, 24], [64, 24], [64, 40], [54, 40]], 2)
      // Narrow 1-tile lava bridges
      .road([[26, 8], [32, 8]], 1)
      .road([[42, 40], [48, 40]], 1)
      .safePad(5, 42)
      .safePad(78, 40)
      .set(5, 42, 'S')
      .coins([
        [9, 16], [29, 8], [36, 24], [45, 40],
        [54, 16], [64, 32], [64, 8], [72, 24], [72, 36],
      ])
      .set(78, 40, 'G')
      .build(),
    [
      ...waveH([14, 21, 28, 35], 6, 78, 6.4, 'magma', 14),
      ...waveV([27, 45, 62], 4, 44, 5.8, 'saw', 15),
    ]
  ),

  makeStage(
    '4-2',
    'volcano',
    4,
    2,
    '화염 바 5중 투기장',
    '88x48 거대 역회전 화염 바가 5연속으로 도는 지옥의 투기장!',
    288,
    52,
    new PathMapBuilder(88, 48)
      .road([[5, 24], [82, 24]], 2)
      .circle(16, 24, 5.4)
      .circle(30, 24, 5.4)
      .circle(44, 24, 5.4)
      .circle(58, 24, 5.4)
      .circle(72, 24, 5.4)
      .safePad(5, 24)
      .safePad(82, 24)
      .set(5, 24, 'S')
      .coins([
        [16, 20], [16, 28],
        [30, 20], [30, 28],
        [44, 20], [44, 28],
        [58, 20], [58, 28],
        [72, 20], [72, 28],
      ])
      .set(82, 24, 'G')
      .build(),
    [
      { type: 'orbit', cx: 16.5, cy: 24.5, radii: [1.4, 2.7, 4.0, 5.0], angularSpeed: 1.8, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 30.5, cy: 24.5, radii: [1.4, 2.7, 4.0, 5.0], angularSpeed: -1.9, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 44.5, cy: 24.5, radii: [1.5, 3.0], angularSpeed: 2.2, orbRadius: 12, style: 'fire', arms: 3 },
      { type: 'orbit', cx: 44.5, cy: 24.5, radii: [4.6], angularSpeed: -1.9, orbRadius: 12, style: 'fire', arms: 3 },
      { type: 'orbit', cx: 58.5, cy: 24.5, radii: [1.4, 2.7, 4.0, 5.0], angularSpeed: -2.0, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 72.5, cy: 24.5, radii: [1.4, 2.7, 4.0, 5.0], angularSpeed: 2.1, orbRadius: 12, style: 'fire', arms: 2 },
    ]
  ),

  makeStage(
    '4-3',
    'volcano',
    4,
    3,
    '이중 방화벽 대요새',
    '86x50 6중 레이저 방화벽과 이중 스위치! 최악의 화산 요새를 탈출하세요!',
    292,
    54,
    new PathMapBuilder(86, 50)
      .road([[5, 25], [80, 25]], 2)
      .road([[14, 25], [14, 7], [64, 7], [64, 25]], 2)
      .road([[14, 25], [14, 43], [64, 43], [64, 25]], 2)
      .road([[39, 7], [39, 43]], 2)
      .circle(39, 25, 4.2)
      .safePad(5, 25)
      .safePad(80, 25)
      .gateV(69, 23, 27, 'A')
      .gateV(74, 23, 27, 'B')
      .set(5, 25, 'S')
      .set(39, 7, '1')
      .set(39, 43, '2')
      .coins([
        [26, 7], [52, 7], [39, 15], [39, 35],
        [26, 43], [52, 43], [64, 15], [64, 35], [26, 25], [52, 25],
      ])
      .set(80, 25, 'G')
      .build(),
    [
      { type: 'laser', x1: 22.0, y1: 5.0, x2: 22.0, y2: 9.5, period: 2.0, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 32.0, y1: 5.0, x2: 32.0, y2: 9.5, period: 2.0, onDuration: 0.9, phase: 0.7 },
      { type: 'laser', x1: 48.0, y1: 5.0, x2: 48.0, y2: 9.5, period: 2.0, onDuration: 0.9, phase: 1.4 },
      { type: 'laser', x1: 22.0, y1: 41.0, x2: 22.0, y2: 45.5, period: 2.0, onDuration: 0.9, phase: 0.4 },
      { type: 'laser', x1: 32.0, y1: 41.0, x2: 32.0, y2: 45.5, period: 2.0, onDuration: 0.9, phase: 1.1 },
      { type: 'laser', x1: 48.0, y1: 41.0, x2: 48.0, y2: 45.5, period: 2.0, onDuration: 0.9, phase: 1.8 },
      { type: 'orbit', cx: 39.5, cy: 25.5, radii: [1.8, 3.1], angularSpeed: 2.3, orbRadius: 12, style: 'fire', arms: 2 },
      ...waveV([20, 56], 4, 46, 6.0, 'saw', 15),
    ]
  ),

  makeStage(
    '4-4',
    'volcano',
    4,
    4,
    '용광로 초음속 톱날 트랙',
    '88x48 5층 가속 고속도로 위 11연속 고속 톱날 군단!',
    296,
    48,
    new PathMapBuilder(88, 48)
      .road(
        [
          [5, 6],
          [82, 6],
          [82, 15],
          [8, 15],
          [8, 24],
          [82, 24],
          [82, 33],
          [8, 33],
          [8, 42],
          [82, 42],
        ],
        2
      )
      .road([[18, 6], [36, 6]], 2, 'F')
      .road([[62, 15], [40, 15]], 2, 'F')
      .road([[22, 24], [46, 24]], 2, 'F')
      .road([[62, 33], [36, 33]], 2, 'F')
      .road([[24, 42], [54, 42]], 2, 'F')
      .safePad(5, 6)
      .safePad(82, 42)
      .set(5, 6, 'S')
      .coins([
        [28, 6], [64, 6], [46, 15], [28, 24], [64, 24],
        [46, 33], [28, 42], [64, 42],
      ])
      .set(82, 42, 'G')
      .build(),
    [
      ...waveV([14, 21, 28, 35, 42, 49, 56, 63, 70, 77], 3, 45, 6.3, 'saw', 15),
      ...waveH([19, 37], 6, 84, 6.8, 'magma', 14),
    ]
  ),

  makeStage(
    '4-5',
    'volcano',
    4,
    5,
    '화산 심장부 대폭발',
    '92x54 3중 동심원 화산 요새와 4갈래 초대형 화염 분화구!',
    304,
    60,
    new PathMapBuilder(92, 54)
      .road([[6, 6], [85, 6], [85, 47], [6, 47], [6, 6]], 2)
      .road([[18, 14], [73, 14], [73, 39], [18, 39], [18, 14]], 2)
      .road([[6, 27], [85, 27]], 2)
      .road([[46, 6], [46, 47]], 2)
      .circle(46, 27, 7.2)
      .safePad(6, 6)
      .safePad(85, 47)
      .set(6, 6, 'S')
      .coins([
        [46, 6], [85, 16], [85, 38], [46, 47], [6, 38],
        [30, 14], [62, 14], [30, 39], [62, 39],
        [41, 22], [51, 32],
      ])
      .set(85, 47, 'G')
      .build(),
    [
      { type: 'orbit', cx: 46.5, cy: 27.5, radii: [1.6, 3.0, 4.4, 5.8], angularSpeed: 1.65, orbRadius: 12, style: 'fire', arms: 4 },
      ...waveV([18, 32, 60, 73], 3, 50, 6.2, 'magma', 15),
      ...waveH([14, 21, 33, 39], 3, 88, 6.6, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 5: STARLIGHT SPACE STATION (별빛 우주 정거장) — 88x52 ~ 96x56
  // =========================================================================
  makeStage(
    '5-1',
    'space',
    5,
    1,
    '워프 성간 대미궁',
    '88x52 4개의 거대 우주 구역을 워프 포탈로 돌파하세요!',
    296,
    52,
    new PathMapBuilder(88, 52)
      .road([[5, 7], [38, 7], [38, 21], [12, 21], [12, 14], [30, 14]], 2)
      .road([[48, 7], [82, 7], [82, 21], [52, 21], [52, 14], [72, 14]], 2)
      .road([[6, 31], [38, 31], [38, 45], [10, 45], [10, 38], [30, 38]], 2)
      .road([[48, 31], [82, 31], [82, 45], [52, 45], [52, 38], [72, 38]], 2)
      .road([[38, 45], [52, 45]], 1) // 1-tile spacewalk bridge!
      .safePad(5, 7)
      .safePad(82, 45)
      .gateV(45, 43, 47, 'A')
      .set(5, 7, 'S')
      .set(14, 21, 'P')
      .set(50, 7, 'P')
      .set(82, 20, 'Q')
      .set(8, 31, 'Q')
      .set(12, 45, '1')
      .coins([
        [22, 7], [38, 14], [66, 7], [66, 21],
        [22, 31], [32, 45], [66, 31], [66, 45], [45, 45], [72, 38],
      ])
      .set(82, 45, 'G')
      .build(),
    [
      ...waveV([18, 28, 58, 72], 4, 24, 5.8, 'orb', 14),
      ...waveV([18, 28, 58, 72], 28, 48, 6.0, 'drone', 14),
      { type: 'orbit', cx: 66.5, cy: 38.5, radii: [2.6, 4.4], angularSpeed: 2.3, orbRadius: 12, style: 'plasma', arms: 2 },
    ]
  ),

  makeStage(
    '5-2',
    'space',
    5,
    2,
    '이중 초거대 궤도 링',
    '90x52 3중 동심원 쌍둥이 우주 정거장과 역회전 플라즈마!',
    302,
    54,
    new PathMapBuilder(90, 52)
      .road([[6, 7], [40, 7], [40, 45], [6, 45], [6, 7]], 2)
      .road([[14, 15], [32, 15], [32, 37], [14, 37], [14, 15]], 2)
      .road([[6, 26], [40, 26]], 2)
      .road([[50, 7], [84, 7], [84, 45], [50, 45], [50, 7]], 2)
      .road([[58, 15], [76, 15], [76, 37], [58, 37], [58, 15]], 2)
      .road([[50, 26], [84, 26]], 2)
      .safePad(6, 7)
      .safePad(84, 45)
      .set(6, 7, 'S')
      .set(40, 26, 'P')
      .set(50, 26, 'P')
      .coins([
        [23, 7], [23, 45], [23, 15], [23, 37], [6, 26],
        [67, 7], [67, 45], [67, 15], [67, 37], [84, 26],
      ])
      .set(84, 45, 'G')
      .build(),
    [
      { type: 'orbit', cx: 23.5, cy: 26.5, radii: [3.2, 6.2, 9.5, 13.0, 16.5], angularSpeed: 1.45, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 67.5, cy: 26.5, radii: [3.2, 6.2, 9.5, 13.0, 16.5], angularSpeed: -1.45, orbRadius: 12, style: 'plasma', arms: 2 },
      ...waveH([15, 37], 6, 84, 6.6, 'orb', 14),
    ]
  ),

  makeStage(
    '5-3',
    'space',
    5,
    3,
    '8중 보안 레이저 요새',
    '90x52 8개의 초고속 펄스 레이저와 순찰 드론을 돌파하세요!',
    308,
    56,
    new PathMapBuilder(90, 52)
      .road([[5, 9], [84, 9], [84, 43], [8, 43], [8, 26], [74, 26], [74, 9]], 2)
      .circle(16, 9, 3.2)
      .circle(40, 9, 3.2)
      .circle(64, 9, 3.2)
      .circle(52, 26, 3.2)
      .circle(26, 26, 3.2)
      .circle(44, 43, 3.2)
      .safePad(5, 9)
      .safePad(84, 43)
      .gateH(31, 82, 86, 'A')
      .gateH(37, 82, 86, 'B')
      .set(5, 9, 'S')
      .set(12, 26, '1')
      .set(12, 43, '2')
      .coins([
        [28, 9], [52, 9], [84, 18], [62, 26], [38, 26],
        [20, 26], [62, 43], [32, 43], [74, 18], [8, 35],
      ])
      .set(84, 43, 'G')
      .build(),
    [
      { type: 'laser', x1: 24.0, y1: 7.0, x2: 24.0, y2: 11.5, period: 2.0, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 48.0, y1: 7.0, x2: 48.0, y2: 11.5, period: 2.0, onDuration: 0.9, phase: 0.5 },
      { type: 'laser', x1: 70.0, y1: 7.0, x2: 70.0, y2: 11.5, period: 2.0, onDuration: 0.9, phase: 1.0 },
      { type: 'laser', x1: 60.0, y1: 24.0, x2: 60.0, y2: 28.5, period: 2.0, onDuration: 0.9, phase: 1.5 },
      { type: 'laser', x1: 38.0, y1: 24.0, x2: 38.0, y2: 28.5, period: 2.0, onDuration: 0.9, phase: 0.25 },
      { type: 'laser', x1: 20.0, y1: 24.0, x2: 20.0, y2: 28.5, period: 2.0, onDuration: 0.9, phase: 0.75 },
      { type: 'laser', x1: 32.0, y1: 41.0, x2: 32.0, y2: 45.5, period: 2.0, onDuration: 0.9, phase: 1.25 },
      { type: 'laser', x1: 58.0, y1: 41.0, x2: 58.0, y2: 45.5, period: 2.0, onDuration: 0.9, phase: 1.75 },
      ...waveV([30, 54, 78], 13, 47, 6.2, 'drone', 14),
    ]
  ),

  makeStage(
    '5-4',
    'space',
    5,
    4,
    '성간 대각선 하이퍼웨이',
    '92x52 초광속 대각선 우주 활주로와 10중 교차 웨이브!',
    312,
    50,
    new PathMapBuilder(92, 52)
      .road([[5, 45], [27, 23], [45, 41], [67, 19], [85, 37], [85, 9]], 2)
      .road([[8, 11], [28, 31], [48, 11], [68, 31], [84, 15]], 2)
      .road([[12, 38], [22, 28]], 2, 'F')
      .road([[52, 34], [62, 24]], 2, 'F')
      .road([[34, 25], [44, 15]], 2, 'F')
      .safePad(5, 45)
      .safePad(85, 9)
      .set(5, 45, 'S')
      .set(84, 35, 'P')
      .set(10, 13, 'P')
      .coins([
        [27, 23], [45, 41], [67, 19], [85, 24],
        [28, 31], [48, 11], [68, 31], [58, 21], [38, 21], [76, 23],
      ])
      .set(85, 9, 'G')
      .build(),
    [
      ...waveV([18, 28, 38, 48, 58, 68, 78], 5, 47, 6.4, 'saw', 15),
      ...waveH([18, 34], 8, 86, 6.8, 'orb', 15),
      { type: 'orbit', cx: 48.5, cy: 26.5, radii: [3.0, 5.2], angularSpeed: 2.2, orbRadius: 12, style: 'plasma', arms: 2 },
    ]
  ),

  makeStage(
    '5-5',
    'space',
    5,
    5,
    '은하계 최종 요새',
    '94x56 초대형 은하 정거장! 모든 기믹과 12개의 별 코인을 정복하세요!',
    320,
    66,
    new PathMapBuilder(94, 56)
      .road([[5, 7], [42, 7], [42, 28], [7, 28], [7, 48], [42, 48]], 2)
      .road([[52, 7], [88, 7], [88, 28], [52, 28], [52, 48], [88, 48]], 2)
      .road([[42, 28], [52, 28]], 1) // 1-tile bridge A!
      .road([[42, 48], [52, 48]], 1) // 1-tile bridge B!
      .circle(24, 28, 4.8)
      .circle(70, 28, 4.8)
      .circle(24, 48, 4.0)
      .circle(70, 7, 4.0)
      .safePad(5, 7)
      .safePad(88, 48)
      .gateV(47, 26, 30, 'A')
      .gateV(47, 46, 50, 'B')
      .set(5, 7, 'S')
      .set(42, 16, 'P')
      .set(54, 7, 'P')
      .set(86, 7, '1')
      .set(11, 48, '2')
      .coins([
        [24, 7], [24, 24], [7, 38], [24, 45], [34, 48],
        [70, 4], [88, 17], [70, 24], [70, 32], [58, 48], [76, 48], [42, 20],
      ])
      .set(88, 48, 'G')
      .build(),
    [
      { type: 'orbit', cx: 24.5, cy: 28.5, radii: [1.7, 3.3], angularSpeed: 2.4, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 70.5, cy: 28.5, radii: [1.7, 3.3, 4.6], angularSpeed: -2.2, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 70.5, cy: 7.5, radii: [2.6], angularSpeed: 2.6, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 24.5, cy: 48.5, radii: [2.6], angularSpeed: -2.5, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'laser', x1: 15.0, y1: 46.0, x2: 15.0, y2: 50.5, period: 2.0, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 62.0, y1: 46.0, x2: 62.0, y2: 50.5, period: 2.0, onDuration: 0.9, phase: 1.0 },
      ...waveV([16, 33, 60, 78], 4, 52, 6.4, 'orb', 15),
    ]
  ),

  // =========================================================================
  // WORLD 6: CRIMSON NIGHTMARE (극악의 시련) — 90x52 ~ 98x58 (EXTREME HELL!)
  // =========================================================================
  makeStage(
    '6-1',
    'hell',
    6,
    1,
    '극악의 1칸 외나무다리',
    '90x52 전 구간의 절반이 1칸 초정밀 통로! 미세한 흔들림이 곧 사망입니다.',
    315,
    56,
    new PathMapBuilder(90, 52)
      .road([[5, 8], [28, 8]], 1)
      .road([[28, 8], [28, 24]], 1)
      .road([[28, 24], [58, 24]], 1)
      .road([[58, 24], [58, 10]], 1)
      .road([[58, 10], [82, 10]], 1)
      .road([[82, 10], [82, 42]], 1)
      .road([[82, 42], [14, 42]], 1)
      .road([[14, 42], [14, 28], [28, 28], [28, 24]], 1)
      // Safe 3x3 turn pads at key corners so 8-way pivots are fair yet thrilling
      .safePad(5, 8)
      .safePad(28, 8)
      .safePad(28, 24)
      .safePad(58, 24)
      .safePad(58, 10)
      .safePad(82, 10)
      .safePad(82, 42)
      .safePad(14, 42)
      .safePad(48, 42)
      .set(5, 8, 'S')
      .coins([
        [18, 8], [28, 16], [43, 24], [58, 17],
        [70, 10], [82, 26], [64, 42], [32, 42], [14, 35], [48, 42],
      ])
      .set(48, 42, 'G')
      .build(),
    [
      ...waveV([18, 36, 48, 66, 75], 4, 48, 6.2, 'orb', 14),
      ...waveH([16, 33], 8, 86, 6.6, 'saw', 14),
    ],
    '🔥 극악의 시련: 1칸 초정밀 외나무다리! 모서리 3x3 패드에서 침착하게 꺾으세요!'
  ),

  makeStage(
    '6-2',
    'hell',
    6,
    2,
    '칼날 톱날 폭풍',
    '92x52 6층 초장거리 2칸 도로 위를 휩쓰는 14연속 고속 톱날 폭풍!',
    322,
    56,
    new PathMapBuilder(92, 52)
      .road(
        [
          [5, 6],
          [86, 6],
          [86, 14],
          [8, 14],
          [8, 22],
          [86, 22],
          [86, 30],
          [8, 30],
          [8, 38],
          [86, 38],
          [86, 46],
          [8, 46],
        ],
        2
      )
      .road([[20, 6], [42, 6]], 2, 'F')
      .road([[66, 22], [44, 22]], 2, 'F')
      .road([[24, 38], [52, 38]], 2, 'F')
      .safePad(5, 6)
      .safePad(8, 46)
      .set(5, 6, 'S')
      .coins([
        [30, 6], [68, 6], [48, 14], [30, 22], [68, 22],
        [48, 30], [30, 38], [68, 38], [48, 46], [24, 46],
      ])
      .set(8, 46, 'G')
      .build(),
    [
      ...waveV([14, 20, 26, 32, 38, 44, 50, 56, 62, 68, 74, 80], 3, 49, 6.8, 'saw', 15),
      ...waveH([18, 34], 6, 88, 7.2, 'magma', 14),
    ]
  ),

  makeStage(
    '6-3',
    'hell',
    6,
    3,
    '역회전 지옥 로터리',
    '94x54 6개의 이중 역회전 화염/플라즈마 로터리와 1칸 연결 다리!',
    330,
    60,
    new PathMapBuilder(94, 54)
      .road([[5, 27], [88, 27]], 1)
      .circle(16, 27, 5.4)
      .circle(30, 27, 5.4)
      .circle(44, 27, 5.4)
      .circle(58, 27, 5.4)
      .circle(72, 27, 5.4)
      .circle(84, 27, 4.4)
      .safePad(5, 27)
      .safePad(88, 27)
      .set(5, 27, 'S')
      .coins([
        [16, 23], [16, 31],
        [30, 23], [30, 31],
        [44, 23], [44, 31],
        [58, 23], [58, 31],
        [72, 23], [72, 31],
        [84, 24], [84, 30],
      ])
      .set(88, 27, 'G')
      .build(),
    [
      { type: 'orbit', cx: 16.5, cy: 27.5, radii: [1.6, 3.0], angularSpeed: 2.3, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 16.5, cy: 27.5, radii: [4.6], angularSpeed: -2.0, orbRadius: 12, style: 'orb', arms: 3 },
      { type: 'orbit', cx: 30.5, cy: 27.5, radii: [1.6, 3.0], angularSpeed: -2.4, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 30.5, cy: 27.5, radii: [4.6], angularSpeed: 2.1, orbRadius: 12, style: 'fire', arms: 3 },
      { type: 'orbit', cx: 44.5, cy: 27.5, radii: [1.6, 3.0], angularSpeed: 2.5, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'orbit', cx: 44.5, cy: 27.5, radii: [4.6], angularSpeed: -2.2, orbRadius: 12, style: 'plasma', arms: 3 },
      { type: 'orbit', cx: 58.5, cy: 27.5, radii: [1.6, 3.0], angularSpeed: -2.5, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 58.5, cy: 27.5, radii: [4.6], angularSpeed: 2.2, orbRadius: 12, style: 'orb', arms: 3 },
      { type: 'orbit', cx: 72.5, cy: 27.5, radii: [1.6, 3.0], angularSpeed: 2.6, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 72.5, cy: 27.5, radii: [4.6], angularSpeed: -2.3, orbRadius: 12, style: 'fire', arms: 3 },
      { type: 'orbit', cx: 84.5, cy: 27.5, radii: [2.2, 3.6], angularSpeed: 2.6, orbRadius: 11, style: 'spike', arms: 2 },
    ]
  ),

  makeStage(
    '6-4',
    'hell',
    6,
    4,
    '초광속 대각선 지옥로',
    '96x56 가속 타일 + 1칸 대각선 + 10중 펄스 레이저 + 워프!',
    338,
    60,
    new PathMapBuilder(96, 56)
      .road([[5, 49], [28, 26], [48, 46], [70, 24], [89, 43], [89, 9]], 2)
      .road([[8, 10], [30, 32], [52, 10], [74, 32], [89, 17]], 2)
      .road([[14, 40], [23, 31]], 2, 'F')
      .road([[54, 40], [64, 30]], 2, 'F')
      .road([[36, 26], [46, 16]], 2, 'F')
      .safePad(5, 49)
      .safePad(89, 9)
      .set(5, 49, 'S')
      .set(88, 40, 'P')
      .set(10, 12, 'P')
      .coins([
        [28, 26], [48, 46], [70, 24], [89, 28],
        [30, 32], [52, 10], [74, 32], [62, 20],
        [40, 22], [80, 26], [19, 35], [59, 35],
      ])
      .set(89, 9, 'G')
      .build(),
    [
      ...waveV([16, 25, 34, 43, 52, 61, 70, 79], 4, 52, 6.9, 'saw', 15),
      ...waveH([16, 28, 40], 8, 90, 7.2, 'orb', 15),
      { type: 'orbit', cx: 48.5, cy: 28.5, radii: [3.2, 5.6], angularSpeed: 2.4, orbRadius: 12, style: 'fire', arms: 3 },
    ]
  ),

  makeStage(
    '6-5',
    'hell',
    6,
    5,
    '절대자의 최종 미궁',
    '98x58 최강 최대 규모! 14개의 코인, 1칸 다리, 이중 스위치, 이중 워프, 역회전 지옥!',
    348,
    78,
    new PathMapBuilder(98, 58)
      // NW Sector
      .road([[5, 7], [42, 7], [42, 25], [8, 25], [8, 16], [34, 16]], 2)
      // NE Sector
      .road([[54, 7], [92, 7], [92, 25], [56, 25], [56, 16], [84, 16]], 2)
      // SW Sector
      .road([[8, 34], [42, 34], [42, 51], [8, 51], [8, 42], [34, 42]], 2)
      // SE Sector
      .road([[54, 34], [92, 34], [92, 51], [54, 51], [54, 42], [84, 42]], 2)
      // 1-tile extreme connecting bridges
      .road([[42, 25], [56, 25]], 1)
      .road([[42, 51], [54, 51]], 1)
      .road([[42, 34], [54, 34]], 1)
      .circle(25, 25, 4.4)
      .circle(74, 25, 4.4)
      .circle(25, 51, 4.0)
      .circle(74, 34, 4.4)
      .safePad(5, 7)
      .safePad(92, 51)
      .gateV(48, 23, 27, 'A')
      .gateV(48, 49, 53, 'B')
      .gateV(48, 32, 36, 'B')
      .set(5, 7, 'S')
      .set(10, 25, 'P')
      .set(56, 7, 'P')
      .set(90, 25, 'Q')
      .set(10, 34, 'Q')
      .set(90, 7, '1')
      .set(10, 51, '2')
      .coins([
        [24, 7], [30, 16], [25, 22], [74, 7], [84, 16], [74, 22],
        [48, 25], [24, 34], [34, 42], [25, 48],
        [74, 31], [74, 38], [64, 51], [84, 42],
      ])
      .set(92, 51, 'G')
      .build(),
    [
      { type: 'orbit', cx: 25.5, cy: 25.5, radii: [1.7, 3.2], angularSpeed: 2.5, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 74.5, cy: 25.5, radii: [1.7, 3.2], angularSpeed: -2.5, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 25.5, cy: 51.5, radii: [2.5], angularSpeed: 2.6, orbRadius: 12, style: 'spike', arms: 3 },
      { type: 'orbit', cx: 74.5, cy: 34.5, radii: [1.7, 3.2], angularSpeed: 2.6, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'laser', x1: 18.0, y1: 5.0, x2: 18.0, y2: 9.5, period: 1.9, onDuration: 0.9, phase: 0 },
      { type: 'laser', x1: 68.0, y1: 5.0, x2: 68.0, y2: 9.5, period: 1.9, onDuration: 0.9, phase: 0.6 },
      { type: 'laser', x1: 18.0, y1: 32.0, x2: 18.0, y2: 36.5, period: 1.9, onDuration: 0.9, phase: 1.2 },
      { type: 'laser', x1: 64.0, y1: 49.0, x2: 64.0, y2: 53.5, period: 1.9, onDuration: 0.9, phase: 0.3 },
      ...waveV([16, 32, 62, 82], 4, 54, 6.8, 'orb', 15),
      ...waveH([16, 42], 6, 94, 7.2, 'saw', 14),
    ]
  ),
];

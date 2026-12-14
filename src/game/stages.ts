import type { DynamicObstacle, StageDefinition, WorldId } from './types';

// Large, challenging path-carved scrolling map builder (56x34 up to 74x46 tiles!)
// '#' = Deadly surrounding terrain
// '.' = Safe carved path
// 'S' = Start Pad
// 'G' = Goal Portal (unlocks after collecting all 'C' coins)
// 'C' = Golden Coin
// 'X' = Static road hazard
// '1' / 'A' = Switch A & Gate A
// '2' / 'B' = Switch B & Gate B
// 'P' / 'Q' = Warp Portal pairs
// 'F' = Turbo Speed Road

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
  // WORLD 1: EMERALD FOREST (에메랄드 숲) — 56x34 ~ 64x38
  // =========================================================================
  makeStage(
    '1-1',
    'forest',
    1,
    1,
    '깊은 숲 오솔길',
    '길게 구부러진 숲속 흙길! 풀밭에 닿으면 즉시 탈락입니다.',
    190,
    28,
    new PathMapBuilder(58, 34)
      .road(
        [
          [5, 6],
          [50, 6],
          [50, 14],
          [10, 14],
          [10, 22],
          [50, 22],
          [50, 28],
          [14, 28],
        ],
        3
      )
      .set(5, 6, 'S')
      .coins([
        [24, 6],
        [44, 6],
        [30, 14],
        [24, 22],
        [44, 22],
        [28, 28],
      ])
      .set(14, 28, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 18.5, y: 3.5 }, { x: 18.5, y: 31.5 }], speed: 4.1, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 29.5, y: 31.5 }, { x: 29.5, y: 3.5 }], speed: 4.3, radius: 15, style: 'orb', phase: 0.25 },
      { type: 'patrol', waypoints: [{ x: 40.5, y: 3.5 }, { x: 40.5, y: 31.5 }], speed: 4.4, radius: 15, style: 'orb', phase: 0.5 },
      { type: 'patrol', waypoints: [{ x: 50.5, y: 9.5 }, { x: 50.5, y: 25.5 }], speed: 3.4, radius: 14, style: 'slime', phase: 0.2 },
    ],
    '출발하면 멈출 수 없어요! 잔디 경계에 닿아도 즉시 사망하니 코너 앞에서 미리 방향을 꺾으세요.'
  ),

  makeStage(
    '1-2',
    'forest',
    1,
    2,
    '대각선 햇살 산책로',
    '좁아진 2칸 대각선 숲길! 두 플레이어가 동시에 키를 맞춰보세요.',
    196,
    30,
    new PathMapBuilder(60, 36)
      .road(
        [
          [5, 6],
          [16, 6],
          [28, 18],
          [40, 6],
          [52, 6],
          [52, 18],
          [40, 30],
          [26, 30],
          [14, 18],
          [6, 26],
          [6, 31],
          [18, 31],
        ],
        2
      )
      .road(
        [
          [40, 30],
          [53, 30],
        ],
        2
      )
      .safePad(5, 6)
      .safePad(53, 30)
      .safePad(18, 31)
      .road(
        [
          [18, 31],
          [26, 30],
        ],
        2
      )
      .set(5, 6, 'S')
      .coins([
        [22, 12],
        [34, 12],
        [52, 12],
        [33, 30],
        [10, 22],
        [14, 31],
      ])
      .set(53, 30, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 22.5, y: 3.5 }, { x: 22.5, y: 33.5 }], speed: 4.3, radius: 15, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 34.5, y: 33.5 }, { x: 34.5, y: 3.5 }], speed: 4.5, radius: 15, style: 'orb', phase: 0.4 },
      { type: 'patrol', waypoints: [{ x: 46.5, y: 3.5 }, { x: 46.5, y: 33.5 }], speed: 4.4, radius: 15, style: 'orb', phase: 0.7 },
      { type: 'patrol', waypoints: [{ x: 10.5, y: 12.5 }, { x: 10.5, y: 32.5 }], speed: 3.6, radius: 14, style: 'slime' },
      { type: 'orbit', cx: 28.5, cy: 18.5, radii: [2.4], angularSpeed: 2.0, orbRadius: 12, style: 'orb', arms: 2 },
    ],
    '두 방향키를 동시에 누르면 대각선 2칸 길을 멋지게 통과할 수 있어요!'
  ),

  makeStage(
    '1-3',
    'forest',
    1,
    3,
    '삼거리 캠프 순환길',
    '세 갈래 숲길과 두 개의 회차로를 모두 돌아 코인 7개를 모으세요!',
    202,
    34,
    new PathMapBuilder(62, 36)
      .road([[5, 18], [55, 18]], 2)
      .road([[14, 18], [14, 6], [46, 6], [46, 18]], 2)
      .road([[14, 18], [14, 30], [46, 30], [46, 18]], 2)
      .road([[30, 6], [30, 30]], 2)
      .circle(22, 18, 3.2)
      .circle(38, 18, 3.2)
      .safePad(5, 18)
      .safePad(55, 18)
      .set(5, 18, 'S')
      .coins([
        [22, 6],
        [38, 6],
        [30, 12],
        [30, 24],
        [22, 30],
        [38, 30],
        [46, 12],
      ])
      .set(55, 18, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 18.5, y: 3.5 }, { x: 18.5, y: 33.5 }], speed: 4.5, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 30.5, y: 33.5 }, { x: 30.5, y: 3.5 }], speed: 4.6, radius: 15, style: 'orb', phase: 0.3 },
      { type: 'patrol', waypoints: [{ x: 42.5, y: 3.5 }, { x: 42.5, y: 33.5 }], speed: 4.5, radius: 15, style: 'orb', phase: 0.6 },
      { type: 'patrol', waypoints: [{ x: 14.5, y: 18.5 }, { x: 50.5, y: 18.5 }], speed: 4.4, radius: 14, style: 'slime' },
      { type: 'orbit', cx: 22.5, cy: 18.5, radii: [2.0], angularSpeed: 2.1, orbRadius: 11, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 38.5, cy: 18.5, radii: [2.0], angularSpeed: -2.1, orbRadius: 11, style: 'orb', arms: 2 },
    ]
  ),

  makeStage(
    '1-4',
    'forest',
    1,
    4,
    '이중 수문장 숲길',
    '북쪽과 남쪽 깊은 우회로를 돌아 A·B 스위치를 모두 누르세요!',
    206,
    36,
    new PathMapBuilder(62, 38)
      .road([[5, 19], [56, 19]], 2)
      // North maze branch (Switch 1)
      .road([[14, 19], [14, 7], [26, 7], [26, 13], [38, 13], [38, 6], [46, 6], [46, 19]], 2)
      // South maze branch (Switch 2)
      .road([[14, 19], [14, 31], [28, 31], [28, 25], [40, 25], [40, 32], [46, 32], [46, 19]], 2)
      .safePad(5, 19)
      .safePad(56, 19)
      .gateV(50, 17, 21, 'A')
      .gateV(53, 17, 21, 'B')
      .set(5, 19, 'S')
      .set(42, 6, '1')
      .set(43, 32, '2')
      .coins([
        [20, 7],
        [32, 13],
        [21, 31],
        [34, 25],
        [30, 19],
        [46, 12],
        [46, 26],
      ])
      .set(56, 19, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 20.5, y: 3.5 }, { x: 20.5, y: 34.5 }], speed: 4.5, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 32.5, y: 34.5 }, { x: 32.5, y: 3.5 }], speed: 4.6, radius: 15, style: 'orb', phase: 0.35 },
      { type: 'patrol', waypoints: [{ x: 44.5, y: 3.5 }, { x: 44.5, y: 34.5 }], speed: 4.7, radius: 15, style: 'orb', phase: 0.7 },
      { type: 'patrol', waypoints: [{ x: 14.5, y: 19.5 }, { x: 47.5, y: 19.5 }], speed: 4.6, radius: 14, style: 'slime' },
      { type: 'patrol', waypoints: [{ x: 12.5, y: 11.5 }, { x: 48.5, y: 11.5 }], speed: 4.2, radius: 14, style: 'orb', phase: 0.5 },
      { type: 'patrol', waypoints: [{ x: 48.5, y: 27.5 }, { x: 12.5, y: 27.5 }], speed: 4.2, radius: 14, style: 'orb', phase: 0.2 },
    ]
  ),

  makeStage(
    '1-5',
    'forest',
    1,
    5,
    '에메랄드 대미궁',
    '숲의 최종 보스 코스! 64x38 초대형 미궁과 3개의 회전 오브 로터리!',
    212,
    40,
    new PathMapBuilder(64, 38)
      .road([[5, 6], [58, 6], [58, 32], [6, 32], [6, 19], [58, 19]], 2)
      .road([[22, 6], [22, 32]], 2)
      .road([[42, 6], [42, 32]], 2)
      .circle(22, 19, 3.8)
      .circle(42, 19, 3.8)
      .circle(32, 6, 3.2)
      .safePad(5, 6)
      .safePad(58, 32)
      .hazards([
        [14, 6],
        [50, 6],
        [14, 32],
        [50, 32],
      ])
      .set(5, 6, 'S')
      .coins([
        [32, 4],
        [58, 12],
        [22, 12],
        [42, 26],
        [32, 19],
        [6, 26],
        [32, 32],
        [58, 26],
      ])
      .set(58, 32, 'G')
      .build(),
    [
      { type: 'orbit', cx: 22.5, cy: 19.5, radii: [1.6, 2.9], angularSpeed: 2.0, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 42.5, cy: 19.5, radii: [1.6, 2.9], angularSpeed: -2.0, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'orbit', cx: 32.5, cy: 6.5, radii: [2.1], angularSpeed: 2.4, orbRadius: 11, style: 'spike', arms: 2 },
      { type: 'patrol', waypoints: [{ x: 14.5, y: 3.5 }, { x: 14.5, y: 35.5 }], speed: 4.8, radius: 15, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 32.5, y: 35.5 }, { x: 32.5, y: 10.5 }], speed: 4.7, radius: 15, style: 'orb', phase: 0.4 },
      { type: 'patrol', waypoints: [{ x: 50.5, y: 3.5 }, { x: 50.5, y: 35.5 }], speed: 4.8, radius: 15, style: 'orb', phase: 0.7 },
    ]
  ),

  // =========================================================================
  // WORLD 2: GOLDEN DESERT RUINS (황금 사막 유적) — 60x36 ~ 66x40
  // =========================================================================
  makeStage(
    '2-1',
    'desert',
    2,
    1,
    '끝없는 모래 지그재그',
    '6연속 급커브 사막 도로를 가로지르는 에너지 구체 물결!',
    214,
    34,
    new PathMapBuilder(62, 36)
      .road(
        [
          [5, 30],
          [5, 6],
          [16, 6],
          [16, 30],
          [28, 30],
          [28, 6],
          [40, 6],
          [40, 30],
          [52, 30],
          [52, 6],
          [57, 6],
        ],
        2
      )
      .safePad(5, 30)
      .safePad(57, 6)
      .set(5, 30, 'S')
      .coins([
        [10, 6],
        [16, 18],
        [22, 30],
        [28, 18],
        [34, 6],
        [40, 18],
        [52, 18],
      ])
      .set(57, 6, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 2.5, y: 11.5 }, { x: 58.5, y: 11.5 }], speed: 5.5, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 58.5, y: 18.5 }, { x: 2.5, y: 18.5 }], speed: 5.6, radius: 15, style: 'orb', phase: 0.33 },
      { type: 'patrol', waypoints: [{ x: 2.5, y: 25.5 }, { x: 58.5, y: 25.5 }], speed: 5.5, radius: 15, style: 'orb', phase: 0.66 },
      { type: 'patrol', waypoints: [{ x: 22.5, y: 3.5 }, { x: 22.5, y: 33.5 }], speed: 4.5, radius: 14, style: 'scarab' },
      { type: 'patrol', waypoints: [{ x: 46.5, y: 33.5 }, { x: 46.5, y: 3.5 }], speed: 4.5, radius: 14, style: 'scarab', phase: 0.5 },
    ]
  ),

  makeStage(
    '2-2',
    'desert',
    2,
    2,
    '톱날 협곡 대장정',
    '4층 평행 사막 도로 위를 휩쓰는 6연속 고속 회전 톱날!',
    218,
    36,
    new PathMapBuilder(64, 36)
      .road(
        [
          [5, 6],
          [58, 6],
          [58, 14],
          [8, 14],
          [8, 22],
          [58, 22],
          [58, 30],
          [8, 30],
        ],
        2
      )
      .safePad(5, 6)
      .safePad(8, 30)
      .set(5, 6, 'S')
      .coins([
        [20, 6],
        [44, 6],
        [32, 14],
        [18, 22],
        [44, 22],
        [32, 30],
        [18, 30],
      ])
      .set(8, 30, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 14.5, y: 3.5 }, { x: 14.5, y: 33.5 }], speed: 4.8, radius: 16, style: 'saw', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 22.5, y: 33.5 }, { x: 22.5, y: 3.5 }], speed: 5.0, radius: 16, style: 'saw', phase: 0.16 },
      { type: 'patrol', waypoints: [{ x: 30.5, y: 3.5 }, { x: 30.5, y: 33.5 }], speed: 4.9, radius: 16, style: 'saw', phase: 0.33 },
      { type: 'patrol', waypoints: [{ x: 38.5, y: 33.5 }, { x: 38.5, y: 3.5 }], speed: 5.1, radius: 16, style: 'saw', phase: 0.5 },
      { type: 'patrol', waypoints: [{ x: 46.5, y: 3.5 }, { x: 46.5, y: 33.5 }], speed: 5.0, radius: 16, style: 'saw', phase: 0.66 },
      { type: 'patrol', waypoints: [{ x: 54.5, y: 33.5 }, { x: 54.5, y: 3.5 }], speed: 5.2, radius: 16, style: 'saw', phase: 0.83 },
    ]
  ),

  makeStage(
    '2-3',
    'desert',
    2,
    3,
    '쌍둥이 피라미드 요새',
    '동서 거대 유적 회랑을 모두 돌파해 이중 봉인 문을 해제하세요!',
    222,
    38,
    new PathMapBuilder(64, 38)
      .road([[32, 32], [32, 5]], 2)
      // West pyramid wing
      .road([[32, 24], [8, 24], [8, 8], [22, 8], [22, 16], [14, 16], [14, 24]], 2)
      // East pyramid wing
      .road([[32, 24], [56, 24], [56, 8], [42, 8], [42, 16], [50, 16], [50, 24]], 2)
      .safePad(32, 32)
      .safePad(32, 5)
      .gateH(15, 30, 34, 'A')
      .gateH(11, 30, 34, 'B')
      .set(32, 32, 'S')
      .set(16, 16, '1')
      .set(48, 16, '2')
      .coins([
        [8, 16],
        [15, 8],
        [22, 12],
        [56, 16],
        [49, 8],
        [42, 12],
        [32, 19],
      ])
      .set(32, 5, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 14.5, y: 5.5 }, { x: 14.5, y: 28.5 }], speed: 4.6, radius: 15, style: 'scarab' },
      { type: 'patrol', waypoints: [{ x: 49.5, y: 28.5 }, { x: 49.5, y: 5.5 }], speed: 4.6, radius: 15, style: 'scarab' },
      { type: 'patrol', waypoints: [{ x: 5.5, y: 12.5 }, { x: 58.5, y: 12.5 }], speed: 5.4, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 58.5, y: 20.5 }, { x: 5.5, y: 20.5 }], speed: 5.4, radius: 15, style: 'orb', phase: 0.5 },
      { type: 'orbit', cx: 32.5, cy: 24.5, radii: [2.4], angularSpeed: 2.3, orbRadius: 12, style: 'spike', arms: 2 },
    ]
  ),

  makeStage(
    '2-4',
    'desert',
    2,
    4,
    '모래폭풍 대각선 하이웨이',
    '연속 가속 구간과 대각선 사막 도로의 극한 스피드런!',
    226,
    34,
    new PathMapBuilder(66, 38)
      .road(
        [
          [5, 32],
          [19, 18],
          [31, 30],
          [45, 16],
          [59, 30],
          [59, 8],
          [45, 8],
          [33, 20],
          [21, 8],
          [6, 8],
        ],
        2
      )
      .road([[10, 27], [16, 21]], 2, 'F')
      .road([[36, 25], [42, 19]], 2, 'F')
      .road([[40, 13], [35, 18]], 2, 'F')
      .safePad(5, 32)
      .safePad(6, 8)
      .set(5, 32, 'S')
      .coins([
        [19, 18],
        [31, 30],
        [45, 16],
        [59, 19],
        [45, 8],
        [33, 20],
        [15, 8],
      ])
      .set(6, 8, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 19.5, y: 4.5 }, { x: 19.5, y: 34.5 }], speed: 5.0, radius: 15, style: 'saw' },
      { type: 'patrol', waypoints: [{ x: 33.5, y: 34.5 }, { x: 33.5, y: 4.5 }], speed: 5.2, radius: 15, style: 'saw', phase: 0.35 },
      { type: 'patrol', waypoints: [{ x: 47.5, y: 4.5 }, { x: 47.5, y: 34.5 }], speed: 5.0, radius: 15, style: 'saw', phase: 0.7 },
      { type: 'orbit', cx: 33.5, cy: 20.5, radii: [2.6], angularSpeed: 2.3, orbRadius: 12, style: 'spike', arms: 2 },
      { type: 'patrol', waypoints: [{ x: 6.5, y: 14.5 }, { x: 61.5, y: 14.5 }], speed: 5.5, radius: 15, style: 'orb' },
    ]
  ),

  makeStage(
    '2-5',
    'desert',
    2,
    5,
    '파라오의 거대 나선 신전',
    '3중 나선으로 감아 들어가는 거대 사막 신전의 최심부!',
    230,
    42,
    new PathMapBuilder(66, 40)
      .road(
        [
          [5, 5],
          [60, 5],
          [60, 34],
          [6, 34],
          [6, 11],
          [53, 11],
          [53, 28],
          [14, 28],
          [14, 17],
          [45, 17],
          [45, 22],
          [32, 22],
        ],
        2
      )
      .circle(32, 22, 3.2)
      .safePad(5, 5)
      .set(5, 5, 'S')
      .coins([
        [32, 5],
        [60, 19],
        [32, 34],
        [6, 22],
        [32, 11],
        [53, 20],
        [32, 28],
        [24, 17],
      ])
      .set(32, 22, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 20.5, y: 3.5 }, { x: 20.5, y: 36.5 }], speed: 5.0, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 32.5, y: 36.5 }, { x: 32.5, y: 3.5 }], speed: 5.1, radius: 15, style: 'orb', phase: 0.3 },
      { type: 'patrol', waypoints: [{ x: 44.5, y: 3.5 }, { x: 44.5, y: 36.5 }], speed: 5.0, radius: 15, style: 'orb', phase: 0.6 },
      { type: 'patrol', waypoints: [{ x: 3.5, y: 20.5 }, { x: 62.5, y: 20.5 }], speed: 5.6, radius: 15, style: 'saw', phase: 0.25 },
      { type: 'orbit', cx: 32.5, cy: 22.5, radii: [2.8], angularSpeed: 2.0, orbRadius: 12, style: 'spike', arms: 2 },
    ]
  ),

  // =========================================================================
  // WORLD 3: CRYSTAL ICE CAVERN (수정 얼음 동굴) — 64x38 ~ 68x42
  // =========================================================================
  makeStage(
    '3-1',
    'ice',
    3,
    1,
    '서리 레이저 회차로',
    '4중 펄스 레이저와 순환 대기 로터리를 통과하세요!',
    226,
    36,
    new PathMapBuilder(66, 36)
      .road([[5, 18], [60, 18]], 2)
      .circle(15, 18, 3.2)
      .circle(29, 18, 3.2)
      .circle(43, 18, 3.2)
      .road([[15, 18], [15, 7], [43, 7], [43, 18]], 2)
      .road([[29, 18], [29, 29], [54, 29], [54, 18]], 2)
      .safePad(5, 18)
      .safePad(60, 18)
      .set(5, 18, 'S')
      .coins([
        [15, 15],
        [29, 7],
        [29, 21],
        [43, 15],
        [42, 29],
        [54, 24],
      ])
      .set(60, 18, 'G')
      .build(),
    [
      { type: 'laser', x1: 22.0, y1: 16.0, x2: 22.0, y2: 20.5, period: 2.6, onDuration: 1.0, phase: 0 },
      { type: 'laser', x1: 36.0, y1: 16.0, x2: 36.0, y2: 20.5, period: 2.6, onDuration: 1.0, phase: 0.9 },
      { type: 'laser', x1: 49.0, y1: 16.0, x2: 49.0, y2: 20.5, period: 2.6, onDuration: 1.0, phase: 1.8 },
      { type: 'laser', x1: 29.0, y1: 5.5, x2: 29.0, y2: 9.5, period: 2.4, onDuration: 1.0, phase: 0.4 },
      { type: 'patrol', waypoints: [{ x: 35.5, y: 26.5 }, { x: 48.5, y: 26.5 }], speed: 4.5, radius: 14, style: 'drone' },
      { type: 'patrol', waypoints: [{ x: 22.5, y: 4.5 }, { x: 22.5, y: 31.5 }], speed: 4.6, radius: 15, style: 'orb' },
    ]
  ),

  makeStage(
    '3-2',
    'ice',
    3,
    2,
    '빙하 칼날 협곡',
    '좁은 2칸 빙하 도로가 끝없이 이어지는 극한의 코너링 테스트!',
    230,
    38,
    new PathMapBuilder(66, 38)
      .road(
        [
          [5, 6],
          [22, 6],
          [22, 15],
          [10, 15],
          [10, 24],
          [26, 24],
          [26, 32],
          [40, 32],
          [40, 8],
          [52, 8],
          [52, 22],
          [60, 22],
          [60, 32],
        ],
        2
      )
      .safePad(5, 6)
      .safePad(60, 32)
      .set(5, 6, 'S')
      .coins([
        [16, 6],
        [15, 15],
        [18, 24],
        [33, 32],
        [40, 18],
        [48, 8],
        [52, 16],
        [60, 26],
      ])
      .set(60, 32, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 16.5, y: 3.5 }, { x: 16.5, y: 35.5 }], speed: 4.9, radius: 14, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 32.5, y: 35.5 }, { x: 32.5, y: 3.5 }], speed: 5.0, radius: 14, style: 'orb', phase: 0.35 },
      { type: 'patrol', waypoints: [{ x: 47.5, y: 3.5 }, { x: 47.5, y: 35.5 }], speed: 5.1, radius: 14, style: 'orb', phase: 0.7 },
      { type: 'patrol', waypoints: [{ x: 6.5, y: 19.5 }, { x: 62.5, y: 19.5 }], speed: 5.5, radius: 14, style: 'drone' },
      { type: 'patrol', waypoints: [{ x: 62.5, y: 28.5 }, { x: 6.5, y: 28.5 }], speed: 5.5, radius: 14, style: 'drone', phase: 0.5 },
    ]
  ),

  makeStage(
    '3-3',
    'ice',
    3,
    3,
    '수정 4연속 로터리',
    '네 개의 거대 수정 회전 로터리를 뚫고 8개의 코인을 싹쓸이하세요!',
    234,
    38,
    new PathMapBuilder(68, 36)
      .road([[5, 18], [62, 18]], 2)
      .circle(15, 18, 4.8)
      .circle(28, 18, 4.8)
      .circle(41, 18, 4.8)
      .circle(54, 18, 4.8)
      .safePad(5, 18)
      .safePad(62, 18)
      .set(5, 18, 'S')
      .coins([
        [15, 14],
        [15, 22],
        [28, 14],
        [28, 22],
        [41, 14],
        [41, 22],
        [54, 14],
        [54, 22],
      ])
      .set(62, 18, 'G')
      .build(),
    [
      { type: 'orbit', cx: 15.5, cy: 18.5, radii: [1.5, 2.8, 4.1], angularSpeed: 1.9, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 28.5, cy: 18.5, radii: [1.5, 2.8, 4.1], angularSpeed: -2.0, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 41.5, cy: 18.5, radii: [1.5, 2.8, 4.1], angularSpeed: 2.1, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 54.5, cy: 18.5, radii: [1.5, 2.8, 4.1], angularSpeed: -2.2, orbRadius: 12, style: 'ice', arms: 2 },
    ]
  ),

  makeStage(
    '3-4',
    'ice',
    3,
    4,
    '설원 격자 하이웨이',
    '거대한 3x3 얼음 격자 도로와 교차 순찰 드론 군단!',
    238,
    40,
    new PathMapBuilder(66, 38)
      .road([[6, 6], [59, 6], [59, 32], [6, 32], [6, 6]], 2)
      .road([[6, 19], [59, 19]], 2)
      .road([[20, 6], [20, 32]], 2)
      .road([[34, 6], [34, 32]], 2)
      .road([[47, 6], [47, 32]], 2)
      .safePad(6, 6)
      .safePad(59, 32)
      .set(6, 6, 'S')
      .coins([
        [27, 6],
        [53, 6],
        [13, 19],
        [27, 19],
        [41, 19],
        [53, 19],
        [27, 32],
        [41, 32],
      ])
      .set(59, 32, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 20.5, y: 6.5 }, { x: 20.5, y: 32.5 }], speed: 5.2, radius: 14, style: 'drone' },
      { type: 'patrol', waypoints: [{ x: 34.5, y: 32.5 }, { x: 34.5, y: 6.5 }], speed: 5.2, radius: 14, style: 'drone', phase: 0.3 },
      { type: 'patrol', waypoints: [{ x: 47.5, y: 6.5 }, { x: 47.5, y: 32.5 }], speed: 5.2, radius: 14, style: 'drone', phase: 0.6 },
      { type: 'patrol', waypoints: [{ x: 6.5, y: 19.5 }, { x: 59.5, y: 19.5 }], speed: 5.8, radius: 15, style: 'orb' },
      { type: 'laser', x1: 13.0, y1: 4.5, x2: 13.0, y2: 8.5, period: 2.5, onDuration: 1.0, phase: 0 },
      { type: 'laser', x1: 41.0, y1: 4.5, x2: 41.0, y2: 8.5, period: 2.5, onDuration: 1.0, phase: 1.2 },
      { type: 'laser', x1: 27.0, y1: 30.5, x2: 27.0, y2: 34.5, period: 2.5, onDuration: 1.0, phase: 0.6 },
    ]
  ),

  makeStage(
    '3-5',
    'ice',
    3,
    5,
    '영하의 대원정',
    '대각선 빙하로, 이중 스위치, 펄스 레이저, 수정 로터리 총집결!',
    244,
    45,
    new PathMapBuilder(68, 42)
      .road([[5, 8], [26, 8], [38, 20], [62, 20]], 2)
      // North switch loop A
      .road([[26, 8], [52, 8], [52, 20]], 2)
      // South loop B + roundabout
      .road([[14, 8], [14, 34], [46, 34], [46, 20]], 2)
      .circle(30, 34, 4.2)
      .circle(38, 20, 3.6)
      .safePad(5, 8)
      .safePad(62, 20)
      .gateV(56, 18, 22, 'A')
      .gateV(59, 18, 22, 'B')
      .set(5, 8, 'S')
      .set(48, 8, '1')
      .set(30, 38, '2')
      .coins([
        [36, 8],
        [52, 14],
        [14, 22],
        [30, 31],
        [46, 28],
        [38, 20],
        [24, 34],
        [54, 20],
      ])
      .set(62, 20, 'G')
      .build(),
    [
      { type: 'orbit', cx: 30.5, cy: 34.5, radii: [1.8, 3.1], angularSpeed: 2.1, orbRadius: 12, style: 'ice', arms: 2 },
      { type: 'orbit', cx: 38.5, cy: 20.5, radii: [2.3], angularSpeed: -2.3, orbRadius: 12, style: 'orb', arms: 2 },
      { type: 'laser', x1: 20.5, y1: 6.0, x2: 20.5, y2: 10.5, period: 2.5, onDuration: 1.0, phase: 0 },
      { type: 'laser', x1: 42.5, y1: 6.0, x2: 42.5, y2: 10.5, period: 2.5, onDuration: 1.0, phase: 1.2 },
      { type: 'patrol', waypoints: [{ x: 24.5, y: 3.5 }, { x: 24.5, y: 38.5 }], speed: 5.2, radius: 15, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 46.5, y: 38.5 }, { x: 46.5, y: 3.5 }], speed: 5.2, radius: 15, style: 'drone', phase: 0.5 },
    ]
  ),

  // =========================================================================
  // WORLD 4: MAGMA VOLCANO FORTRESS (마그마 화산 요새) — 66x40 ~ 72x44
  // =========================================================================
  makeStage(
    '4-1',
    'volcano',
    4,
    1,
    '용암 절벽 석교',
    '끓어오르는 용암 지대 위의 긴 2칸 돌다리! 빈틈없는 협동이 필요합니다.',
    238,
    38,
    new PathMapBuilder(66, 38)
      .road(
        [
          [5, 32],
          [18, 32],
          [18, 7],
          [32, 7],
          [32, 31],
          [46, 31],
          [46, 7],
          [60, 7],
          [60, 31],
        ],
        2
      )
      .road([[18, 19], [9, 19], [9, 7], [18, 7]], 2)
      .road([[46, 19], [53, 19], [53, 31], [46, 31]], 2)
      .safePad(5, 32)
      .safePad(60, 31)
      .set(5, 32, 'S')
      .coins([
        [9, 12],
        [25, 7],
        [32, 19],
        [39, 31],
        [53, 25],
        [53, 7],
        [60, 19],
      ])
      .set(60, 31, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 6.5, y: 12.5 }, { x: 62.5, y: 12.5 }], speed: 5.5, radius: 14, style: 'magma', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 62.5, y: 19.5 }, { x: 6.5, y: 19.5 }], speed: 5.6, radius: 14, style: 'magma', phase: 0.35 },
      { type: 'patrol', waypoints: [{ x: 6.5, y: 26.5 }, { x: 62.5, y: 26.5 }], speed: 5.5, radius: 14, style: 'magma', phase: 0.7 },
      { type: 'patrol', waypoints: [{ x: 25.5, y: 4.5 }, { x: 25.5, y: 34.5 }], speed: 5.0, radius: 15, style: 'saw' },
      { type: 'patrol', waypoints: [{ x: 40.5, y: 34.5 }, { x: 40.5, y: 4.5 }], speed: 5.0, radius: 15, style: 'saw', phase: 0.5 },
    ]
  ),

  makeStage(
    '4-2',
    'volcano',
    4,
    2,
    '화염 바 4중 투기장',
    '거대한 회전 화염 바가 지키는 4개의 연속 화산 투기장!',
    242,
    40,
    new PathMapBuilder(70, 38)
      .road([[5, 19], [64, 19]], 2)
      .circle(16, 19, 5.2)
      .circle(30, 19, 5.2)
      .circle(44, 19, 5.2)
      .circle(58, 19, 5.2)
      .safePad(5, 19)
      .safePad(64, 19)
      .set(5, 19, 'S')
      .coins([
        [16, 15],
        [16, 23],
        [30, 15],
        [30, 23],
        [44, 15],
        [44, 23],
        [58, 15],
        [58, 23],
      ])
      .set(64, 19, 'G')
      .build(),
    [
      { type: 'orbit', cx: 16.5, cy: 19.5, radii: [1.3, 2.5, 3.7, 4.8], angularSpeed: 1.65, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 30.5, cy: 19.5, radii: [1.3, 2.5, 3.7, 4.8], angularSpeed: -1.75, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 44.5, cy: 19.5, radii: [1.3, 2.5, 3.7, 4.8], angularSpeed: 1.8, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 58.5, cy: 19.5, radii: [1.3, 2.5, 3.7, 4.8], angularSpeed: -1.85, orbRadius: 12, style: 'fire', arms: 2 },
    ]
  ),

  makeStage(
    '4-3',
    'volcano',
    4,
    3,
    '화산 요새 방화벽',
    '북쪽 용암 능선과 남쪽 다리의 레이저를 넘어 이중 방화문을 여세요!',
    246,
    44,
    new PathMapBuilder(68, 40)
      .road([[5, 20], [62, 20]], 2)
      .road([[14, 20], [14, 7], [48, 7], [48, 20]], 2)
      .road([[14, 20], [14, 33], [48, 33], [48, 20]], 2)
      .road([[31, 7], [31, 33]], 2)
      .safePad(5, 20)
      .safePad(62, 20)
      .gateV(53, 18, 22, 'A')
      .gateV(57, 18, 22, 'B')
      .set(5, 20, 'S')
      .set(31, 7, '1')
      .set(31, 33, '2')
      .coins([
        [22, 7],
        [40, 7],
        [31, 13],
        [31, 27],
        [22, 33],
        [40, 33],
        [48, 13],
        [48, 27],
      ])
      .set(62, 20, 'G')
      .build(),
    [
      { type: 'laser', x1: 25.0, y1: 5.5, x2: 25.0, y2: 9.5, period: 2.3, onDuration: 1.0, phase: 0 },
      { type: 'laser', x1: 37.0, y1: 5.5, x2: 37.0, y2: 9.5, period: 2.3, onDuration: 1.0, phase: 1.1 },
      { type: 'laser', x1: 25.0, y1: 31.5, x2: 25.0, y2: 35.5, period: 2.3, onDuration: 1.0, phase: 0.6 },
      { type: 'laser', x1: 37.0, y1: 31.5, x2: 37.0, y2: 35.5, period: 2.3, onDuration: 1.0, phase: 1.7 },
      { type: 'patrol', waypoints: [{ x: 14.5, y: 20.5 }, { x: 50.5, y: 20.5 }], speed: 5.6, radius: 15, style: 'saw' },
      { type: 'patrol', waypoints: [{ x: 31.5, y: 11.5 }, { x: 31.5, y: 29.5 }], speed: 4.8, radius: 14, style: 'magma' },
    ]
  ),

  makeStage(
    '4-4',
    'volcano',
    4,
    4,
    '용광로 초고속 트랙',
    '가속 타일과 7연속 고속 톱날이 교차하는 4층 화산 고속도로!',
    250,
    38,
    new PathMapBuilder(68, 38)
      .road(
        [
          [5, 6],
          [62, 6],
          [62, 15],
          [8, 15],
          [8, 24],
          [62, 24],
          [62, 32],
          [8, 32],
        ],
        2
      )
      .road([[16, 6], [28, 6]], 2, 'F')
      .road([[44, 15], [30, 15]], 2, 'F')
      .road([[22, 24], [38, 24]], 2, 'F')
      .road([[42, 32], [28, 32]], 2, 'F')
      .safePad(5, 6)
      .safePad(8, 32)
      .set(5, 6, 'S')
      .coins([
        [22, 6],
        [48, 6],
        [36, 15],
        [18, 24],
        [48, 24],
        [36, 32],
        [18, 32],
      ])
      .set(8, 32, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 14.5, y: 3.5 }, { x: 14.5, y: 35.5 }], speed: 5.5, radius: 15, style: 'saw', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 22.5, y: 35.5 }, { x: 22.5, y: 3.5 }], speed: 5.6, radius: 15, style: 'saw', phase: 0.14 },
      { type: 'patrol', waypoints: [{ x: 30.5, y: 3.5 }, { x: 30.5, y: 35.5 }], speed: 5.5, radius: 15, style: 'saw', phase: 0.28 },
      { type: 'patrol', waypoints: [{ x: 38.5, y: 35.5 }, { x: 38.5, y: 3.5 }], speed: 5.7, radius: 15, style: 'saw', phase: 0.42 },
      { type: 'patrol', waypoints: [{ x: 46.5, y: 3.5 }, { x: 46.5, y: 35.5 }], speed: 5.5, radius: 15, style: 'saw', phase: 0.56 },
      { type: 'patrol', waypoints: [{ x: 54.5, y: 35.5 }, { x: 54.5, y: 3.5 }], speed: 5.7, radius: 15, style: 'saw', phase: 0.7 },
      { type: 'patrol', waypoints: [{ x: 58.5, y: 3.5 }, { x: 58.5, y: 35.5 }], speed: 5.4, radius: 14, style: 'magma', phase: 0.85 },
    ]
  ),

  makeStage(
    '4-5',
    'volcano',
    4,
    5,
    '화산 심장부 대결전',
    '거대한 4갈래 화염 분화구와 이중 외곽 순환로! 한 번의 실수도 치명적!',
    256,
    46,
    new PathMapBuilder(70, 42)
      .road([[6, 6], [63, 6], [63, 35], [6, 35], [6, 6]], 2)
      .road([[16, 13], [53, 13], [53, 28], [16, 28], [16, 13]], 2)
      .road([[6, 21], [63, 21]], 2)
      .road([[35, 6], [35, 35]], 2)
      .circle(35, 21, 6.2)
      .safePad(6, 6)
      .safePad(63, 35)
      .set(6, 6, 'S')
      .coins([
        [35, 6],
        [63, 14],
        [63, 28],
        [35, 35],
        [6, 28],
        [24, 13],
        [46, 28],
        [31, 18],
        [39, 24],
      ])
      .set(63, 35, 'G')
      .build(),
    [
      { type: 'orbit', cx: 35.5, cy: 21.5, radii: [1.5, 2.8, 4.1, 5.5], angularSpeed: 1.5, orbRadius: 12, style: 'fire', arms: 4 },
      { type: 'patrol', waypoints: [{ x: 16.5, y: 3.5 }, { x: 16.5, y: 38.5 }], speed: 5.5, radius: 15, style: 'magma', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 53.5, y: 38.5 }, { x: 53.5, y: 3.5 }], speed: 5.5, radius: 15, style: 'magma', phase: 0.5 },
      { type: 'patrol', waypoints: [{ x: 3.5, y: 13.5 }, { x: 66.5, y: 13.5 }], speed: 5.8, radius: 15, style: 'orb', phase: 0.25 },
      { type: 'patrol', waypoints: [{ x: 66.5, y: 28.5 }, { x: 3.5, y: 28.5 }], speed: 5.8, radius: 15, style: 'orb', phase: 0.75 },
    ]
  ),

  // =========================================================================
  // WORLD 5: STARLIGHT SPACE STATION (별빛 우주 정거장) — 68x40 ~ 74x46
  // =========================================================================
  makeStage(
    '5-1',
    'space',
    5,
    1,
    '워프 성간 항로',
    '4개의 분리된 우주 구역을 워프 포탈로 건너뛰며 코인 8개를 수확하세요!',
    248,
    40,
    new PathMapBuilder(68, 40)
      // Sector 1 (NW)
      .road([[5, 7], [28, 7], [28, 16], [12, 16], [12, 12], [22, 12]], 2)
      // Sector 2 (NE)
      .road([[38, 7], [62, 7], [62, 16], [42, 16], [42, 12], [54, 12]], 2)
      // Sector 3 (SW)
      .road([[6, 26], [28, 26], [28, 34], [10, 34], [10, 30], [22, 30]], 2)
      // Sector 4 (SE)
      .road([[38, 26], [62, 26], [62, 34], [42, 34]], 2)
      .road([[28, 34], [42, 34]], 2)
      .safePad(5, 7)
      .safePad(62, 34)
      .gateV(34, 32, 36, 'A')
      .set(5, 7, 'S')
      .set(14, 16, 'P')
      .set(40, 7, 'P')
      .set(62, 15, 'Q')
      .set(8, 26, 'Q')
      .set(12, 34, '1')
      .coins([
        [18, 7],
        [28, 12],
        [52, 7],
        [48, 16],
        [18, 26],
        [24, 34],
        [50, 26],
        [50, 34],
      ])
      .set(62, 34, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 20.5, y: 4.5 }, { x: 20.5, y: 19.5 }], speed: 4.8, radius: 14, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 50.5, y: 4.5 }, { x: 50.5, y: 19.5 }], speed: 5.0, radius: 14, style: 'drone' },
      { type: 'patrol', waypoints: [{ x: 18.5, y: 23.5 }, { x: 18.5, y: 37.5 }], speed: 4.9, radius: 14, style: 'orb', phase: 0.4 },
      { type: 'orbit', cx: 50.5, cy: 30.5, radii: [2.5, 4.0], angularSpeed: 2.1, orbRadius: 12, style: 'plasma', arms: 2 },
    ]
  ),

  makeStage(
    '5-2',
    'space',
    5,
    2,
    '이중 궤도 정거장',
    '거대한 두 개의 플라즈마 궤도 링과 고속 워프 순환 코스!',
    254,
    42,
    new PathMapBuilder(70, 40)
      .road([[6, 7], [30, 7], [30, 33], [6, 33], [6, 7]], 2)
      .road([[12, 13], [24, 13], [24, 27], [12, 27], [12, 13]], 2)
      .road([[6, 20], [30, 20]], 2)
      .road([[40, 7], [64, 7], [64, 33], [40, 33], [40, 7]], 2)
      .road([[46, 13], [58, 13], [58, 27], [46, 27], [46, 13]], 2)
      .road([[40, 20], [64, 20]], 2)
      .safePad(6, 7)
      .safePad(64, 33)
      .set(6, 7, 'S')
      .set(30, 20, 'P')
      .set(40, 20, 'P')
      .coins([
        [18, 7],
        [18, 33],
        [18, 13],
        [18, 27],
        [52, 7],
        [52, 33],
        [52, 13],
        [52, 27],
      ])
      .set(64, 33, 'G')
      .build(),
    [
      { type: 'orbit', cx: 18.5, cy: 20.5, radii: [3.0, 5.5, 8.2, 11.0], angularSpeed: 1.35, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 52.5, cy: 20.5, radii: [3.0, 5.5, 8.2, 11.0], angularSpeed: -1.35, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'patrol', waypoints: [{ x: 6.5, y: 20.5 }, { x: 28.5, y: 20.5 }], speed: 4.8, radius: 14, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 63.5, y: 20.5 }, { x: 42.5, y: 20.5 }], speed: 4.8, radius: 14, style: 'orb', phase: 0.5 },
    ]
  ),

  makeStage(
    '5-3',
    'space',
    5,
    3,
    '레이저 보안 미궁',
    '6연속 보안 레이저와 순환 대기 로터리를 뚫고 A·B 문을 해제하세요!',
    258,
    45,
    new PathMapBuilder(70, 42)
      .road([[5, 9], [64, 9], [64, 33], [8, 33], [8, 21], [54, 21], [54, 9]], 2)
      .circle(15, 9, 3.2)
      .circle(33, 9, 3.2)
      .circle(46, 21, 3.2)
      .circle(26, 33, 3.2)
      .safePad(5, 9)
      .safePad(64, 33)
      .gateH(25, 62, 66, 'A')
      .gateH(29, 62, 66, 'B')
      .set(5, 9, 'S')
      .set(12, 21, '1')
      .set(12, 33, '2')
      .coins([
        [24, 9],
        [44, 9],
        [64, 16],
        [34, 21],
        [20, 21],
        [44, 33],
        [20, 33],
        [54, 15],
      ])
      .set(64, 33, 'G')
      .build(),
    [
      { type: 'laser', x1: 21.0, y1: 7.0, x2: 21.0, y2: 11.5, period: 2.3, onDuration: 1.0, phase: 0 },
      { type: 'laser', x1: 40.0, y1: 7.0, x2: 40.0, y2: 11.5, period: 2.3, onDuration: 1.0, phase: 0.6 },
      { type: 'laser', x1: 38.0, y1: 19.0, x2: 38.0, y2: 23.5, period: 2.3, onDuration: 1.0, phase: 1.2 },
      { type: 'laser', x1: 24.0, y1: 19.0, x2: 24.0, y2: 23.5, period: 2.3, onDuration: 1.0, phase: 1.8 },
      { type: 'laser', x1: 34.0, y1: 31.0, x2: 34.0, y2: 35.5, period: 2.3, onDuration: 1.0, phase: 0.3 },
      { type: 'laser', x1: 50.0, y1: 31.0, x2: 50.0, y2: 35.5, period: 2.3, onDuration: 1.0, phase: 1.4 },
      { type: 'patrol', waypoints: [{ x: 30.5, y: 12.5 }, { x: 30.5, y: 37.5 }], speed: 5.5, radius: 14, style: 'drone' },
    ]
  ),

  makeStage(
    '5-4',
    'space',
    5,
    4,
    '성간 대각선 초고속로',
    '72x42 초장거리 대각선 우주 활주로! 한 순간도 방심할 수 없습니다.',
    264,
    42,
    new PathMapBuilder(72, 42)
      .road([[5, 36], [23, 18], [37, 32], [53, 16], [65, 28], [65, 8]], 2)
      .road([[8, 10], [22, 24], [36, 10], [52, 26], [64, 14]], 2)
      .road([[12, 29], [18, 23]], 2, 'F')
      .road([[42, 27], [48, 21]], 2, 'F')
      .road([[26, 20], [32, 14]], 2, 'F')
      .safePad(5, 36)
      .safePad(65, 8)
      .set(5, 36, 'S')
      .set(64, 26, 'P')
      .set(10, 12, 'P')
      .coins([
        [23, 18],
        [37, 32],
        [53, 16],
        [22, 24],
        [36, 10],
        [52, 26],
        [65, 18],
        [44, 18],
      ])
      .set(65, 8, 'G')
      .build(),
    [
      { type: 'patrol', waypoints: [{ x: 18.5, y: 5.5 }, { x: 18.5, y: 38.5 }], speed: 5.6, radius: 15, style: 'orb', phase: 0 },
      { type: 'patrol', waypoints: [{ x: 32.5, y: 38.5 }, { x: 32.5, y: 5.5 }], speed: 5.8, radius: 15, style: 'saw', phase: 0.25 },
      { type: 'patrol', waypoints: [{ x: 46.5, y: 5.5 }, { x: 46.5, y: 38.5 }], speed: 5.6, radius: 15, style: 'orb', phase: 0.5 },
      { type: 'patrol', waypoints: [{ x: 58.5, y: 38.5 }, { x: 58.5, y: 5.5 }], speed: 5.8, radius: 15, style: 'saw', phase: 0.75 },
      { type: 'orbit', cx: 37.5, cy: 22.5, radii: [2.8, 4.5], angularSpeed: 2.0, orbRadius: 12, style: 'plasma', arms: 2 },
    ]
  ),

  makeStage(
    '5-5',
    'space',
    5,
    5,
    '은하 최종 대장정',
    '74x46 최대 규모! 모든 기믹과 10개의 코인을 정복하는 최후의 시련!',
    270,
    56,
    new PathMapBuilder(74, 46)
      // West Galaxy Sector
      .road([[5, 7], [32, 7], [32, 23], [7, 23], [7, 39], [32, 39]], 2)
      // East Galaxy Sector
      .road([[42, 7], [68, 7], [68, 23], [42, 23], [42, 39], [68, 39]], 2)
      // Twin Gated Interstellar Bridges
      .road([[32, 23], [42, 23]], 2)
      .road([[32, 39], [42, 39]], 2)
      // Diagonal star shortcuts & roundabouts
      .circle(19, 23, 4.5)
      .circle(55, 23, 4.5)
      .circle(19, 39, 3.6)
      .circle(55, 7, 3.6)
      .safePad(5, 7)
      .safePad(68, 39)
      .gateV(37, 21, 25, 'A')
      .gateV(37, 37, 41, 'B')
      .set(5, 7, 'S')
      .set(32, 13, 'P')
      .set(44, 7, 'P')
      .set(66, 7, '1')
      .set(11, 39, '2')
      .coins([
        [19, 7],
        [19, 19],
        [7, 31],
        [24, 39],
        [55, 4],
        [68, 15],
        [55, 19],
        [55, 27],
        [46, 39],
        [60, 39],
      ])
      .set(68, 39, 'G')
      .build(),
    [
      { type: 'orbit', cx: 19.5, cy: 23.5, radii: [1.6, 3.0], angularSpeed: 2.2, orbRadius: 12, style: 'plasma', arms: 2 },
      { type: 'orbit', cx: 55.5, cy: 23.5, radii: [1.6, 3.0, 4.2], angularSpeed: -2.0, orbRadius: 12, style: 'fire', arms: 2 },
      { type: 'orbit', cx: 55.5, cy: 7.5, radii: [2.4], angularSpeed: 2.4, orbRadius: 11, style: 'orb', arms: 2 },
      { type: 'laser', x1: 14.0, y1: 37.0, x2: 14.0, y2: 41.5, period: 2.3, onDuration: 1.0, phase: 0 },
      { type: 'laser', x1: 50.0, y1: 37.0, x2: 50.0, y2: 41.5, period: 2.3, onDuration: 1.0, phase: 1.1 },
      { type: 'patrol', waypoints: [{ x: 26.5, y: 4.5 }, { x: 26.5, y: 42.5 }], speed: 5.6, radius: 15, style: 'orb' },
      { type: 'patrol', waypoints: [{ x: 47.5, y: 42.5 }, { x: 47.5, y: 4.5 }], speed: 5.7, radius: 15, style: 'drone', phase: 0.5 },
      { type: 'patrol', waypoints: [{ x: 62.5, y: 4.5 }, { x: 62.5, y: 42.5 }], speed: 5.5, radius: 15, style: 'saw', phase: 0.25 },
    ]
  ),
];

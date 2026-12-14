import type { DynamicObstacle, StageDefinition, WorldId } from './types';

// Path-carved scrolling map builder!
// '#' = Deadly surrounding terrain (lush grass/forest, desert dunes, snowfield, magma, space)
// '.' = Safe carved road/path
// 'S' = Start Pad
// 'G' = Goal Portal (unlocks after collecting all 'C' coins)
// 'C' = Golden Coin
// 'X' = Static road hazard (thorns / cactus / icicle / lava crack / plasma spike)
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

  /** Carve a rectangular clearing/pad centered at (cx, cy) or top-left (x1..x2, y1..y2) */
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

  /** Carve a circular plaza/roundabout */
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

  /** Carve a polyline road (supports horizontal, vertical, AND smooth 45-degree diagonal roads!) */
  road(points: Array<[number, number]>, width = 3, ch = '.'): this {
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

  /** Place a single tile marker (S, G, C, 1, 2, P, Q, X) */
  set(c: number, r: number, ch: string): this {
    this.writeSafe(c, r, ch);
    return this;
  }

  coins(coords: Array<[number, number]>): this {
    for (const [c, r] of coords) this.set(c, r, 'C');
    return this;
  }

  hazards(coords: Array<[number, number]>): this {
    for (const [c, r] of coords) this.set(c, r, 'X');
    return this;
  }

  /** Place a gate bar across a road (only overwrites non-wall road tiles) */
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
  // WORLD 1: EMERALD FOREST (에메랄드 숲)
  // =========================================================================
  makeStage(
    '1-1',
    'forest',
    1,
    1,
    '숲속 오솔길',
    '풀밭을 벗어나지 말고 흙길을 따라 코인을 모으며 끝까지 가세요!',
    172,
    18,
    new PathMapBuilder(42, 26)
      .road(
        [
          [5, 6],
          [34, 6],
          [34, 13],
          [8, 13],
          [8, 20],
          [35, 20],
        ],
        3
      )
      .set(5, 6, 'S')
      .coins([
        [20, 6],
        [21, 13],
        [22, 20],
      ])
      .set(35, 20, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 16.5, y: 2.5 },
          { x: 16.5, y: 23.5 },
        ],
        speed: 3.1,
        radius: 15,
        style: 'orb',
        phase: 0.1,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 26.5, y: 23.5 },
          { x: 26.5, y: 2.5 },
        ],
        speed: 3.2,
        radius: 15,
        style: 'orb',
        phase: 0.45,
      },
    ],
    '출발하면 멈출 수 없어요! 잔디 경계에 닿아도 즉시 사망하니 길을 따라 부드럽게 꺾으세요.'
  ),

  makeStage(
    '1-2',
    'forest',
    1,
    2,
    '대각선 햇살길',
    '두 키를 동시에 눌러 숲속 대각선 길을 시원하게 통과하세요!',
    178,
    20,
    new PathMapBuilder(44, 28)
      .road(
        [
          [5, 6],
          [16, 6],
          [26, 16],
          [37, 16],
          [37, 22],
          [21, 22],
          [12, 13],
          [6, 19],
          [6, 23],
          [14, 23],
        ],
        3
      )
      // Connect a nice loop back to goal east
      .road(
        [
          [26, 16],
          [34, 8],
          [38, 8],
        ],
        3
      )
      .set(5, 6, 'S')
      .coins([
        [21, 11],
        [30, 22],
        [9, 23],
        [33, 9],
      ])
      .set(38, 8, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 21.5, y: 4.5 },
          { x: 21.5, y: 25.5 },
        ],
        speed: 3.3,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 31.5, y: 24.5 },
          { x: 31.5, y: 5.5 },
        ],
        speed: 3.3,
        radius: 15,
        style: 'orb',
        phase: 0.5,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 10.5, y: 12.5 },
          { x: 10.5, y: 24.5 },
        ],
        speed: 2.7,
        radius: 14,
        style: 'slime',
      },
    ],
    '팀원과 두 방향키를 동시에 누르면 대각선 숲길을 깔끔하게 달릴 수 있어요!'
  ),

  makeStage(
    '1-3',
    'forest',
    1,
    3,
    '갈림길 캠프장',
    '북쪽 길과 남쪽 갈림길을 모두 돌아 코인 5개를 챙기세요!',
    182,
    24,
    new PathMapBuilder(46, 28)
      // Main west-to-east trunk
      .road(
        [
          [5, 14],
          [14, 14],
        ],
        3
      )
      // North detour loop
      .road(
        [
          [14, 14],
          [14, 6],
          [32, 6],
          [32, 14],
        ],
        3
      )
      // South detour loop
      .road(
        [
          [14, 14],
          [14, 22],
          [32, 22],
          [32, 14],
        ],
        3
      )
      // Center cross road + east exit
      .road(
        [
          [14, 14],
          [40, 14],
        ],
        3
      )
      .set(5, 14, 'S')
      .coins([
        [23, 6],
        [32, 9],
        [23, 14],
        [23, 22],
        [32, 19],
      ])
      .set(40, 14, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 19.5, y: 3.5 },
          { x: 19.5, y: 24.5 },
        ],
        speed: 3.6,
        radius: 15,
        style: 'orb',
        phase: 0,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 27.5, y: 24.5 },
          { x: 27.5, y: 3.5 },
        ],
        speed: 3.6,
        radius: 15,
        style: 'orb',
        phase: 0.35,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 15.5, y: 14.5 },
          { x: 35.5, y: 14.5 },
        ],
        speed: 3.4,
        radius: 14,
        style: 'slime',
        phase: 0.5,
      },
    ]
  ),

  makeStage(
    '1-4',
    'forest',
    1,
    4,
    '숲의 수문장 스위치',
    '남쪽 샛길로 돌아 A 스위치를 눌러 닫힌 나무 문을 여세요!',
    186,
    25,
    new PathMapBuilder(46, 28)
      // Upper main road to Goal
      .road(
        [
          [5, 7],
          [40, 7],
        ],
        3
      )
      // Branch south to switch loop
      .road(
        [
          [14, 7],
          [14, 21],
          [32, 21],
          [32, 14],
          [22, 14],
          [22, 7],
        ],
        3
      )
      .gateV(34, 5, 9, 'A')
      .set(5, 7, 'S')
      .set(30, 21, '1')
      .coins([
        [18, 7],
        [14, 16],
        [26, 14],
        [37, 7],
      ])
      .set(40, 7, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 18.5, y: 3.5 },
          { x: 18.5, y: 24.5 },
        ],
        speed: 3.6,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 27.5, y: 24.5 },
          { x: 27.5, y: 3.5 },
        ],
        speed: 3.8,
        radius: 15,
        style: 'orb',
        phase: 0.5,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 14.5, y: 21.5 },
          { x: 31.5, y: 21.5 },
        ],
        speed: 3.3,
        radius: 14,
        style: 'slime',
      },
    ],
    '초록색 스위치(A)를 밟으면 길을 막고 있는 나무 장벽이 열립니다!'
  ),

  makeStage(
    '1-5',
    'forest',
    1,
    5,
    '에메랄드 대순환로',
    '숲의 마지막 관문! 좁은 길, 회전 오브 로터리, 가시 덤불을 돌파하세요!',
    192,
    28,
    new PathMapBuilder(48, 30)
      .road(
        [
          [5, 6],
          [24, 6],
          [24, 15],
        ],
        3
      )
      .circle(24, 15, 4.2)
      .road(
        [
          [24, 15],
          [42, 15],
          [42, 6],
          [32, 6],
          [32, 24],
          [8, 24],
          [8, 15],
          [24, 15],
        ],
        3
      )
      // Final road spur to Goal
      .road(
        [
          [42, 15],
          [42, 24],
        ],
        3
      )
      .hazards([
        [15, 5],
        [15, 25],
        [37, 14],
      ])
      .set(5, 6, 'S')
      .coins([
        [16, 6],
        [42, 7],
        [20, 24],
        [8, 16],
        [32, 20],
      ])
      .set(42, 24, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 24.5,
        cy: 15.5,
        radii: [1.8, 3.2],
        angularSpeed: 1.75,
        orbRadius: 12,
        style: 'orb',
        arms: 2,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 14.5, y: 3.5 },
          { x: 14.5, y: 27.5 },
        ],
        speed: 3.9,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 36.5, y: 27.5 },
          { x: 36.5, y: 3.5 },
        ],
        speed: 4.0,
        radius: 15,
        style: 'orb',
        phase: 0.4,
      },
    ]
  ),

  // =========================================================================
  // WORLD 2: GOLDEN DESERT RUINS (황금 사막 유적)
  // =========================================================================
  makeStage(
    '2-1',
    'desert',
    2,
    1,
    '오아시스 구불길',
    '황금 모래 언덕 사이로 굽이치는 사막 도로를 달려보세요!',
    196,
    24,
    new PathMapBuilder(46, 28)
      .road(
        [
          [5, 22],
          [5, 6],
          [16, 6],
          [16, 22],
          [28, 22],
          [28, 6],
          [40, 6],
          [40, 22],
        ],
        3
      )
      .set(5, 22, 'S')
      .coins([
        [10, 6],
        [16, 15],
        [28, 14],
        [35, 6],
      ])
      .set(40, 22, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 2.5, y: 11.5 },
          { x: 43.5, y: 11.5 },
        ],
        speed: 4.6,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 43.5, y: 17.5 },
          { x: 2.5, y: 17.5 },
        ],
        speed: 4.6,
        radius: 15,
        style: 'orb',
        phase: 0.5,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 22.5, y: 4.5 },
          { x: 22.5, y: 24.5 },
        ],
        speed: 3.5,
        radius: 14,
        style: 'scarab',
      },
    ]
  ),

  makeStage(
    '2-2',
    'desert',
    2,
    2,
    '톱날 협곡 도로',
    '길게 뻗은 사막 평행 도로를 가로지르는 회전 톱날을 피하세요!',
    200,
    25,
    new PathMapBuilder(48, 28)
      .road(
        [
          [5, 6],
          [42, 6],
          [42, 14],
          [7, 14],
          [7, 22],
          [42, 22],
        ],
        3
      )
      .set(5, 6, 'S')
      .coins([
        [18, 6],
        [33, 6],
        [25, 14],
        [18, 22],
        [33, 22],
      ])
      .set(42, 22, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 13.5, y: 3.5 },
          { x: 13.5, y: 24.5 },
        ],
        speed: 4.1,
        radius: 16,
        style: 'saw',
        phase: 0,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 21.5, y: 24.5 },
          { x: 21.5, y: 3.5 },
        ],
        speed: 4.3,
        radius: 16,
        style: 'saw',
        phase: 0.25,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 29.5, y: 3.5 },
          { x: 29.5, y: 24.5 },
        ],
        speed: 4.1,
        radius: 16,
        style: 'saw',
        phase: 0.5,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 37.5, y: 24.5 },
          { x: 37.5, y: 3.5 },
        ],
        speed: 4.4,
        radius: 16,
        style: 'saw',
        phase: 0.75,
      },
    ]
  ),

  makeStage(
    '2-3',
    'desert',
    2,
    3,
    '쌍둥이 유적 갈림길',
    '서쪽과 동쪽 유적 길을 돌아 A·B 스위치를 모두 누르세요!',
    204,
    28,
    new PathMapBuilder(48, 30)
      // Central hub to top Goal
      .road(
        [
          [24, 24],
          [24, 5],
        ],
        3
      )
      // West loop for Switch 1
      .road(
        [
          [24, 18],
          [7, 18],
          [7, 8],
          [17, 8],
          [17, 18],
        ],
        3
      )
      // East loop for Switch 2
      .road(
        [
          [24, 18],
          [41, 18],
          [41, 8],
          [31, 8],
          [31, 18],
        ],
        3
      )
      .gateH(12, 22, 26, 'A')
      .gateH(9, 22, 26, 'B')
      .set(24, 24, 'S')
      .set(7, 8, '1')
      .set(41, 8, '2')
      .coins([
        [12, 8],
        [7, 14],
        [36, 8],
        [41, 14],
        [24, 15],
      ])
      .set(24, 5, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 12.5, y: 5.5 },
          { x: 12.5, y: 22.5 },
        ],
        speed: 3.8,
        radius: 15,
        style: 'scarab',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 36.5, y: 22.5 },
          { x: 36.5, y: 5.5 },
        ],
        speed: 3.8,
        radius: 15,
        style: 'scarab',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 5.5, y: 18.5 },
          { x: 42.5, y: 18.5 },
        ],
        speed: 4.5,
        radius: 15,
        style: 'orb',
        phase: 0.3,
      },
    ]
  ),

  makeStage(
    '2-4',
    'desert',
    2,
    4,
    '모래폭풍 가속로',
    '가속 발판이 깔린 사막 대각선 고속도로를 질주하세요!',
    208,
    24,
    new PathMapBuilder(50, 30)
      .road(
        [
          [5, 24],
          [16, 13],
          [26, 23],
          [36, 13],
          [44, 21],
          [44, 7],
          [31, 7],
          [22, 16],
          [12, 6],
          [5, 6],
        ],
        3
      )
      .road(
        [
          [10, 19],
          [14, 15],
        ],
        2,
        'F'
      )
      .road(
        [
          [30, 19],
          [34, 15],
        ],
        2,
        'F'
      )
      .hazards([
        [26, 24],
        [37, 6],
      ])
      .set(5, 24, 'S')
      .coins([
        [16, 13],
        [26, 22],
        [44, 14],
        [22, 16],
        [10, 6],
      ])
      .set(5, 6, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 16.5, y: 4.5 },
          { x: 16.5, y: 26.5 },
        ],
        speed: 4.2,
        radius: 15,
        style: 'saw',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 31.5, y: 26.5 },
          { x: 31.5, y: 4.5 },
        ],
        speed: 4.2,
        radius: 15,
        style: 'saw',
        phase: 0.5,
      },
      {
        type: 'orbit',
        cx: 22.5,
        cy: 16.5,
        radii: [2.4],
        angularSpeed: 2.2,
        orbRadius: 12,
        style: 'spike',
        arms: 2,
      },
    ],
    '황금 가속 타일 위에서는 속도가 순간 빨라집니다! 미리 코너를 대비하세요.'
  ),

  makeStage(
    '2-5',
    'desert',
    2,
    5,
    '파라오의 나선 신전',
    '거대한 사막 나선 도로의 중심 신전까지 코인 6개를 모아 돌파하세요!',
    212,
    30,
    new PathMapBuilder(50, 32)
      .road(
        [
          [5, 5],
          [44, 5],
          [44, 26],
          [6, 26],
          [6, 11],
          [37, 11],
          [37, 20],
          [14, 20],
          [14, 16],
          [26, 16],
        ],
        3
      )
      .circle(26, 16, 2.5)
      .set(5, 5, 'S')
      .coins([
        [25, 5],
        [44, 16],
        [25, 26],
        [6, 18],
        [25, 11],
        [24, 20],
      ])
      .set(26, 16, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 18.5, y: 3.5 },
          { x: 18.5, y: 28.5 },
        ],
        speed: 4.3,
        radius: 15,
        style: 'orb',
        phase: 0,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 32.5, y: 28.5 },
          { x: 32.5, y: 3.5 },
        ],
        speed: 4.3,
        radius: 15,
        style: 'orb',
        phase: 0.4,
      },
      {
        type: 'orbit',
        cx: 26.5,
        cy: 16.5,
        radii: [3.2],
        angularSpeed: 1.85,
        orbRadius: 12,
        style: 'spike',
        arms: 2,
      },
    ]
  ),

  // =========================================================================
  // WORLD 3: CRYSTAL ICE CAVERN (수정 얼음 동굴)
  // =========================================================================
  makeStage(
    '3-1',
    'ice',
    3,
    1,
    '서리 레이저 회랑',
    '레이저 앞 원형 회차로에서 선회하며 발사 타이밍을 기다리세요!',
    208,
    26,
    new PathMapBuilder(48, 28)
      .road(
        [
          [5, 14],
          [14, 14],
        ],
        3
      )
      .circle(14, 14, 3.2)
      .road(
        [
          [14, 14],
          [26, 14],
        ],
        3
      )
      .circle(26, 14, 3.2)
      .road(
        [
          [26, 14],
          [38, 14],
          [38, 6],
          [14, 6],
          [14, 14],
        ],
        3
      )
      .road(
        [
          [38, 14],
          [43, 14],
        ],
        3
      )
      .set(5, 14, 'S')
      .coins([
        [14, 11],
        [26, 17],
        [26, 6],
        [38, 10],
      ])
      .set(43, 14, 'G')
      .build(),
    [
      {
        type: 'laser',
        x1: 20.0,
        y1: 12.0,
        x2: 20.0,
        y2: 16.5,
        period: 2.8,
        onDuration: 1.1,
        phase: 0,
      },
      {
        type: 'laser',
        x1: 32.5,
        y1: 12.0,
        x2: 32.5,
        y2: 16.5,
        period: 2.8,
        onDuration: 1.1,
        phase: 1.4,
      },
      {
        type: 'laser',
        x1: 26.0,
        y1: 4.5,
        x2: 26.0,
        y2: 8.5,
        period: 2.6,
        onDuration: 1.0,
        phase: 0.7,
      },
    ],
    '멈출 수 없으니 레이저가 켜져 있을 땐 앞쪽 원형 광장을 빙글 돌며 기다리세요!'
  ),

  makeStage(
    '3-2',
    'ice',
    3,
    2,
    '빙하 지그재그 길',
    '설원 사이 좁아진 2칸 빙하 도로! 정교한 호흡으로 꺾어 나가세요.',
    212,
    26,
    new PathMapBuilder(48, 30)
      .road(
        [
          [5, 6],
          [20, 6],
          [20, 14],
          [9, 14],
          [9, 23],
          [26, 23],
          [26, 8],
          [38, 8],
          [38, 23],
          [43, 23],
        ],
        2
      )
      // Give generous 3x3 start and goal pads
      .rect(4, 5, 6, 7)
      .rect(42, 22, 44, 24)
      .set(5, 6, 'S')
      .coins([
        [16, 6],
        [14, 14],
        [18, 23],
        [32, 8],
        [38, 17],
      ])
      .set(43, 23, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 14.5, y: 3.5 },
          { x: 14.5, y: 26.5 },
        ],
        speed: 3.9,
        radius: 14,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 32.5, y: 26.5 },
          { x: 32.5, y: 3.5 },
        ],
        speed: 4.1,
        radius: 14,
        style: 'orb',
        phase: 0.5,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 6.5, y: 18.5 },
          { x: 42.5, y: 18.5 },
        ],
        speed: 4.3,
        radius: 14,
        style: 'drone',
      },
    ]
  ),

  makeStage(
    '3-3',
    'ice',
    3,
    3,
    '수정 교차로',
    '회전 수정이 돌고 있는 세 개의 얼음 로터리를 연달아 통과하세요!',
    215,
    27,
    new PathMapBuilder(50, 28)
      .road(
        [
          [5, 14],
          [44, 14],
        ],
        3
      )
      .circle(14, 14, 4.5)
      .circle(26, 14, 4.5)
      .circle(38, 14, 4.5)
      .set(5, 14, 'S')
      .coins([
        [14, 10],
        [14, 18],
        [26, 10],
        [26, 18],
        [38, 10],
        [38, 18],
      ])
      .set(44, 14, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 14.5,
        cy: 14.5,
        radii: [1.6, 3.0],
        angularSpeed: 1.9,
        orbRadius: 12,
        style: 'ice',
        arms: 2,
      },
      {
        type: 'orbit',
        cx: 26.5,
        cy: 14.5,
        radii: [1.6, 3.0],
        angularSpeed: -2.0,
        orbRadius: 12,
        style: 'ice',
        arms: 2,
      },
      {
        type: 'orbit',
        cx: 38.5,
        cy: 14.5,
        radii: [1.6, 3.0],
        angularSpeed: 1.9,
        orbRadius: 12,
        style: 'ice',
        arms: 2,
      },
    ]
  ),

  makeStage(
    '3-4',
    'ice',
    3,
    4,
    '설원 드론 하이웨이',
    '격자형 설원 도로를 순찰하는 얼음 드론과 레이저를 뚫으세요!',
    218,
    28,
    new PathMapBuilder(48, 30)
      .road(
        [
          [6, 6],
          [41, 6],
          [41, 23],
          [6, 23],
          [6, 6],
        ],
        3
      )
      .road(
        [
          [6, 15],
          [41, 15],
        ],
        3
      )
      .road(
        [
          [18, 6],
          [18, 23],
        ],
        3
      )
      .road(
        [
          [30, 6],
          [30, 23],
        ],
        3
      )
      .set(6, 6, 'S')
      .coins([
        [24, 6],
        [41, 10],
        [24, 15],
        [6, 19],
        [24, 23],
        [36, 15],
      ])
      .set(41, 23, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 18.5, y: 6.5 },
          { x: 18.5, y: 23.5 },
        ],
        speed: 4.5,
        radius: 14,
        style: 'drone',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 30.5, y: 23.5 },
          { x: 30.5, y: 6.5 },
        ],
        speed: 4.5,
        radius: 14,
        style: 'drone',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 6.5, y: 15.5 },
          { x: 41.5, y: 15.5 },
        ],
        speed: 4.9,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'laser',
        x1: 12.0,
        y1: 4.5,
        x2: 12.0,
        y2: 8.5,
        period: 2.6,
        onDuration: 1.0,
        phase: 0.2,
      },
      {
        type: 'laser',
        x1: 35.5,
        y1: 21.5,
        x2: 35.5,
        y2: 25.5,
        period: 2.6,
        onDuration: 1.0,
        phase: 1.5,
      },
    ]
  ),

  makeStage(
    '3-5',
    'ice',
    3,
    5,
    '영하의 대장정',
    '스위치 우회로, 서리 레이저 다리, 수정 로터리까지 총동원되는 빙하 보스 코스!',
    224,
    32,
    new PathMapBuilder(52, 32)
      .road(
        [
          [5, 8],
          [22, 8],
          [32, 18],
          [46, 18],
        ],
        3
      )
      // North switch loop
      .road(
        [
          [22, 8],
          [36, 8],
          [44, 8],
          [44, 18],
        ],
        3
      )
      // South coin loop
      .road(
        [
          [12, 8],
          [12, 24],
          [32, 24],
          [32, 18],
        ],
        3
      )
      .circle(22, 24, 3.6)
      .gateV(40, 16, 20, 'A')
      .gateH(13, 42, 46, 'A')
      .set(5, 8, 'S')
      .set(40, 8, '1')
      .coins([
        [28, 8],
        [12, 18],
        [22, 21],
        [22, 27],
        [32, 18],
        [43, 18],
      ])
      .set(46, 18, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 22.5,
        cy: 24.5,
        radii: [2.2],
        angularSpeed: 2.3,
        orbRadius: 12,
        style: 'ice',
        arms: 2,
      },
      {
        type: 'laser',
        x1: 17.5,
        y1: 6.0,
        x2: 17.5,
        y2: 10.5,
        period: 2.6,
        onDuration: 1.0,
        phase: 0,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 28.5, y: 4.5 },
          { x: 28.5, y: 27.5 },
        ],
        speed: 4.4,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 35.5, y: 27.5 },
          { x: 35.5, y: 4.5 },
        ],
        speed: 4.4,
        radius: 15,
        style: 'drone',
        phase: 0.5,
      },
    ]
  ),

  // =========================================================================
  // WORLD 4: MAGMA VOLCANO FORTRESS (마그마 화산 요새)
  // =========================================================================
  makeStage(
    '4-1',
    'volcano',
    4,
    1,
    '용암 석교',
    '끓어오르는 용암 지대 위의 좁은 돌다리를 건너세요!',
    216,
    25,
    new PathMapBuilder(48, 28)
      .road(
        [
          [5, 22],
          [16, 22],
          [16, 7],
          [28, 7],
          [28, 21],
          [42, 21],
          [42, 7],
        ],
        2
      )
      .rect(4, 21, 6, 23)
      .rect(41, 6, 43, 8)
      // Side coin alcoves
      .road(
        [
          [16, 14],
          [9, 14],
          [9, 7],
          [16, 7],
        ],
        2
      )
      .set(5, 22, 'S')
      .coins([
        [9, 10],
        [22, 7],
        [28, 15],
        [36, 21],
        [42, 13],
      ])
      .set(42, 7, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 6.5, y: 11.5 },
          { x: 44.5, y: 11.5 },
        ],
        speed: 4.6,
        radius: 14,
        style: 'magma',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 44.5, y: 17.5 },
          { x: 6.5, y: 17.5 },
        ],
        speed: 4.6,
        radius: 14,
        style: 'magma',
        phase: 0.5,
      },
    ]
  ),

  makeStage(
    '4-2',
    'volcano',
    4,
    2,
    '화염 바 로터리',
    '거대한 회전 화염 바가 도는 세 개의 화산 원형 투기장을 통과하세요!',
    220,
    28,
    new PathMapBuilder(52, 30)
      .road(
        [
          [5, 15],
          [46, 15],
        ],
        3
      )
      .circle(15, 15, 5.0)
      .circle(28, 15, 5.0)
      .circle(41, 15, 5.0)
      .set(5, 15, 'S')
      .coins([
        [15, 11],
        [15, 19],
        [28, 11],
        [28, 19],
        [41, 11],
        [41, 19],
      ])
      .set(46, 15, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 15.5,
        cy: 15.5,
        radii: [1.3, 2.5, 3.7],
        angularSpeed: 1.55,
        orbRadius: 12,
        style: 'fire',
        arms: 2,
      },
      {
        type: 'orbit',
        cx: 28.5,
        cy: 15.5,
        radii: [1.3, 2.5, 3.7],
        angularSpeed: -1.65,
        orbRadius: 12,
        style: 'fire',
        arms: 2,
      },
      {
        type: 'orbit',
        cx: 41.5,
        cy: 15.5,
        radii: [1.3, 2.5, 3.7],
        angularSpeed: 1.55,
        orbRadius: 12,
        style: 'fire',
        arms: 2,
      },
    ]
  ),

  makeStage(
    '4-3',
    'volcano',
    4,
    3,
    '이중 방화문 요새',
    '북쪽 용암 능선과 남쪽 다리의 스위치를 모두 눌러 요새를 탈출하세요!',
    224,
    32,
    new PathMapBuilder(50, 32)
      .road(
        [
          [5, 16],
          [44, 16],
        ],
        3
      )
      // North ridge loop (Switch 1)
      .road(
        [
          [14, 16],
          [14, 6],
          [32, 6],
          [32, 16],
        ],
        3
      )
      // South bridge loop (Switch 2)
      .road(
        [
          [14, 16],
          [14, 26],
          [32, 26],
          [32, 16],
        ],
        3
      )
      .gateV(36, 14, 18, 'A')
      .gateV(40, 14, 18, 'B')
      .set(5, 16, 'S')
      .set(23, 6, '1')
      .set(23, 26, '2')
      .coins([
        [14, 10],
        [32, 10],
        [14, 22],
        [32, 22],
        [23, 16],
        [42, 16],
      ])
      .set(44, 16, 'G')
      .build(),
    [
      {
        type: 'laser',
        x1: 19.0,
        y1: 4.5,
        x2: 19.0,
        y2: 8.5,
        period: 2.5,
        onDuration: 1.0,
        phase: 0,
      },
      {
        type: 'laser',
        x1: 27.5,
        y1: 24.5,
        x2: 27.5,
        y2: 28.5,
        period: 2.5,
        onDuration: 1.0,
        phase: 1.25,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 23.5, y: 10.5 },
          { x: 23.5, y: 22.5 },
        ],
        speed: 4.2,
        radius: 15,
        style: 'magma',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 11.5, y: 16.5 },
          { x: 34.5, y: 16.5 },
        ],
        speed: 4.6,
        radius: 15,
        style: 'saw',
      },
    ]
  ),

  makeStage(
    '4-4',
    'volcano',
    4,
    4,
    '용광로 고속도로',
    '가속 레일 위를 가로지르는 고속 톱날 군단! 타이밍 싸움입니다!',
    228,
    26,
    new PathMapBuilder(52, 28)
      .road(
        [
          [5, 6],
          [46, 6],
          [46, 14],
          [7, 14],
          [7, 22],
          [46, 22],
        ],
        3
      )
      .road(
        [
          [14, 6],
          [22, 6],
        ],
        3,
        'F'
      )
      .road(
        [
          [28, 14],
          [20, 14],
        ],
        3,
        'F'
      )
      .road(
        [
          [24, 22],
          [34, 22],
        ],
        3,
        'F'
      )
      .set(5, 6, 'S')
      .coins([
        [18, 6],
        [36, 6],
        [24, 14],
        [18, 22],
        [36, 22],
      ])
      .set(46, 22, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 13.5, y: 3.5 },
          { x: 13.5, y: 24.5 },
        ],
        speed: 4.9,
        radius: 16,
        style: 'saw',
        phase: 0,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 21.5, y: 24.5 },
          { x: 21.5, y: 3.5 },
        ],
        speed: 4.9,
        radius: 16,
        style: 'saw',
        phase: 0.2,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 29.5, y: 3.5 },
          { x: 29.5, y: 24.5 },
        ],
        speed: 4.9,
        radius: 16,
        style: 'saw',
        phase: 0.4,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 37.5, y: 24.5 },
          { x: 37.5, y: 3.5 },
        ],
        speed: 4.9,
        radius: 16,
        style: 'saw',
        phase: 0.6,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 42.5, y: 3.5 },
          { x: 42.5, y: 24.5 },
        ],
        speed: 4.7,
        radius: 15,
        style: 'magma',
        phase: 0.8,
      },
    ]
  ),

  makeStage(
    '4-5',
    'volcano',
    4,
    5,
    '화산 분화구 결전',
    '4갈래 화염 코어를 중심으로 둘러싼 화산 둘레길! 극한의 팀워크를 발휘하세요!',
    234,
    34,
    new PathMapBuilder(52, 34)
      // Outer volcano rim ring
      .road(
        [
          [7, 6],
          [44, 6],
          [44, 27],
          [7, 27],
          [7, 6],
        ],
        3
      )
      // Cross bridges through central crater
      .road(
        [
          [7, 17],
          [44, 17],
        ],
        3
      )
      .road(
        [
          [26, 6],
          [26, 27],
        ],
        3
      )
      .circle(26, 17, 6.0)
      .set(7, 6, 'S')
      .coins([
        [26, 6],
        [44, 11],
        [44, 22],
        [26, 27],
        [7, 22],
        [22, 14],
        [30, 20],
      ])
      .set(44, 27, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 26.5,
        cy: 17.5,
        radii: [1.5, 2.8, 4.1, 5.4],
        angularSpeed: 1.35,
        orbRadius: 12,
        style: 'fire',
        arms: 4,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 15.5, y: 3.5 },
          { x: 15.5, y: 30.5 },
        ],
        speed: 4.8,
        radius: 15,
        style: 'magma',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 36.5, y: 30.5 },
          { x: 36.5, y: 3.5 },
        ],
        speed: 4.8,
        radius: 15,
        style: 'magma',
        phase: 0.5,
      },
    ]
  ),

  // =========================================================================
  // WORLD 5: STARLIGHT SPACE STATION (별빛 우주 정거장)
  // =========================================================================
  makeStage(
    '5-1',
    'space',
    5,
    1,
    '워프 스타로드',
    '단절된 우주 통로 사이를 워프 포탈로 건너뛰세요! 진행 방향이 그대로 유지됩니다.',
    222,
    26,
    new PathMapBuilder(50, 30)
      // Sector 1 (top-left)
      .road(
        [
          [5, 7],
          [20, 7],
          [20, 12],
          [12, 12],
        ],
        3
      )
      // Sector 2 (top-right)
      .road(
        [
          [29, 7],
          [44, 7],
          [44, 13],
          [34, 13],
        ],
        3
      )
      // Sector 3 (bottom-left)
      .road(
        [
          [6, 22],
          [21, 22],
          [21, 18],
          [11, 18],
        ],
        3
      )
      // Sector 4 (bottom-right)
      .road(
        [
          [28, 22],
          [44, 22],
          [44, 18],
          [35, 18],
        ],
        3
      )
      // Bridge between Sector 3 and 4 locked by Switch 1
      .road(
        [
          [21, 22],
          [28, 22],
        ],
        3
      )
      .gateV(25, 20, 24, 'A')
      .set(5, 7, 'S')
      .set(14, 12, 'P')
      .set(31, 7, 'P')
      .set(44, 12, 'Q')
      .set(8, 22, 'Q')
      .set(12, 18, '1')
      .coins([
        [15, 7],
        [38, 7],
        [18, 22],
        [36, 18],
      ])
      .set(44, 22, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 37.5, y: 4.5 },
          { x: 37.5, y: 15.5 },
        ],
        speed: 3.6,
        radius: 14,
        style: 'drone',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 16.5, y: 16.5 },
          { x: 16.5, y: 25.5 },
        ],
        speed: 3.6,
        radius: 14,
        style: 'orb',
      },
      {
        type: 'orbit',
        cx: 35.5,
        cy: 22.5,
        radii: [2.2],
        angularSpeed: 2.3,
        orbRadius: 12,
        style: 'plasma',
        arms: 2,
      },
    ],
    '같은 색 워프 포탈로 들어가면 반대편 구역으로 순간이동합니다! 나올 때 벽에 부딪히지 않게 방향을 맞추세요.'
  ),

  makeStage(
    '5-2',
    'space',
    5,
    2,
    '궤도 링 정거장',
    '두 개의 우주 궤도 링 사이를 워프하며 플라즈마 회전을 돌파하세요!',
    228,
    28,
    new PathMapBuilder(52, 30)
      // Left orbital ring
      .road(
        [
          [6, 7],
          [22, 7],
          [22, 23],
          [6, 23],
          [6, 7],
        ],
        3
      )
      // Right orbital ring
      .road(
        [
          [30, 7],
          [46, 7],
          [46, 23],
          [30, 23],
          [30, 7],
        ],
        3
      )
      .set(6, 7, 'S')
      .set(22, 15, 'P')
      .set(30, 15, 'P')
      .coins([
        [14, 7],
        [14, 23],
        [6, 15],
        [38, 7],
        [38, 23],
        [46, 15],
      ])
      .set(46, 23, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 14.5,
        cy: 15.5,
        radii: [2.4, 4.2, 6.2, 8.0],
        angularSpeed: 1.4,
        orbRadius: 12,
        style: 'plasma',
        arms: 2,
      },
      {
        type: 'orbit',
        cx: 38.5,
        cy: 15.5,
        radii: [2.4, 4.2, 6.2, 8.0],
        angularSpeed: -1.4,
        orbRadius: 12,
        style: 'plasma',
        arms: 2,
      },
    ]
  ),

  makeStage(
    '5-3',
    'space',
    5,
    3,
    '보안 레이저 통로',
    '연속 점멸하는 우주 보안 레이저를 뚫고 A 스위치를 작동시키세요!',
    232,
    30,
    new PathMapBuilder(52, 30)
      .road(
        [
          [5, 8],
          [46, 8],
          [46, 22],
          [8, 22],
          [8, 15],
          [28, 15],
          [28, 8],
        ],
        3
      )
      // Circular wait loops before lasers
      .circle(14, 8, 3.0)
      .circle(34, 8, 3.0)
      .circle(26, 22, 3.0)
      .gateH(15, 44, 48, 'A')
      .set(5, 8, 'S')
      .set(12, 15, '1')
      .coins([
        [24, 8],
        [42, 8],
        [36, 22],
        [16, 22],
        [22, 15],
      ])
      .set(46, 22, 'G')
      .build(),
    [
      {
        type: 'laser',
        x1: 20.0,
        y1: 6.0,
        x2: 20.0,
        y2: 10.5,
        period: 2.4,
        onDuration: 1.0,
        phase: 0,
      },
      {
        type: 'laser',
        x1: 40.0,
        y1: 6.0,
        x2: 40.0,
        y2: 10.5,
        period: 2.4,
        onDuration: 1.0,
        phase: 0.8,
      },
      {
        type: 'laser',
        x1: 31.5,
        y1: 20.0,
        x2: 31.5,
        y2: 24.5,
        period: 2.4,
        onDuration: 1.0,
        phase: 1.6,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 18.5, y: 12.5 },
          { x: 18.5, y: 25.5 },
        ],
        speed: 4.5,
        radius: 14,
        style: 'drone',
      },
    ]
  ),

  makeStage(
    '5-4',
    'space',
    5,
    4,
    '성간 대각선 트랙',
    '별빛을 가르는 초고속 대각선 우주 활주로와 워프 점프!',
    238,
    28,
    new PathMapBuilder(54, 32)
      .road(
        [
          [5, 26],
          [19, 12],
          [31, 24],
          [45, 10],
          [48, 10],
        ],
        3
      )
      .road(
        [
          [6, 8],
          [18, 20],
          [30, 8],
          [44, 22],
          [48, 22],
        ],
        3
      )
      // Turbo boosts on diagonal straightaways
      .road(
        [
          [10, 21],
          [15, 16],
        ],
        2,
        'F'
      )
      .road(
        [
          [35, 20],
          [41, 14],
        ],
        2,
        'F'
      )
      .set(5, 26, 'S')
      .set(47, 10, 'P')
      .set(8, 10, 'P')
      .coins([
        [19, 12],
        [31, 24],
        [18, 20],
        [30, 8],
        [40, 18],
      ])
      .set(48, 22, 'G')
      .build(),
    [
      {
        type: 'patrol',
        waypoints: [
          { x: 19.5, y: 4.5 },
          { x: 19.5, y: 28.5 },
        ],
        speed: 4.9,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 31.5, y: 28.5 },
          { x: 31.5, y: 4.5 },
        ],
        speed: 4.9,
        radius: 15,
        style: 'orb',
        phase: 0.5,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 40.5, y: 4.5 },
          { x: 40.5, y: 28.5 },
        ],
        speed: 5.0,
        radius: 15,
        style: 'saw',
        phase: 0.25,
      },
    ]
  ),

  makeStage(
    '5-5',
    'space',
    5,
    5,
    '은하 최종 항로',
    '모든 기믹이 총집결된 54x34 초대형 우주 코스! 최강의 협동 팀워크를 증명하세요!',
    244,
    38,
    new PathMapBuilder(54, 34)
      // Outer grand track
      .road(
        [
          [5, 6],
          [24, 6],
          [24, 17],
          [6, 17],
          [6, 28],
          [24, 28],
        ],
        3
      )
      // East wing (linked via Portal P & gated bridge)
      .road(
        [
          [30, 6],
          [48, 6],
          [48, 17],
          [32, 17],
          [32, 28],
          [48, 28],
        ],
        3
      )
      // Central bridge between West and East (Switch A & B)
      .road(
        [
          [24, 17],
          [32, 17],
        ],
        3
      )
      .road(
        [
          [24, 28],
          [32, 28],
        ],
        3
      )
      .circle(15, 17, 3.8)
      .circle(40, 17, 3.8)
      .gateV(28, 15, 19, 'A')
      .gateV(28, 26, 30, 'B')
      .set(5, 6, 'S')
      .set(24, 10, 'P')
      .set(32, 6, 'P')
      .set(46, 6, '1')
      .set(10, 28, '2')
      .coins([
        [15, 6],
        [15, 14],
        [6, 22],
        [18, 28],
        [40, 6],
        [40, 14],
        [36, 28],
        [48, 11],
      ])
      .set(48, 28, 'G')
      .build(),
    [
      {
        type: 'orbit',
        cx: 15.5,
        cy: 17.5,
        radii: [2.2],
        angularSpeed: 2.1,
        orbRadius: 12,
        style: 'plasma',
        arms: 2,
      },
      {
        type: 'orbit',
        cx: 40.5,
        cy: 17.5,
        radii: [2.2, 3.4],
        angularSpeed: -1.9,
        orbRadius: 12,
        style: 'fire',
        arms: 2,
      },
      {
        type: 'laser',
        x1: 11.5,
        y1: 26.0,
        x2: 11.5,
        y2: 30.5,
        period: 2.5,
        onDuration: 1.0,
        phase: 0,
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 20.5, y: 3.5 },
          { x: 20.5, y: 30.5 },
        ],
        speed: 4.8,
        radius: 15,
        style: 'orb',
      },
      {
        type: 'patrol',
        waypoints: [
          { x: 35.5, y: 30.5 },
          { x: 35.5, y: 3.5 },
        ],
        speed: 4.9,
        radius: 15,
        style: 'drone',
        phase: 0.5,
      },
    ]
  ),
];

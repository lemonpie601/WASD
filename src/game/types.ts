export type DirKey = 'W' | 'A' | 'S' | 'D';

export const ALL_KEYS: DirKey[] = ['W', 'A', 'S', 'D'];

export type WorldId = 'forest' | 'desert' | 'ice' | 'volcano' | 'space' | 'hell';

export type ShuffleMode = 'fixed' | 'per-stage' | 'per-death';

export type GameMode = 'local' | 'online';

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  accent: string;
  avatar: string;
  assignedKeys: DirKey[];
  isHost: boolean;
  connected: boolean;
}

export const PLAYER_PALETTE = [
  { color: '#E67A73', accent: '#FCE8E6', label: 'P1', avatar: '🐿️' },
  { color: '#64A8D8', accent: '#E4F2FC', label: 'P2', avatar: '🐸' },
  { color: '#6DBB7C', accent: '#E5F6E8', label: 'P3', avatar: '🐱' },
  { color: '#E8B14F', accent: '#FDF3DC', label: 'P4', avatar: '🦊' },
] as const;

export interface PatrolObstacle {
  type: 'patrol';
  waypoints: Array<{ x: number; y: number }>; // in tile coordinates (center of tile = col + 0.5)
  speed: number; // tiles per second
  radius: number; // in pixels
  style: 'orb' | 'slime' | 'saw' | 'scarab' | 'drone' | 'magma';
  phase?: number; // initial offset 0..1
  loop?: boolean; // loop vs ping-pong
}

export interface OrbitObstacle {
  type: 'orbit';
  cx: number; // tile x
  cy: number; // tile y
  radii: number[]; // list of radii in tiles for each orb
  angularSpeed: number; // radians per second
  phase?: number;
  orbRadius: number; // px
  style: 'fire' | 'ice' | 'plasma' | 'spike' | 'orb';
  arms?: number;
}

export interface LaserObstacle {
  type: 'laser';
  x1: number; // tile coords
  y1: number;
  x2: number;
  y2: number;
  period: number;
  onDuration: number;
  phase?: number;
  color?: string;
}

export type DynamicObstacle = PatrolObstacle | OrbitObstacle | LaserObstacle;

export interface StageDefinition {
  id: string; // e.g. '1-1'
  world: WorldId;
  worldIndex: number; // 1..5
  stageIndex: number; // 1..5
  name: string;
  subtitle: string;
  speed: number; // pixels per second (base speed)
  parTime: number; // seconds for 3-star speed rating
  grid: string[]; // variable rows x cols (large scrolling maps!)
  obstacles: DynamicObstacle[];
  tip?: string;
}

export interface WorldTheme {
  id: WorldId;
  index: number;
  name: string;
  englishName: string;
  description: string;
  badgeColor: string;
  bgGradient: [string, string];
  // Outer deadly terrain ('#')
  terrainBase: string;
  terrainAlt: string;
  terrainPatch: string;
  terrainEdge: string;
  // Safe carved road ('.')
  roadBase: string;
  roadAlt: string;
  roadLip: string;
  roadPebble: string;
  // Hazards & atmosphere
  hazardColor: string;
  hazardGlow: string;
  sunbeamColor: string;
  decorType: 'forest' | 'desert' | 'ice' | 'volcano' | 'space' | 'hell';
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'star' | 'square' | 'ring';
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface EmoteBubble {
  id: string;
  playerId: string;
  playerName: string;
  color: string;
  text: string;
  createdAt: number;
}

export type PlayPhase = 'ready' | 'playing' | 'dead' | 'cleared';

export interface StageProgress {
  cleared: boolean;
  bestTime: number | null;
  minDeaths: number | null;
  stars: number; // 1..3
}

export interface NetworkStateSnapshot {
  stageIdx: number;
  phase: PlayPhase;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  moving: boolean;
  simTime: number;
  stageTime: number;
  deaths: number;
  collectedCoins: number[];
  switchA: boolean;
  switchB: boolean;
  activeKeys: DirKey[];
  conflictAxis: 'none' | 'x' | 'y' | 'both';
  speedBoost: number;
  deathReason?: string;
  portalFlash?: number;
}

export type NetMessage =
  | { type: 'join'; name: string; playerId: string }
  | {
      type: 'lobby';
      roomCode: string;
      roomTitle?: string;
      isPublic: boolean;
      players: PlayerInfo[];
      stageIdx: number;
      shuffleMode: ShuffleMode;
      started: boolean;
      speedMultiplier: number;
    }
  | { type: 'input'; playerId: string; key: DirKey; down: boolean }
  | { type: 'state'; snapshot: NetworkStateSnapshot }
  | {
      type: 'event';
      kind: 'coin' | 'death' | 'clear' | 'switch' | 'portal' | 'start' | 'shuffle';
      x?: number;
      y?: number;
      reason?: string;
    }
  | { type: 'emote'; playerId: string; text: string }
  | { type: 'request_restart' }
  | { type: 'kick'; reason: string };

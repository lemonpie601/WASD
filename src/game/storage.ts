import { StageProgress } from './types';

const PROGRESS_KEY = 'wasd_soli_progress_v1';
const NAME_KEY = 'wasd_soli_nickname_v1';

export type ProgressMap = Record<string, StageProgress>;

export function loadProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ProgressMap;
  } catch {
    return {};
  }
}

export function saveStageResult(
  stageId: string,
  time: number,
  deaths: number,
  parTime: number
): ProgressMap {
  const map = loadProgress();
  const prev = map[stageId];

  // Star rating: 1 star for clearing, 2 stars if deaths <= 3 or time <= par*1.5, 3 stars if deaths === 0 && time <= parTime*1.15
  let stars = 1;
  if (deaths <= 3 || time <= parTime * 1.4) stars = 2;
  if (deaths === 0 && time <= parTime * 1.2) stars = 3;

  map[stageId] = {
    cleared: true,
    bestTime: prev?.bestTime != null ? Math.min(prev.bestTime, time) : time,
    minDeaths: prev?.minDeaths != null ? Math.min(prev.minDeaths, deaths) : deaths,
    stars: Math.max(prev?.stars ?? 0, stars),
  };

  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
  return map;
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveNickname(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}

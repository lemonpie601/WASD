import { ALL_KEYS, DirKey, PlayerInfo } from './types';

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Randomly distributes W, A, S, D among 1..4 players.
 * - 1 player: all 4 keys
 * - 2 players: 2 keys each
 * - 3 players: one player gets 2 keys, two players get 1 key each
 * - 4 players: 1 key each
 */
export function distributeRandomKeys(
  players: PlayerInfo[],
  avoidExactRepeat = true
): PlayerInfo[] {
  const count = Math.min(Math.max(players.length, 1), 4);
  if (count === 1) {
    return players.map((p) => ({ ...p, assignedKeys: [...ALL_KEYS] }));
  }

  const prevSignature = players
    .map((p) => `${p.id}:${[...p.assignedKeys].sort().join('')}`)
    .join('|');

  let result: PlayerInfo[] = players;

  for (let attempt = 0; attempt < 12; attempt++) {
    const shuffledKeys = shuffleArray(ALL_KEYS);
    const buckets: DirKey[][] = Array.from({ length: count }, () => []);

    if (count === 2) {
      buckets[0] = [shuffledKeys[0], shuffledKeys[1]];
      buckets[1] = [shuffledKeys[2], shuffledKeys[3]];
    } else if (count === 3) {
      // Pick which player gets 2 keys randomly
      const bonusIdx = Math.floor(Math.random() * 3);
      let cursor = 0;
      for (let i = 0; i < 3; i++) {
        buckets[i].push(shuffledKeys[cursor++]);
        if (i === bonusIdx) {
          buckets[i].push(shuffledKeys[cursor++]);
        }
      }
    } else {
      for (let i = 0; i < 4; i++) {
        buckets[i] = [shuffledKeys[i]];
      }
    }

    // Keep key order tidy (W, A, S, D order)
    const keyOrder: Record<DirKey, number> = { W: 0, A: 1, S: 2, D: 3 };
    result = players.map((p, idx) => ({
      ...p,
      assignedKeys:
        idx < count
          ? [...buckets[idx]].sort((a, b) => keyOrder[a] - keyOrder[b])
          : [],
    }));

    if (!avoidExactRepeat) break;
    const nextSignature = result
      .map((p) => `${p.id}:${[...p.assignedKeys].sort().join('')}`)
      .join('|');
    if (nextSignature !== prevSignature) break;
  }

  return result;
}

export function getKeyOwner(
  players: PlayerInfo[],
  key: DirKey
): PlayerInfo | undefined {
  return players.find((p) => p.assignedKeys.includes(key));
}

export const KEY_ARROWS: Record<DirKey, string> = {
  W: '↑',
  A: '←',
  S: '↓',
  D: '→',
};

export const KEY_LABELS: Record<DirKey, string> = {
  W: '위',
  A: '왼쪽',
  S: '아래',
  D: '오른쪽',
};

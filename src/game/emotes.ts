export interface EmoteDef {
  id: string;
  text: string;
  shortLabel: string;
  keyCode?: string; // KeyboardEvent.code
  keyHint?: string; // Display badge
  category: 'dir' | 'coop' | 'friendly' | 'spicy';
  privateOnly?: boolean;
}

export const EMOTE_LIST: EmoteDef[] = [
  // Directional Callouts (1~4)
  { id: 'up', text: '위! ↑', shortLabel: '위 ↑', keyCode: 'Digit1', keyHint: '1', category: 'dir' },
  { id: 'down', text: '아래! ↓', shortLabel: '아래 ↓', keyCode: 'Digit2', keyHint: '2', category: 'dir' },
  { id: 'left', text: '왼쪽! ←', shortLabel: '왼쪽 ←', keyCode: 'Digit3', keyHint: '3', category: 'dir' },
  { id: 'right', text: '오른쪽! →', shortLabel: '오른쪽 →', keyCode: 'Digit4', keyHint: '4', category: 'dir' },

  // Co-op Tactical Callouts (5~8)
  { id: 'diag', text: '대각선! ↗️', shortLabel: '대각선 ↗️', keyCode: 'Digit5', keyHint: '5', category: 'coop' },
  { id: 'wait', text: '잠깐! ✋', shortLabel: '잠깐 ✋', keyCode: 'Digit6', keyHint: '6', category: 'coop' },
  { id: 'now', text: '지금! 💨', shortLabel: '지금 💨', keyCode: 'Digit7', keyHint: '7', category: 'coop' },
  { id: 'loop', text: '돌아! 🔄', shortLabel: '돌아 🔄', keyCode: 'Digit8', keyHint: '8', category: 'coop' },

  // Friendly Healing Reactions (9, 0, click)
  { id: 'cheer', text: '화이팅! 🌿', shortLabel: '화이팅 🌿', keyCode: 'Digit9', keyHint: '9', category: 'friendly' },
  { id: 'sorry', text: '앗 죄송! 😅', shortLabel: '죄송 😅', keyCode: 'Digit0', keyHint: '0', category: 'friendly' },
  { id: 'nice', text: '나이스! ✨', shortLabel: '나이스 ✨', category: 'friendly' },
  { id: 'thanks', text: '감사해요! 💛', shortLabel: '감사 💛', category: 'friendly' },

  // Spicy Banter — Private Rooms & Local Only (BLOCKED in Public Rooms!)
  { id: 'qmark', text: '??? ❓', shortLabel: '??? ❓', category: 'spicy', privateOnly: true },
  { id: 'finger', text: '🖕', shortLabel: '🖕', category: 'spicy', privateOnly: true },
  { id: 'what', text: '뭐하세요', shortLabel: '뭐하세요', category: 'spicy', privateOnly: true },
  { id: 'quit', text: '그만합시다', shortLabel: '그만합시다', category: 'spicy', privateOnly: true },
];

const PUBLIC_BANNED_PATTERNS = ['???', '❓', '🖕', '뭐하세요', '그만합시다'];

export function isEmoteAllowedInPublic(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  for (const banned of PUBLIC_BANNED_PATTERNS) {
    if (clean.includes(banned)) return false;
  }
  return true;
}

export function findEmoteByKeyCode(code: string): EmoteDef | undefined {
  return EMOTE_LIST.find((e) => e.keyCode === code);
}

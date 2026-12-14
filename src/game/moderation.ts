// Cozy Public Room text moderation (blocks Korean/English profanity, chosung profanity,
// evasion tricks with spaces/dots/digits, and spam/external URLs).

const BANNED_KO = [
  '시발', '씨발', '시팔', '씨팔', '시바', '씨바', '시밸', '씨밸', '쉬발', '슈발', '쓰발',
  '병신', '병싄', '빙신', '븅신', '병시', '지랄', '지럴', '개새', '개색', '개쉐', '새끼', '색끼',
  '미친년', '미친놈', '미친새', '미친개', '창녀', '창년', '걸레', '화냥',
  '느금', '느개', '니애미', '니엄마', '애미', '애비', '엠창', '니미',
  '존나', '졸라', '존만', '꺼져', '닥쳐', '뒤져', '뒈져', '죽어라', '엿먹',
  '호로', '쌍년', '쌍놈', '썅', '염병', '씹', '좆', '존내',
  '보지', '자지', '꼬추', '섹스', '야동', '음란', '자위', '강간', '성폭', '자살',
  '도박', '토토', '바카라', '카지노', '먹튀', '일베', '메갈', '워마드', '한남', '김치녀', '틀딱',
  '중지손가락', '엿이나', '개년', '개놈', '년놈', '후레', '등신', '머저리', '찐따', '허접새',
];

const BANNED_CHOSUNG = [
  'ㅅㅂ', 'ㅆㅂ', 'ㅅㅍ', 'ㅆㅍ', 'ㅂㅅ', 'ㅈㄹ', 'ㅅㄲ', 'ㅈㄴ', 'ㅁㅊ', 'ㄴㄱㅁ', 'ㅇㅁ', 'ㄱㅅㄲ', 'ㅄ', 'ㅈ같',
];

const BANNED_EN = [
  'fuck', 'fuk', 'fck', 'fuq', 'shit', 'sh1t', 'bitch', 'btch', 'asshole', 'bastard',
  'dick', 'cock', 'pussy', 'cunt', 'porn', 'hentai', 'nigger', 'nigga', 'faggot',
  'retard', 'slut', 'whore', 'stfu', 'kys', 'motherfucker', 'bullshit',
];

const BANNED_SPAM = [
  'http', 'https', 'www.', '.com', '.net', '.kr', '.gg', 'discord.gg', 'open.kakao', 't.me', '텔레그램', '카톡문의',
];

export const SUGGESTED_PUBLIC_TITLES = [
  '같이 힐링 산책해요! 🌿',
  '초보 환영! 천천히 깨요 🐿️',
  '8방향 대각선 고수 모여라! ↗️',
  '말풍선 소통 환영합니다 ✨',
  '웃으면서 깨는 협동 방 🌼',
  '극악 난이도 같이 도전할 분! 🔥',
  '매너 게임 · 누구든 환영 💛',
];

function normalizeForCheck(raw: string): string {
  // Remove zero-width, whitespace, punctuation, symbols, and digits inserted to bypass filters
  const stripped = raw
    .toLowerCase()
    .replace(/[\s\u200B-\u200D\uFEFF`~!@#$%^&*()\-_=+\[\]{};:'",.<>/?\\|0-9]/g, '');
  // Collapse 3+ repeated identical characters (e.g. 시이이발 / fuuuuck)
  return stripped.replace(/(.)\1{2,}/g, '$1$1');
}

export function validatePublicText(raw: string): { ok: boolean; reason?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: '내용을 입력해 주세요.' };
  }

  const lower = trimmed.toLowerCase();
  for (const spam of BANNED_SPAM) {
    if (lower.includes(spam)) {
      return { ok: false, reason: '외부 링크나 홍보 문구는 사용할 수 없어요.' };
    }
  }

  // Also block middle finger emoji in public room titles/names
  if (trimmed.includes('🖕')) {
    return { ok: false, reason: '부적절한 이모지는 공개방에 사용할 수 없어요.' };
  }

  const norm = normalizeForCheck(trimmed);
  for (const word of BANNED_KO) {
    if (norm.includes(word)) {
      return { ok: false, reason: '부적절한 표현은 공개방에 사용할 수 없어요.' };
    }
  }
  for (const cho of BANNED_CHOSUNG) {
    if (norm.includes(cho)) {
      return { ok: false, reason: '부적절한 초성/비속어는 공개방에 사용할 수 없어요.' };
    }
  }
  for (const en of BANNED_EN) {
    if (norm.includes(en)) {
      return { ok: false, reason: '부적절한 영문 비속어는 공개방에 사용할 수 없어요.' };
    }
  }

  return { ok: true };
}

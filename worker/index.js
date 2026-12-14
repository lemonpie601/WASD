import { DurableObject } from 'cloudflare:workers';

const ROOM_TTL_MS = 28_000;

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
const BANNED_CHOSUNG = ['ㅅㅂ', 'ㅆㅂ', 'ㅅㅍ', 'ㅆㅍ', 'ㅂㅅ', 'ㅈㄹ', 'ㅅㄲ', 'ㅈㄴ', 'ㅁㅊ', 'ㄴㄱㅁ', 'ㅇㅁ', 'ㄱㅅㄲ', 'ㅄ', 'ㅈ같'];
const BANNED_EN = [
  'fuck', 'fuk', 'fck', 'fuq', 'shit', 'sh1t', 'bitch', 'btch', 'asshole', 'bastard',
  'dick', 'cock', 'pussy', 'cunt', 'porn', 'hentai', 'nigger', 'nigga', 'faggot',
  'retard', 'slut', 'whore', 'stfu', 'kys', 'motherfucker', 'bullshit',
];
const BANNED_SPAM = ['http', 'https', 'www.', '.com', '.net', '.kr', '.gg', 'discord.gg', 'open.kakao', 't.me', '텔레그램', '카톡문의'];

function isCleanPublicText(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.includes('🖕')) return false;
  const lower = trimmed.toLowerCase();
  for (const s of BANNED_SPAM) if (lower.includes(s)) return false;
  const norm = lower
    .replace(/[\s\u200B-\u200D\uFEFF`~!@#$%^&*()\-_=+\[\]{};:'",.<>/?\\|0-9]/g, '')
    .replace(/(.)\1{2,}/g, '$1$1');
  for (const w of BANNED_KO) if (norm.includes(w)) return false;
  for (const c of BANNED_CHOSUNG) if (norm.includes(c)) return false;
  for (const e of BANNED_EN) if (norm.includes(e)) return false;
  return true;
}

export class RoomDirectory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS public_rooms (
        code TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        host_name TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        max_players INTEGER NOT NULL,
        stage_id TEXT NOT NULL,
        stage_name TEXT NOT NULL,
        started INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    const sql = this.ctx.storage.sql;

    // Clean up expired rooms
    sql.exec('DELETE FROM public_rooms WHERE updated_at < ?', now - ROOM_TTL_MS);

    if (request.method === 'GET') {
      const rows = sql
        .exec(
          `SELECT code, title, host_name, player_count, max_players, stage_id, stage_name, started, updated_at
           FROM public_rooms
           ORDER BY started ASC, updated_at DESC
           LIMIT 40`
        )
        .toArray();

      const rooms = rows.map((r) => ({
        code: String(r.code),
        title: String(r.title),
        hostName: String(r.host_name),
        playerCount: Number(r.player_count),
        maxPlayers: Number(r.max_players),
        stageId: String(r.stage_id),
        stageName: String(r.stage_name),
        started: Boolean(r.started),
        updatedAt: Number(r.updated_at),
      }));

      return Response.json({ rooms }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (request.method === 'POST') {
      try {
        const body = await request.json();
        const code = String(body.code || '')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 8);
        if (code.length < 3) {
          return Response.json({ error: 'invalid code' }, { status: 400 });
        }
        const title = String(body.title || '같이 산책해요!').trim().slice(0, 24) || '같이 산책해요!';
        const hostName = String(body.hostName || '솔이').trim().slice(0, 14) || '솔이';
        if (!isCleanPublicText(title) || !isCleanPublicText(hostName)) {
          return Response.json(
            { error: 'inappropriate_content', message: '부적절한 표현은 공개방에 등록할 수 없습니다.' },
            { status: 400 }
          );
        }
        const playerCount = Math.max(1, Math.min(4, Number(body.playerCount) || 1));
        const maxPlayers = 4;
        const stageId = String(body.stageId || '1-1').slice(0, 8);
        const stageName = String(body.stageName || '지그재그 숲계단').slice(0, 24);
        const started = body.started ? 1 : 0;

        sql.exec(
          `INSERT INTO public_rooms (code, title, host_name, player_count, max_players, stage_id, stage_name, started, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(code) DO UPDATE SET
             title = excluded.title,
             host_name = excluded.host_name,
             player_count = excluded.player_count,
             max_players = excluded.max_players,
             stage_id = excluded.stage_id,
             stage_name = excluded.stage_name,
             started = excluded.started,
             updated_at = excluded.updated_at`,
          code,
          title,
          hostName,
          playerCount,
          maxPlayers,
          stageId,
          stageName,
          started,
          now
        );
        return Response.json({ ok: true });
      } catch {
        return Response.json({ error: 'bad request' }, { status: 400 });
      }
    }

    if (request.method === 'DELETE') {
      const code = String(url.searchParams.get('code') || '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      if (code) {
        sql.exec('DELETE FROM public_rooms WHERE code = ?', code);
      }
      return Response.json({ ok: true });
    }

    return new Response('Method Not Allowed', { status: 405 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/rooms') {
      const id = env.ROOM_DIRECTORY.idFromName('global-public-rooms-v1');
      const stub = env.ROOM_DIRECTORY.get(id);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};

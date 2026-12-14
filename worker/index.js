import { DurableObject } from 'cloudflare:workers';

const ROOM_TTL_MS = 28_000;
const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const BAN_THRESHOLD = 3; // 3 unique reporter IPs within 24h -> auto ban
const BAN_DURATION_MS = 3 * 60 * 60 * 1000; // 3 hours IP ban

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

async function getClientIpHash(request) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local-unknown';
  const data = new TextEncoder().encode(`wasd-soli-ip-salt-v1:${ip}`);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export class RoomDirectory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS public_rooms (
        code TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        host_name TEXT NOT NULL,
        host_ip_hash TEXT NOT NULL DEFAULT '',
        player_count INTEGER NOT NULL,
        max_players INTEGER NOT NULL,
        stage_id TEXT NOT NULL,
        stage_name TEXT NOT NULL,
        started INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
    // Safe migration in case existing table didn't have host_ip_hash yet
    try {
      ctx.storage.sql.exec("ALTER TABLE public_rooms ADD COLUMN host_ip_hash TEXT NOT NULL DEFAULT ''");
    } catch {
      // Column already exists
    }

    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS room_reports (
        target_ip_hash TEXT NOT NULL,
        reporter_ip_hash TEXT NOT NULL,
        room_code TEXT NOT NULL,
        reason TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (target_ip_hash, reporter_ip_hash)
      )
    `);

    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS ip_bans (
        ip_hash TEXT PRIMARY KEY,
        banned_until INTEGER NOT NULL,
        reason TEXT NOT NULL
      )
    `);
  }

  getActiveBan(ipHash, now) {
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM ip_bans WHERE banned_until <= ?', now);
    const rows = sql
      .exec('SELECT banned_until, reason FROM ip_bans WHERE ip_hash = ? AND banned_until > ?', ipHash, now)
      .toArray();
    if (rows.length === 0) return null;
    const bannedUntil = Number(rows[0].banned_until);
    return {
      banned: true,
      bannedUntil,
      remainingMinutes: Math.max(1, Math.ceil((bannedUntil - now) / 60_000)),
      reason: String(rows[0].reason || '신고 누적'),
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    const sql = this.ctx.storage.sql;
    const clientIpHash = await getClientIpHash(request);

    // Clean up expired rooms & old reports
    sql.exec('DELETE FROM public_rooms WHERE updated_at < ?', now - ROOM_TTL_MS);
    sql.exec('DELETE FROM room_reports WHERE created_at < ?', now - REPORT_WINDOW_MS);

    // 1. Check current caller's IP ban status
    if (url.pathname === '/api/ban-status' && request.method === 'GET') {
      const ban = this.getActiveBan(clientIpHash, now);
      if (ban) {
        return Response.json(ban, { headers: { 'Cache-Control': 'no-store' } });
      }
      return Response.json({ banned: false }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // 2. Submit a report against a public room's host IP
    if (url.pathname === '/api/report' && request.method === 'POST') {
      try {
        const body = await request.json();
        const code = String(body.code || '')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 8);
        const reason = String(body.reason || '부적절한 행동').trim().slice(0, 40) || '부적절한 행동';

        if (code.length < 3) {
          return Response.json({ ok: false, message: '유효하지 않은 방 코드입니다.' }, { status: 400 });
        }

        const roomRows = sql
          .exec('SELECT host_ip_hash FROM public_rooms WHERE code = ?', code)
          .toArray();
        if (roomRows.length === 0 || !roomRows[0].host_ip_hash) {
          return Response.json({ ok: false, message: '이미 종료되었거나 찾을 수 없는 공개방입니다.' }, { status: 404 });
        }

        const targetIpHash = String(roomRows[0].host_ip_hash);
        if (targetIpHash === clientIpHash) {
          return Response.json({ ok: false, message: '본인이 만든 방은 신고할 수 없어요.' }, { status: 400 });
        }

        // Check if this reporter already reported this target IP in the last 24h
        const existing = sql
          .exec(
            'SELECT created_at FROM room_reports WHERE target_ip_hash = ? AND reporter_ip_hash = ?',
            targetIpHash,
            clientIpHash
          )
          .toArray();
        if (existing.length > 0) {
          return Response.json({
            ok: true,
            alreadyReported: true,
            message: '이미 신고를 접수한 방입니다. 감사합니다.',
          });
        }

        sql.exec(
          `INSERT INTO room_reports (target_ip_hash, reporter_ip_hash, room_code, reason, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          targetIpHash,
          clientIpHash,
          code,
          reason,
          now
        );

        const countRow = sql
          .exec(
            'SELECT COUNT(*) AS cnt FROM room_reports WHERE target_ip_hash = ? AND created_at >= ?',
            targetIpHash,
            now - REPORT_WINDOW_MS
          )
          .one();
        const reportCount = Number(countRow?.cnt || 1);

        if (reportCount >= BAN_THRESHOLD) {
          const bannedUntil = now + BAN_DURATION_MS;
          sql.exec(
            `INSERT INTO ip_bans (ip_hash, banned_until, reason)
             VALUES (?, ?, ?)
             ON CONFLICT(ip_hash) DO UPDATE SET
               banned_until = excluded.banned_until,
               reason = excluded.reason`,
            targetIpHash,
            bannedUntil,
            `신고 누적 (${reason})`
          );
          // Immediately remove all public rooms hosted by this banned IP
          sql.exec('DELETE FROM public_rooms WHERE host_ip_hash = ?', targetIpHash);
          return Response.json({
            ok: true,
            banned: true,
            reportCount,
            threshold: BAN_THRESHOLD,
            message: '신고가 누적되어 해당 방이 차단되고 3시간 이용 제한이 적용되었습니다.',
          });
        }

        return Response.json({
          ok: true,
          banned: false,
          reportCount,
          threshold: BAN_THRESHOLD,
          message: `신고가 접수되었습니다. (${reportCount}/${BAN_THRESHOLD} 누적 시 3시간 자동 차단)`,
        });
      } catch {
        return Response.json({ ok: false, message: '신고 처리 중 오류가 발생했습니다.' }, { status: 400 });
      }
    }

    // 3. Public Rooms CRUD (/api/rooms)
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
      const ban = this.getActiveBan(clientIpHash, now);
      if (ban) {
        return Response.json(
          {
            error: 'ip_banned',
            ...ban,
            message: `신고 누적으로 공개방 이용이 일시 제한되었습니다. (남은 시간: 약 ${ban.remainingMinutes}분)`,
          },
          { status: 403 }
        );
      }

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
          `INSERT INTO public_rooms (code, title, host_name, host_ip_hash, player_count, max_players, stage_id, stage_name, started, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(code) DO UPDATE SET
             title = excluded.title,
             host_name = excluded.host_name,
             host_ip_hash = excluded.host_ip_hash,
             player_count = excluded.player_count,
             max_players = excluded.max_players,
             stage_id = excluded.stage_id,
             stage_name = excluded.stage_name,
             started = excluded.started,
             updated_at = excluded.updated_at`,
          code,
          title,
          hostName,
          clientIpHash,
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
        sql.exec('DELETE FROM public_rooms WHERE code = ? AND host_ip_hash = ?', code, clientIpHash);
      }
      return Response.json({ ok: true });
    }

    return new Response('Method Not Allowed', { status: 405 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (
      url.pathname === '/api/rooms' ||
      url.pathname === '/api/report' ||
      url.pathname === '/api/ban-status'
    ) {
      const id = env.ROOM_DIRECTORY.idFromName('global-public-rooms-v1');
      const stub = env.ROOM_DIRECTORY.get(id);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};

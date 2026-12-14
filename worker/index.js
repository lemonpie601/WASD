import { DurableObject } from 'cloudflare:workers';

const ROOM_TTL_MS = 28_000;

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

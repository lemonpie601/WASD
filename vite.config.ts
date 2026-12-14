import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Local dev mock middleware for /api/rooms so Public Rooms work identically on localhost!
function localRoomsApiPlugin(): Plugin {
  const rooms = new Map<
    string,
    {
      code: string;
      title: string;
      hostName: string;
      playerCount: number;
      maxPlayers: number;
      stageId: string;
      stageName: string;
      started: boolean;
      updatedAt: number;
    }
  >();

  return {
    name: 'local-rooms-api',
    configureServer(server) {
      server.middlewares.use('/api/ban-status', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ banned: false }));
      });

      server.middlewares.use('/api/report', (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'method not allowed' }));
          return;
        }
        let raw = '';
        req.on('data', (chunk) => { raw += chunk; });
        req.on('end', () => {
          res.end(
            JSON.stringify({
              ok: true,
              banned: false,
              reportCount: 1,
              threshold: 3,
              message: '신고가 접수되었습니다. (로컬 테스트 모드 · 실서버에서는 3회 누적 시 IP 3시간 차단)',
            })
          );
        });
      });

      server.middlewares.use('/api/rooms', (req, res) => {
        const now = Date.now();
        for (const [k, v] of rooms.entries()) {
          if (now - v.updatedAt > 28_000) rooms.delete(k);
        }

        const url = new URL(req.url || '/', 'http://localhost');
        res.setHeader('Content-Type', 'application/json');

        if (req.method === 'GET') {
          const list = Array.from(rooms.values()).sort((a, b) =>
            a.started === b.started ? b.updatedAt - a.updatedAt : a.started ? 1 : -1
          );
          res.end(JSON.stringify({ rooms: list }));
          return;
        }

        if (req.method === 'POST') {
          let raw = '';
          req.on('data', (chunk) => {
            raw += chunk;
          });
          req.on('end', () => {
            try {
              const body = JSON.parse(raw || '{}');
              const code = String(body.code || '')
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 8);
              if (code.length >= 3) {
                rooms.set(code, {
                  code,
                  title: String(body.title || '같이 산책해요!').slice(0, 24),
                  hostName: String(body.hostName || '솔이').slice(0, 14),
                  playerCount: Math.max(1, Math.min(4, Number(body.playerCount) || 1)),
                  maxPlayers: 4,
                  stageId: String(body.stageId || '1-1').slice(0, 8),
                  stageName: String(body.stageName || '').slice(0, 24),
                  started: Boolean(body.started),
                  updatedAt: Date.now(),
                });
              }
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'bad json' }));
            }
          });
          return;
        }

        if (req.method === 'DELETE') {
          const code = String(url.searchParams.get('code') || '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
          if (code) rooms.delete(code);
          res.end(JSON.stringify({ ok: true }));
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'method not allowed' }));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localRoomsApiPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});

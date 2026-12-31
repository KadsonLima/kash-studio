import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { PlayerMessageSchema, type WidgetDesign } from '@kash/contracts';
import { sha256 } from './crypto.ts';
import type { AppCtx } from './app.ts';
import type { Client } from './runtime.ts';

const MAX_MSGS_PER_10S = 60;
const PING_MS = 20_000;

export function wsRoutes(app: FastifyInstance, ctx: AppCtx) {
  const { db, env, runtimes } = ctx;

  // OBS browser source. The token only lets it watch its own channel and report player events.
  app.get('/ws/overlay', { websocket: true }, async (socket, req) => {
    const token = z.object({ token: z.string().regex(/^[\w-]{20,100}$/), client: z.string().regex(/^[\w-]{8,40}$/).optional() }).safeParse(req.query);
    const w = token.success ? await db.widget.findUnique({ where: { tokenHash: sha256(token.data.token) }, include: { user: { select: { blocked: true } } } }) : null;
    if (!w || w.type !== 'music' || w.user.blocked) return socket.close(4001, 'invalid token');
    const rt = await runtimes.get(w.userId);
    // closed during the awaits: 'close' already fired, so attaching now would leave a phantom player forever
    if (socket.readyState !== socket.OPEN) return;
    const client: Client = { ws: socket, kind: 'overlay', id: token.data?.client };
    let budget = MAX_MSGS_PER_10S;
    const refill = setInterval(() => (budget = MAX_MSGS_PER_10S), 10_000);
    // a dropped network sends no 'close': without this a dead overlay would hold the player role for a long time
    let alive = true;
    socket.on('pong', () => (alive = true));
    const heartbeat = setInterval(() => { if (!alive) return socket.terminate(); alive = false; socket.ping(); }, PING_MS);

    socket.on('message', raw => {
      if (--budget < 0) return socket.close(4008, 'rate limit');
      let parsed: unknown;
      try { parsed = JSON.parse(String(raw)); } catch { return; }
      const m = PlayerMessageSchema.safeParse(parsed);
      if (!m.success || m.data.type === 'ping') return;
      if (m.data.type === 'shortcut') return rt.shortcut(m.data.id, m.data.action);  // the script talks to every open widget, player or not
      if (client.role !== 'player') return;  // mirrors watch only
      const e = rt.engine;
      switch (m.data.type) {
        case 'started': void e.playerStarted(m.data.playId, m.data.duration, m.data.title); break;
        case 'progress': rt.progress(m.data.playId, m.data.position, m.data.duration); break;
        case 'ended': e.playerEnded(m.data.playId); break;
        case 'error': e.playerError(m.data.playId); break;
        case 'paused': e.playerPaused(m.data.playId, m.data.paused); break;
      }
    });
    socket.on('close', () => { clearInterval(refill); clearInterval(heartbeat); rt.detach(client); });
    rt.attach(client, w.published as unknown as WidgetDesign);
  });

  // dashboard live view (state, progress, notices). Commands go through REST.
  app.get('/ws/dashboard', { websocket: true }, async (socket, req) => {
    const origin = req.headers.origin;
    if (origin && origin !== env.APP_URL) return socket.close(4003, 'origin');  // cross-site WebSocket hijacking
    if (!req.user) return socket.close(4001, 'login');
    const rt = await runtimes.get(req.user.id);
    if (socket.readyState !== socket.OPEN) return;
    const client: Client = { ws: socket, kind: 'dashboard' };
    socket.on('close', () => rt.detach(client));
    rt.attach(client, null);
  });
}

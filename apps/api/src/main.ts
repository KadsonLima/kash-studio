import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadEnv } from './env.ts';
import { buildApp } from './app.ts';

// infrastructure/avisar-atualizacao.sh reads it: no file = this version does not know the signal, which would end it
const PID = join(tmpdir(), 'jamaica-avisar.pid');
const NEWS = join(tmpdir(), 'jamaica-novidades.txt');
for (const f of [PID, NEWS]) rmSync(f, { force: true });
const takeNews = () => { try { const s = readFileSync(NEWS, 'utf8'); rmSync(NEWS, { force: true }); return s; } catch { return ''; } };

const env = loadEnv();
const { app, ctx } = await buildApp(env);
await app.listen({ port: env.PORT, host: '0.0.0.0' });
await ctx.runtimes.boot();

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => void app.close().then(() => process.exit(0)));

// only somebody with access to the server can send it: there is no address for this on the site
if (process.platform !== 'win32') {
  process.on('SIGUSR2', () => void ctx.runtimes.announceUpdate(takeNews()).then(r => app.log.info(r, 'update announced'), e => app.log.error({ detail: String(e) }, 'update announced')));
  writeFileSync(PID, String(process.pid));
}

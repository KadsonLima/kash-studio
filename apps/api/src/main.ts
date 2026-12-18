import { loadEnv } from './env.ts';
import { buildApp } from './app.ts';

const env = loadEnv();
const { app, ctx } = await buildApp(env);
await app.listen({ port: env.PORT, host: '0.0.0.0' });
await ctx.runtimes.boot();

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => void app.close().then(() => process.exit(0)));

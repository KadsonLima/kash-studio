import { z } from 'zod';

const bool = z.enum(['0', '1', 'true', 'false']).default('0').transform(v => v === '1' || v === 'true');

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3120),
  APP_URL: z.string().url().default('http://localhost:3121'),  // public origin of the web app (OAuth redirect, CORS/Origin checks, OBS URL)
  DATABASE_URL: z.string().min(1),
  ENCRYPTION_KEY: z.string().refine(k => Buffer.from(k, 'base64').length === 32, 'ENCRYPTION_KEY: 32 bytes em base64 (openssl rand -base64 32)'),
  TWITCH_CLIENT_ID: z.string().default(''),
  TWITCH_CLIENT_SECRET: z.string().default(''),
  YOUTUBE_API_KEY: z.string().default(''),
  ADMIN_LOGINS: z.string().default('').transform(s => s.split(',').map(x => x.trim().toLowerCase()).filter(Boolean)),
  DEV_LOGIN: bool,  // local-only login without Twitch; refused in production
  STORAGE_DIR: z.string().default('./data/uploads'),
  MAX_UPLOAD_MB: z.coerce.number().default(8),
  TRUST_PROXY: bool,
});
export type Env = z.infer<typeof Env>;

export function loadEnv(src: NodeJS.ProcessEnv = process.env): Env {
  const env = Env.parse(src);
  if (env.DEV_LOGIN && env.NODE_ENV === 'production') throw new Error('DEV_LOGIN não pode ser usado em produção');
  return env;
}

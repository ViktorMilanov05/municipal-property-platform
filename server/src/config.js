import { z } from 'zod';

const secret = z.string().regex(/^[a-f0-9]{64}$/).refine(s => new Set(s).size >= 10);
const port = z.coerce.number().int().min(1).max(65535);
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: port.default(5050),
  HOST: z.string().default('127.0.0.1'),
  CLIENT_ORIGIN: z.url().refine(value => new URL(value).origin === value),
  MONGO_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
  JWT_SECRET: secret,
  REFRESH_SECRET: secret,
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: port.default(1025),
  SMTP_FROM: z.email(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(1).default(0)
});

export function readConfig(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error('Invalid settings: ' + result.error.issues.map(i => i.path.join('.')).join(', '));
  const config = result.data;
  if (config.JWT_SECRET === config.REFRESH_SECRET) throw new Error('Use two independent keys');
  if (!!config.SMTP_USER !== !!config.SMTP_PASSWORD) throw new Error('Incomplete SMTP credentials');
  const origin = new URL(config.CLIENT_ORIGIN);
  if (origin.protocol !== 'https:' && !(config.NODE_ENV !== 'production' &&
      origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))) {
    throw new Error('Use an HTTPS origin outside local development');
  }
  return config;
}

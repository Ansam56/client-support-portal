import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

// Load .env.test when running tests, .env otherwise.
// Variables already set in the real environment (e.g. in Docker or CI) win.
loadDotenv({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env', quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  // bcrypt cost factor: each +1 doubles hashing time. Tests use a low value for speed.
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  // Optional. When set, AI features call Claude; otherwise a rule-based fallback is used.
  // An empty value (ANTHROPIC_API_KEY=) counts as "not set".
  ANTHROPIC_API_KEY: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined),
  AI_MODEL: z.string().default('claude-opus-5-6'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast at startup with a readable message, instead of crashing later.
  console.error('Invalid environment variables:');
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

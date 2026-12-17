import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false', ''])
  .optional()
  .transform((v) => v === 'true');

const envSchema = z.object({
  // Padrão seguro: sem NODE_ENV, o app se comporta como produção (cookie Secure, sem Swagger).
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  WEB_ORIGIN: z.url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres (gere um valor aleatório)'),
  JWT_ISSUER: z.string().min(1).default('deltask-api'),
  JWT_AUDIENCE: z.string().min(1).default('deltask-web'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ENABLE_SWAGGER: booleanString,
  // Chrome e Firefox aceitam cookie Secure em http://localhost, então só desligue se precisar.
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /** Intervalo do job de avisos de vencimento e atraso (ADR-010). */
  NOTIFICATION_JOB_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(60).default(5),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
});

export type Env = z.infer<typeof envSchema>;

/** Valida as variáveis de ambiente no boot. O processo não sobe com configuração inválida. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuração inválida:\n${details}`);
  }
  return parsed.data;
}

import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false', ''])
  .optional()
  .transform((v) => v === 'true');

const aiProvider = z.enum(['ollama', 'gemini', 'groq', '']).transform((v) => v || undefined);

/** Chave opcional: vazia equivale a ausente. */
const optionalSecret = z
  .string()
  .trim()
  .max(256)
  .optional()
  .transform((v) => v || undefined);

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
  /** Build do frontend servido pela API (deploy de contêiner único, ADR-017). Vazio = não serve. */
  WEB_DIST_DIR: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined),

  // ---------- Assistente de IA (ai-providers.md §3). Nada aqui é obrigatório. ----------
  AI_PROVIDER: aiProvider.default('ollama'),
  AI_FALLBACK_PROVIDER: aiProvider.optional(),
  /** `auto`: todas as ferramentas no Gemini; roteadas por especialista no Ollama e no Groq. */
  AI_TOOL_STRATEGY: z.enum(['auto', 'all', 'routed']).default('auto'),
  AI_USER_MESSAGES_PER_DAY: z.coerce.number().int().min(1).max(10_000).default(100),

  OLLAMA_BASE_URL: z.url().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().trim().max(64).default('qwen3.5:9b'),
  OLLAMA_NUM_CTX: z.coerce.number().int().min(2048).max(131_072).default(8192),
  OLLAMA_KEEP_ALIVE: z.string().trim().max(16).default('10m'),
  OLLAMA_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(600_000).default(120_000),

  GEMINI_API_KEY: optionalSecret,
  GEMINI_MODEL: z.string().trim().max(64).default('gemini-3.1-flash-lite'),
  AI_GEMINI_RPM: z.coerce.number().int().min(0).default(12),
  AI_GEMINI_RPD: z.coerce.number().int().min(0).default(450),

  GROQ_API_KEY: optionalSecret,
  GROQ_MODEL: z.string().trim().max(64).default('openai/gpt-oss-20b'),
  AI_GROQ_RPM: z.coerce.number().int().min(0).default(8),
  AI_GROQ_RPD: z.coerce.number().int().min(0).default(90),
  AI_GROQ_TPM: z.coerce.number().int().min(0).default(7000),
});

export type Env = z.infer<typeof envSchema>;

/** Valida as variáveis de ambiente no boot. O processo não sobe com configuração inválida. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // No Render, a URL pública do serviço vem em RENDER_EXTERNAL_URL (ADR-017).
  const withDefaults = {
    ...source,
    WEB_ORIGIN: source.WEB_ORIGIN || source.RENDER_EXTERNAL_URL || undefined,
  };
  const parsed = envSchema.safeParse(withDefaults);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuração inválida:\n${details}`);
  }
  return parsed.data;
}

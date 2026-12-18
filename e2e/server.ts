/**
 * API para os testes E2E: o mesmo app de produção, com limites de requisição folgados
 * (os testes criam muitas contas do mesmo IP) e bcrypt mais leve. Nunca use fora dos testes.
 */
import { createApp } from '../backend/src/app.js';
import { loadEnv } from '../backend/src/config/env.js';
import { buildContainer } from '../backend/src/container.js';
import { BcryptPasswordHasher } from '../backend/src/infrastructure/security/PasswordHasher.js';

const env = loadEnv(process.env);
const relaxed = { windowMs: 60_000, limit: 100_000 };
const { appDeps, logger } = buildContainer(env, {
  hasher: new BcryptPasswordHasher(4),
  rateLimits: { global: relaxed, login: relaxed, loginPerIp: relaxed, register: relaxed },
});
createApp(appDeps).listen(env.PORT, () => logger.info({ port: env.PORT }, 'API de E2E no ar'));

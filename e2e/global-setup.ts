import { execSync } from 'node:child_process';
import { E2E_DATABASE_URL } from './env';

/** Banco próprio dos testes E2E: aplica as migrations e começa vazio. */
export default function globalSetup() {
  const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL };
  execSync('npx prisma migrate deploy', { cwd: 'backend', env, stdio: 'pipe' });
  execSync(`npx prisma db execute --stdin`, {
    cwd: 'backend',
    env,
    input: 'TRUNCATE TABLE "User" CASCADE;',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

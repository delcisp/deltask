import { execSync } from 'node:child_process';
import 'dotenv/config';

/** Aplica as migrations no banco de teste antes da suíte. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('Defina TEST_DATABASE_URL (veja backend/.env.example)');
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: url },
  });
}

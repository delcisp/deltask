import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` não precisa de banco; migrate e studio exigem DATABASE_URL.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});

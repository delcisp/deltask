import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { buildContainer } from './container.js';

const env = loadEnv();
const { db, logger, appDeps, notificationScheduler } = buildContainer(env);
const app = createApp(appDeps);

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, `Deltask API ouvindo em http://localhost:${env.PORT}`);
});
notificationScheduler.start(env.NOTIFICATION_JOB_INTERVAL_MINUTES * 60_000);

async function shutdown(signal: string) {
  logger.info({ signal }, 'Encerrando');
  server.close();
  await notificationScheduler.stop();
  await db.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

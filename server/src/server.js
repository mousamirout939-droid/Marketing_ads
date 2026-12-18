import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';
import { startScheduler } from './services/schedulerService.js';

const app = createApp();
let server;
let scheduler = null;

async function start() {
  await connectDB();
  server = app.listen(env.port, '0.0.0.0', () => {
    logger.info('server.listening', { port: env.port, environment: env.nodeEnv, logFormat: env.logFormat });
    scheduler = startScheduler();
  });
}

async function shutdown(signal) {
  logger.info('server.shutdown', { signal });
  scheduler?.stop();
  server?.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((error) => {
  logger.error('server.start_failed', { error: error.message, stack: error.stack });
  process.exit(1);
});

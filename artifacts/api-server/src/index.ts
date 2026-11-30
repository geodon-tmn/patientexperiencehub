import app from './app';
import { logger } from './lib/logger';
import { bootstrap, scheduleMaintenance } from './lib/bootstrap';
import { scheduleJobs } from './lib/jobs';

const rawPort = process.env['PORT'];

if (!rawPort) {
  throw new Error('PORT environment variable is required but was not provided.');
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

bootstrap()
  .then(() => {
    scheduleMaintenance();
    if (process.env['DISABLE_JOBS'] !== '1') scheduleJobs();
    app.listen(port, (err) => {
      if (err) {
        logger.error({ err }, 'Error listening on port');
        process.exit(1);
      }
      logger.info({ port }, 'Server listening');
    });
  })
  .catch((err) => {
    logger.error({ err }, 'Startup failed — is the database schema up to date? Run: pnpm --filter @workspace/db run push');
    process.exit(1);
  });

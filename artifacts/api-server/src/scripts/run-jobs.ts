/** Run the automation once (for a Replit Scheduled Deployment or cron). */
import { pool } from '@workspace/db';
import { runJobs } from '../lib/jobs';

runJobs()
  .then(async (r) => { console.log(JSON.stringify(r)); await pool.end(); })
  .catch((e) => { console.error(e); process.exit(1); });

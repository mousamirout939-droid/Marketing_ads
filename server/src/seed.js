import { connectDB, disconnectDB } from './config/db.js';
import { seedDemoAccount } from './services/seedService.js';
import { User } from './models/User.js';

// `--if-missing` is used by scripts/start.sh: a sleeping workspace loses its
// local Mongo data, so the server restores the demo login on boot when absent
// and never overwrites a workspace that already exists.
const onlyIfMissing = process.argv.includes('--if-missing');

try {
  await connectDB();
  const existing = await User.exists({ email: 'demo@orbit.io' });
  if (onlyIfMissing && existing) {
    console.log('[seed] demo workspace already present');
  } else {
    const summary = await seedDemoAccount();
    console.log('[seed] demo workspace ready');
    console.log(`[seed] login: ${summary.user.email} / ${summary.user.password}`);
    console.log(`[seed] ${summary.campaigns} campaigns · ${summary.leads} leads · ${summary.audiences} audiences · ${summary.team} team members`);
    console.log(`[seed] $${summary.spend.toLocaleString()} demo spend generated`);
  }
} catch (error) {
  console.error('[seed] failed', error);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}

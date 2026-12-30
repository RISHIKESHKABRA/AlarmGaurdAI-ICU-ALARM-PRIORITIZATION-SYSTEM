import http from 'node:http';
import { config, aiEnabled } from './config.js';
import { db } from './db.js';
import { seed } from './seed.js';
import { createApp, corsOptions } from './app.js';
import { attachRealtime } from './realtime.js';

try {
  if (!(await db.open())) {
    seed();
    console.log('Created fictional demo data.');
  }
} catch (e) {
  console.error(`Could not open the database: ${e.message}`);
  if (config.mongoUri) console.error('Check MONGODB_URI in server/.env, or leave it empty to use the built-in file storage.');
  process.exit(1);
}

const server = http.createServer(createApp());
attachRealtime(server, corsOptions);
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Close the other program or set PORT in server/.env.` : e.message);
  process.exit(1);
});
server.listen(config.port, () => {
  console.log(`\nAlarmGaurd AI is running at http://localhost:${config.port}`);
  console.log(`  Storage: ${db.adapter.name} | Demo mode: ${config.demoMode ? 'on' : 'off'} | AI: ${aiEnabled() ? config.ai.model : 'simulated replies'}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => { await db.flush(); process.exit(0); });
}

import { db } from './db.js';
import { seed } from './seed.js';

await db.open();
seed();
await db.flush();
console.log('Demo data has been reset.');
process.exit(0);

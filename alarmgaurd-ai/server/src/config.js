import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });

const env = process.env;
export const DATA_DIR = env.DATA_DIR || path.join(SERVER_ROOT, 'data');
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true });

/** Use JWT_SECRET when given; otherwise create one once and keep it on disk. */
function loadSecret() {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  const file = path.join(DATA_DIR, '.jwt-secret');
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  }
  return fs.readFileSync(file, 'utf8').trim();
}

export const config = {
  port: Number(env.PORT) || 4000,
  mongoUri: env.MONGODB_URI || '',
  mongoDb: env.MONGODB_DB || 'alarmgaurd',
  jwtSecret: loadSecret(),
  demoMode: (env.DEMO_MODE ?? 'true') !== 'false',
  staffCode: env.STAFF_ACCESS_CODE || 'AG-STAFF-2026',
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  ai: {
    key: env.AI_API_KEY || '',
    baseUrl: (env.AI_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, ''),
    model: env.AI_MODEL || '',
  },
};
export const aiEnabled = () => Boolean(config.ai.key && config.ai.model);

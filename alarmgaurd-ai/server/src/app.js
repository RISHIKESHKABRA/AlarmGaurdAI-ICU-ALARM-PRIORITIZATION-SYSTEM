import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { config, SERVER_ROOT } from './config.js';
import { db } from './db.js';
import { requireAuth } from './auth.js';
import { now, parse, uid } from './services.js';
import { rateLimit } from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import patientRoutes from './routes/patients.js';
import emergencyRoutes from './routes/emergencies.js';
import miscRoutes from './routes/misc.js';
import chatRoutes from './routes/chat.js';

export const corsOptions = { origin: config.clientOrigins };

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      'default-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'], 'connect-src': ["'self'", 'ws:', 'wss:'], 'frame-src': ["'self'", 'blob:'],
      'frame-ancestors': ["'self'"], 'object-src': ["'self'", 'blob:'], 'style-src': ["'self'", "'unsafe-inline'"], 'upgrade-insecure-requests': null,
    } },
    strictTransportSecurity: false, // turn on at your HTTPS proxy when you deploy
  }));
  app.use('/api', cors(corsOptions), express.json({ limit: '200kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.post('/api/contact', rateLimit({ windowMs: 3600_000, limit: 20 }), (req, res) => {
    const b = parse(z.object({ name: z.string().trim().min(2, 'Enter your name.').max(80), email: z.string().trim().email('Enter a valid email address.'), message: z.string().trim().min(10, 'Write at least 10 characters.').max(2000) }), req.body);
    db.insert('contactMessages', { id: uid(), ...b, createdAt: now() });
    res.status(201).json({ ok: true });
  });
  app.use('/api', authRoutes);
  app.use('/api', requireAuth, patientRoutes, emergencyRoutes, miscRoutes, chatRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // Serve the built website, so one command runs everything.
  const dist = path.resolve(SERVER_ROOT, '../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
  }

  app.use((err, _req, res, _next) => {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'The file is larger than 5 MB.' });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server. Please try again.' : err.message, ...err.extra });
  });
  return app;
}

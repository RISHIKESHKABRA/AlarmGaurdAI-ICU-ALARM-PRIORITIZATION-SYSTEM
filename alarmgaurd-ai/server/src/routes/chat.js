import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../db.js';
import { isStaff } from '../auth.js';
import { fail, now, parse, uid } from '../services.js';
import { juliReply } from '../ai/juli.js';
import { johnReply } from '../ai/john.js';

const r = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 30, keyGenerator: (req) => req.user.id, message: { error: 'You are sending messages very quickly. Please wait a minute.' } });

/** Juli is for patients, Mr. John is for the care team. */
r.use('/chat/:bot', (req, _res, next) => {
  const allowed = (req.params.bot === 'juli' && !isStaff(req.user)) || (req.params.bot === 'john' && isStaff(req.user));
  if (!allowed) fail(403, 'This assistant is not available for your account.');
  req.chatId = `${req.user.id}|${req.params.bot}`;
  next();
});

r.get('/chat/:bot', (req, res) => res.json(db.get('chats', req.chatId)?.messages || []));
r.delete('/chat/:bot', (req, res) => { db.remove('chats', req.chatId); res.json({ ok: true }); });

r.post('/chat/:bot', limiter, async (req, res) => {
  const b = parse(z.object({ text: z.string().trim().min(1, 'Type a message.').max(1000, 'Keep messages under 1000 characters.'), patientId: z.string().nullable().default(null) }), req.body);
  const past = db.get('chats', req.chatId)?.messages || [];
  // Replies built from records are left out of the AI context: they can contain names.
  const history = past.filter((m) => m.source !== 'records').slice(-8).map((m) => ({ role: m.from === 'user' ? 'user' : 'assistant', content: m.text }));
  const reply = req.params.bot === 'juli' ? await juliReply(req.user, b.text, history) : await johnReply(req.user, b.text, history, b.patientId);
  const mine = { id: uid(), from: 'user', text: b.text, at: now() };
  const theirs = { id: uid(), from: 'bot', at: now(), ...reply };
  const latest = db.get('chats', req.chatId)?.messages || [];
  db.insert('chats', { id: req.chatId, messages: [...latest, mine, theirs].slice(-100) });
  res.json([mine, theirs]);
});

export default r;

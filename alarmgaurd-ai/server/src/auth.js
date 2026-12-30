import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db } from './db.js';

export const isStaff = (u) => u.role === 'doctor' || u.role === 'staff';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, v: user.tokenVersion || 0 }, config.jwtSecret, { expiresIn: '8h' });

/** Returns the user for a valid token, or null. Changing a password bumps tokenVersion and ends old sessions. */
export function verifyToken(token) {
  try {
    const p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const user = db.get('users', p.sub);
    return user && (user.tokenVersion || 0) === p.v ? user : null;
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const user = verifyToken((req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!user) return res.status(401).json({ error: 'Your session has ended. Please log in again.' });
  req.user = user;
  next();
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ error: 'Your account does not have permission to do this.' });

export const requireStaff = requireRole('doctor', 'staff');

export function publicUser(u) {
  const { passwordHash, tokenVersion, ...rest } = u;
  return rest;
}

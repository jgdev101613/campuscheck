import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from './models.js';

export const fail = (res, code, message) => res.status(code).json({ message });
export const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const okImage = (v) => v === '' || (typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length < 2_000_000);

export const paging = (req, max = 50, def = 20) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit) || def, 1), max);
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  return { limit, page, skip: (page - 1) * limit };
};
export const dateRange = (from, to) => {
  const d = {};
  if (str(from) && !isNaN(new Date(from))) d.$gte = new Date(from);
  if (str(to) && !isNaN(new Date(to))) d.$lte = new Date(to);
  return Object.keys(d).length ? d : undefined;
};

/* ---------- Superadmin: lives in env vars, never in the database ---------- */
const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
export const superEnabled = () => !!(process.env.SUPERADMIN_ID && process.env.SUPERADMIN_PASSWORD);
export const isSuperLogin = (id, pw) => superEnabled() && id === process.env.SUPERADMIN_ID && crypto.timingSafeEqual(digest(pw), digest(process.env.SUPERADMIN_PASSWORD));
export const superUser = () => ({ _id: 'superadmin', schoolId: process.env.SUPERADMIN_ID, fullName: process.env.SUPERADMIN_NAME || 'Super Admin', role: 'superadmin', status: 'verified', image: '', email: '', preferences: {}, isSuper: true });

export const auth = (roles) => async (req, res, next) => {
  try {
    const p = jwt.verify(req.cookies.token, process.env.JWT_SECRET);
    const user = p.sa ? (superEnabled() ? superUser() : null) : await User.findById(p.id);
    if (!user || user.status !== 'verified') return fail(res, 401, 'Please sign in again.');
    if (roles && !roles.includes(user.role)) return fail(res, 403, 'You do not have access to this.');
    req.user = user;
    next();
  } catch { fail(res, 401, 'Please sign in.'); }
};
export const admin = auth(['admin', 'superadmin']);
export const superOnly = auth(['superadmin']);

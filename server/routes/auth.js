import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { User, LoginLog, LEVELS, getAcademic, systemOf } from '../models.js';
import { auth, fail, str, pick, okImage, paging, isSuperLogin, superUser } from '../middleware.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });

const parseUA = (ua = '') => {
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os} (${/Mobile|Android|iPhone/.test(ua) ? 'Mobile' : 'Desktop'})`;
};
const isPrivate = (ip = '') => /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(127|10|192\.168))/.test(ip) || !ip;
async function geo(ip) {
  try {
    const d = await (await fetch(`http://ip-api.com/json/${ip}?fields=status,city,regionName,country`, { signal: AbortSignal.timeout(2500) })).json();
    return d.status === 'success' ? [d.city, d.regionName, d.country].filter(Boolean).join(', ') : '';
  } catch { return ''; }
}
// Best effort: the location lookup never delays or blocks sign-in
async function logLogin(req, { userKey, schoolId, fullName, success }) {
  const ip = req.ip || '';
  const log = await LoginLog.create({ userKey, schoolId, fullName, success, ip, device: parseUA(req.get('user-agent')), location: isPrivate(ip) ? 'Local network' : '' });
  if (!isPrivate(ip)) geo(ip).then((loc) => loc && LoginLog.updateOne({ _id: log._id }, { location: loc })).catch(() => {});
}
const cookie = (res, payload) => res.cookie('token', jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' }), {
  httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5,
});

r.post('/register', limiter, async (req, res) => {
  const schoolId = str(req.body.schoolId), fullName = str(req.body.fullName), password = str(req.body.password), email = str(req.body.email), level = str(req.body.level);
  if (!schoolId || !fullName) return fail(res, 400, 'School ID and full name are required.');
  if (!['student', 'employee'].includes(req.body.role)) return fail(res, 400, 'Choose student or employee.');
  if (req.body.role === 'student' && !LEVELS.includes(level)) return fail(res, 400, 'Choose your education level.');
  if (password.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
  if (await User.exists({ schoolId })) return fail(res, 409, 'This school ID is already registered.');
  await User.create({ schoolId, fullName, email, role: req.body.role, level: req.body.role === 'student' ? level : '', password: await bcrypt.hash(password, 12) });
  res.status(201).json({ message: 'Registered. Wait for an admin to verify your account.' });
});

r.post('/login', limiter, async (req, res) => {
  const schoolId = str(req.body.schoolId), password = str(req.body.password);
  if (isSuperLogin(schoolId, password)) {
    const u = superUser(); cookie(res, { sa: true });
    await logLogin(req, { userKey: 'superadmin', schoolId, fullName: u.fullName, success: true });
    return res.json(u);
  }
  const user = await User.findOne({ schoolId }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    if (user) await logLogin(req, { userKey: String(user._id), schoolId, fullName: user.fullName, success: false });
    return fail(res, 401, 'Wrong school ID or password.');
  }
  if (user.status === 'pending') return fail(res, 403, 'Your account is still waiting for admin verification.');
  if (user.status === 'rejected') return fail(res, 403, 'Your registration was rejected. Contact the school office.');
  cookie(res, { id: user._id });
  await logLogin(req, { userKey: String(user._id), schoolId, fullName: user.fullName, success: true });
  res.json(await User.findById(user._id));
});

r.post('/logout', (_req, res) => res.clearCookie('token').json({ ok: true }));
r.get('/me', auth(), (req, res) => res.json(req.user));

// Users edit their own info. Role, school ID and email are admin-only.
const SELF = ['fullName', 'phone', 'department', 'address', 'birthdate', 'guardianName', 'guardianPhone', 'motherName', 'fatherName', 'image'];
r.patch('/profile', auth(), async (req, res) => {
  if (req.user.isSuper) return fail(res, 400, 'The superadmin profile is managed in the server environment.');
  const update = pick(req.body, SELF);
  if (update.fullName !== undefined && !str(update.fullName)) return fail(res, 400, 'Name is required.');
  if (update.image !== undefined && !okImage(update.image)) return fail(res, 400, 'Image is too large or not a valid picture.');
  if (req.user.role === 'student' && req.body.level !== undefined) {
    if (!LEVELS.includes(req.body.level)) return fail(res, 400, 'Invalid education level.');
    const ac = await getAcademic();
    update.level = req.body.level;
    // A different academic system means the old term no longer applies: the ID must be renewed
    if (systemOf(req.user, ac) !== systemOf({ role: 'student', level: req.body.level }, ac)) update.semester = '';
  }
  res.json(await User.findByIdAndUpdate(req.user._id, update, { new: true, runValidators: true }));
});

r.post('/password', auth(), limiter, async (req, res) => {
  if (req.user.isSuper) return fail(res, 400, 'Change the superadmin password in the server environment.');
  const next = str(req.body.newPassword);
  const u = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(str(req.body.currentPassword), u.password))) return fail(res, 401, 'Current password is incorrect.');
  if (next.length < 8) return fail(res, 400, 'New password must be at least 8 characters.');
  u.password = await bcrypt.hash(next, 12); await u.save();
  res.json({ ok: true });
});

const WIDGETS = ['days', 'hours', 'avg', 'status', 'calendar', 'hoursChart', 'arrivalChart'];
r.patch('/preferences', auth(), async (req, res) => {
  if (req.user.isSuper) return res.json(req.user);
  const $set = {};
  for (const k of WIDGETS) if (typeof req.body.widgets?.[k] === 'boolean') $set[`preferences.widgets.${k}`] = req.body.widgets[k];
  for (const k of ['app', 'email']) if (typeof req.body.notify?.[k] === 'boolean') $set[`preferences.notify.${k}`] = req.body.notify[k];
  if (['light', 'dark'].includes(req.body.theme)) $set['preferences.theme'] = req.body.theme;
  res.json(Object.keys($set).length ? await User.findByIdAndUpdate(req.user._id, { $set }, { new: true }) : req.user);
});

r.get('/logs', auth(), async (req, res) => {
  const { limit, page, skip } = paging(req, 50, 10), f = { userKey: String(req.user._id) };
  const [items, total] = await Promise.all([LoginLog.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit), LoginLog.countDocuments(f)]);
  res.json({ items, total, page, hasMore: skip + items.length < total });
});
export default r;

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { User, Attendance, Setting, getAcademic, currentFor } from '../models.js';
import { auth, admin, fail, str, pick, escapeRegex, paging, dateRange } from '../middleware.js';

const r = Router();
const tapLimiter = rateLimit({ windowMs: 10 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

/* ---- Tap station lock: a PC/laptop must be unlocked with the password the superadmin sets ---- */
const setting = async (k) => (await Setting.findOne({ key: k }))?.value;
const mobile = (req) => /Mobile|Android|iPhone|iPad|iPod/i.test(req.get('user-agent') || '');
const tapOk = async (req) => { try { const p = jwt.verify(req.cookies.tap, process.env.JWT_SECRET); return !!p.tap && String(p.v) === String((await setting('tapVersion')) || '0'); } catch { return false; } };
const unlockLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
r.get('/tap/status', async (req, res) => res.json({ configured: !!(await setting('tapPassword')), unlocked: await tapOk(req), deviceOk: !mobile(req) }));
r.post('/tap/unlock', unlockLimiter, async (req, res) => {
  if (mobile(req)) return fail(res, 403, 'The tap station only runs on a PC or laptop.');
  const hash = await setting('tapPassword');
  if (!hash) return fail(res, 409, 'The superadmin has not set a tap station password yet.');
  if (!(await bcrypt.compare(str(req.body.password), hash))) return fail(res, 401, 'Wrong password.');
  res.cookie('tap', jwt.sign({ tap: true, v: (await setting('tapVersion')) || '0' }, process.env.JWT_SECRET, { expiresIn: '30d' }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 864e5 });
  res.json({ ok: true });
});
r.post('/tap/lock', (_req, res) => res.clearCookie('tap').json({ ok: true }));

// Public: returns only what the pop-up needs
r.post('/tap', tapLimiter, async (req, res) => {
  if (mobile(req) || !(await tapOk(req))) return res.status(401).json({ code: 'LOCKED', message: 'The tap station is locked.' });
  const rfid = str(req.body.rfid);
  const user = rfid && (await User.findOne({ rfid }));
  if (!user || user.status !== 'verified') return fail(res, 404, 'This ID is not registered.');
  const cur = currentFor(user, await getAcademic());
  if (cur && user.semester !== cur)
    return res.status(403).json({ code: 'SEMESTER', message: `This ID is not active for ${cur}. Please see the Admin or MIS office to renew it.`, fullName: user.fullName, image: user.image, department: user.department });
  const last = await Attendance.findOne({ user: user._id }).sort({ timestamp: -1 });
  const type = last?.type === 'in' ? 'out' : 'in';
  const rec = await Attendance.create({ user: user._id, type });
  res.json({ fullName: user.fullName, image: user.image, department: user.department, type, timestamp: rec.timestamp });
});

const list = async (req, res, base = {}) => {
  const { limit, page, skip } = paging(req, 500);
  const f = { ...base }, { type, from, to } = req.query;
  if (['in', 'out'].includes(type)) f.type = type;
  const ts = dateRange(from, to); if (ts) f.timestamp = ts;
  if (!base.user && /^[a-f0-9]{24}$/.test(str(req.query.userId))) f.user = req.query.userId;
  else if (!base.user && str(req.query.q)) {
    const re = new RegExp(escapeRegex(str(req.query.q)), 'i');
    f.user = { $in: await User.find({ $or: [{ fullName: re }, { schoolId: re }] }).distinct('_id') };
  }
  const [items, total] = await Promise.all([
    Attendance.find(f).sort({ timestamp: -1 }).skip(skip).limit(limit).populate('user', base.user ? 'fullName schoolId role' : 'fullName schoolId role rfid'),
    Attendance.countDocuments(f),
  ]);
  res.json({ items, total, page, hasMore: skip + items.length < total });
};

r.get('/mine', auth(), (req, res) => list(req, res, { user: req.user._id }));
r.get('/', admin, (req, res) => list(req, res));

r.post('/', admin, async (req, res) => {
  const user = await User.findOne({ schoolId: str(req.body.schoolId) });
  if (!user) return fail(res, 404, 'No user with that school ID.');
  if (!['in', 'out'].includes(req.body.type)) return fail(res, 400, 'Type must be in or out.');
  res.status(201).json(await Attendance.create({ user: user._id, type: req.body.type, timestamp: req.body.timestamp }));
});
r.patch('/:id', admin, async (req, res) =>
  res.json(await Attendance.findByIdAndUpdate(req.params.id, pick(req.body, ['type', 'timestamp']), { new: true, runValidators: true })));
r.delete('/:id', admin, async (req, res) => res.json(await Attendance.findByIdAndDelete(req.params.id)));
export default r;

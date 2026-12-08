import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { User, Attendance, getAcademic, currentFor } from '../models.js';
import { auth, admin, fail, str, pick, escapeRegex, paging, dateRange } from '../middleware.js';

const r = Router();
const tapLimiter = rateLimit({ windowMs: 10 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

// Public: returns only what the pop-up needs
r.post('/tap', tapLimiter, async (req, res) => {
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

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, Attendance, Semester, LEVELS, getAcademic, systemOf, currentFor } from '../models.js';
import { admin, fail, str, pick, escapeRegex, paging, okImage } from '../middleware.js';

const r = Router();
const PROFILE = ['schoolId', 'fullName', 'role', 'status', 'image', 'email', 'phone', 'department', 'address', 'birthdate', 'extra', 'guardianName', 'guardianPhone', 'motherName', 'fatherName', 'semester', 'level'];
const isSuper = (req) => req.user.role === 'superadmin';
const badSem = async (s) => !!s && !(await Semester.exists({ name: s }));
const dup = (e) => [e.code === 11000 ? 409 : 400, e.code === 11000 ? 'School ID already exists.' : e.message];

// Which users belong to an academic system (quarter or semester)?
const sysMatch = (s, ac) => {
  const quarterLevels = LEVELS.filter((l) => ac.levelSystems[l] === 'quarter');
  const stu = s === 'quarter' ? { role: 'student', level: { $in: quarterLevels } } : { role: 'student', level: { $nin: quarterLevels } };
  return { $or: [stu, ...(ac.employeeSystem === s ? [{ role: 'employee' }] : [])] };
};
const staleQuery = (ac, expired) => {
  const parts = ['quarter', 'semester'].filter((s) => ac.current[s])
    .map((s) => ({ $and: [sysMatch(s, ac), { status: 'verified' }, { semester: expired ? { $ne: ac.current[s] } : ac.current[s] }] }));
  return parts.length ? { $or: parts } : null;
};

r.get('/', admin, async (req, res) => {
  const { limit, page, skip } = paging(req);
  const { role, status, card, sem, level, q } = req.query, f = {}, and = [];
  if (['student', 'employee', 'admin'].includes(role)) f.role = role;
  else if (req.query.notAdmin === '1') f.role = { $ne: 'admin' };
  if (['pending', 'verified', 'rejected'].includes(status)) f.status = status;
  if (LEVELS.includes(level)) f.level = level;
  if (card === 'has') f.rfid = { $exists: true };
  if (card === 'none') f.rfid = { $exists: false };
  if (str(q)) { const re = new RegExp(escapeRegex(str(q)), 'i'); and.push({ $or: [{ fullName: re }, { schoolId: re }] }); }
  if (['current', 'expired'].includes(sem)) and.push(staleQuery(await getAcademic(), sem === 'expired') || { _id: null });
  if (and.length) f.$and = and;
  const [items, total] = await Promise.all([User.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit), User.countDocuments(f)]);
  res.json({ items, total, page, hasMore: skip + items.length < total });
});

r.get('/stats', admin, async (_req, res) => {
  const st = staleQuery(await getAcademic(), true);
  const [total, pending, cards, expired] = await Promise.all([
    User.countDocuments(), User.countDocuments({ status: 'pending' }), User.countDocuments({ rfid: { $exists: true } }), st ? User.countDocuments(st) : 0,
  ]);
  res.json({ total, pending, cards, expired });
});

r.get('/by-card/:rfid', admin, async (req, res) => {
  const u = await User.findOne({ rfid: str(req.params.rfid) });
  u ? res.json(u) : fail(res, 404, 'This card is not registered to anyone.');
});
r.get('/:id', admin, async (req, res) => {
  const u = await User.findById(req.params.id).catch(() => null);
  u ? res.json(u) : fail(res, 404, 'User not found.');
});

r.post('/', admin, async (req, res) => {
  const password = str(req.body.password);
  if (password.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
  if (req.body.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can create admins.');
  if (await badSem(req.body.semester)) return fail(res, 400, 'Pick a term from the list.');
  if (req.body.image && !okImage(req.body.image)) return fail(res, 400, 'Invalid image.');
  try { res.status(201).json(await User.create({ ...pick(req.body, PROFILE), password: await bcrypt.hash(password, 12) })); }
  catch (e) { fail(res, ...dup(e)); }
});

r.patch('/:id', admin, async (req, res) => {
  const target = await User.findById(req.params.id).catch(() => null);
  if (!target) return fail(res, 404, 'User not found.');
  if (target.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can edit admins.');
  const update = pick(req.body, PROFILE), pw = str(req.body.password);
  if (update.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can make someone an admin.');
  if (pw) { if (pw.length < 8) return fail(res, 400, 'Password must be at least 8 characters.'); update.password = await bcrypt.hash(pw, 12); }
  if (await badSem(update.semester)) return fail(res, 400, 'Pick a term from the list.');
  if (update.image && !okImage(update.image)) return fail(res, 400, 'Invalid image.');
  if (req.params.id === String(req.user._id) && (update.role || update.status)) return fail(res, 400, "You can't change your own role or status.");
  // Changing level or role can switch the academic system; the old term then no longer applies
  if ((update.level !== undefined || update.role) && update.semester === undefined) {
    const ac = await getAcademic();
    if (systemOf(target, ac) !== systemOf({ role: update.role || target.role, level: update.level ?? target.level }, ac)) update.semester = '';
  }
  try { res.json(await User.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })); }
  catch (e) { fail(res, ...dup(e)); }
});

r.delete('/:id', admin, async (req, res) => {
  const target = await User.findById(req.params.id).catch(() => null);
  if (!target) return fail(res, 404, 'User not found.');
  if (target.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can delete admins.');
  if (req.params.id === String(req.user._id)) return fail(res, 400, "You can't delete your own account.");
  await Promise.all([target.deleteOne(), Attendance.deleteMany({ user: target._id })]);
  res.json({ ok: true });
});

// Link a card. The user's term becomes the current term of their academic system.
r.post('/:id/rfid', admin, async (req, res) => {
  const rfid = str(req.body.rfid);
  if (!rfid) return fail(res, 400, 'No card detected.');
  const owner = await User.findOne({ rfid });
  if (owner && String(owner._id) !== req.params.id) return fail(res, 409, `This card already belongs to ${owner.fullName}.`);
  const u = await User.findById(req.params.id);
  if (!u) return fail(res, 404, 'User not found.');
  if (u.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can update an admin ID card.');
  u.rfid = rfid; u.semester = currentFor(u, await getAcademic()) || u.semester; await u.save();
  res.json(u);
});
r.delete('/:id/rfid', admin, async (req, res) => {
  const t = await User.findById(req.params.id);
  if (!t) return fail(res, 404, 'User not found.');
  if (t.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can update an admin ID card.');
  res.json(await User.findByIdAndUpdate(req.params.id, { $unset: { rfid: 1 } }, { new: true }));
});

// Renew for the current term of the user's own academic system. The card must belong to this user.
r.post('/:id/renew', admin, async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) return fail(res, 404, 'User not found.');
  const sys = systemOf(u, await getAcademic()), cur = currentFor(u, await getAcademic());
  if (u.role === 'admin' && !isSuper(req)) return fail(res, 403, 'Only the superadmin can update an admin ID card.');
  if (!sys) return fail(res, 400, 'Admins do not need renewal.');
  if (!cur) return fail(res, 400, `Set the current ${sys} term in Settings first.`);
  if (!u.rfid || u.rfid !== str(req.body.rfid)) return fail(res, 409, `This card does not belong to ${u.fullName}.`);
  if (u.semester === cur) return res.json({ already: true, semester: cur, user: u });
  u.semester = cur; await u.save();
  res.json({ already: false, semester: cur, user: u });
});
export default r;

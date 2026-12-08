import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User, Attendance, Semester, TERMS, LEVELS } from '../models.js';
import { admin, fail, str, pick, dateRange } from '../middleware.js';

const r = Router();
const FIELDS = ['schoolId', 'fullName', 'role', 'status', 'level', 'semester', 'email', 'phone', 'department', 'address', 'birthdate', 'guardianName', 'guardianPhone', 'motherName', 'fatherName', 'image', 'rfid'];

// Export: type = users | attendance | backup. Passwords are only included for the superadmin on request.
r.get('/export', admin, async (req, res) => {
  const type = ['users', 'attendance', 'backup'].includes(req.query.type) ? req.query.type : 'backup';
  const out = { app: 'CampusCheck', version: 1, type, exportedAt: new Date().toISOString() };
  if (type !== 'attendance') {
    const withPw = req.user.role === 'superadmin' && req.query.passwords === '1';
    const users = await User.find().select(withPw ? '+password' : '').lean();
    out.users = users.map((u) => ({ ...pick(u, FIELDS), ...(withPw ? { passwordHash: u.password } : {}) }));
  }
  if (type !== 'users') {
    const f = {}, ts = dateRange(req.query.from, req.query.to); if (ts) f.timestamp = ts;
    const rows = await Attendance.find(f).sort({ timestamp: 1 }).populate('user', 'schoolId fullName').lean();
    out.attendance = rows.filter((a) => a.user).map((a) => ({ schoolId: a.user.schoolId, fullName: a.user.fullName, type: a.type, timestamp: a.timestamp }));
  }
  if (type === 'backup') out.semesters = (await Semester.find().lean()).map((s) => pick(s, ['schoolYear', 'term', 'system', 'name']));
  res.json(out);
});

// Import a file exported from CampusCheck. Existing users (same school ID) are updated, others are created.
r.post('/import', admin, async (req, res) => {
  const d = req.body;
  if (d?.app !== 'CampusCheck' || !Array.isArray(d.users || d.attendance || [])) return fail(res, 400, 'This file is not a CampusCheck export.');
  const isSuper = req.user.role === 'superadmin';
  const users = (d.users || []).slice(0, 20000), att = (d.attendance || []).slice(0, 200000);
  const stat = { usersCreated: 0, usersUpdated: 0, usersSkipped: 0, attendanceAdded: 0, termsAdded: 0 };

  for (const s of d.semesters || []) {
    const system = ['quarter', 'semester'].includes(s.system) ? s.system : null;
    if (!system || !TERMS[system].includes(s.term) || !/^\d{4}-\d{4}$/.test(s.schoolYear)) continue;
    const name = `${s.schoolYear} ${s.term}`;
    if (!(await Semester.exists({ name }))) { await Semester.create({ schoolYear: s.schoolYear, term: s.term, system, name }); stat.termsAdded++; }
  }
  for (const raw of users) {
    const schoolId = str(raw.schoolId);
    if (!schoolId || !str(raw.fullName) || !['student', 'employee', 'admin'].includes(raw.role) || (raw.role === 'admin' && !isSuper)) { stat.usersSkipped++; continue; }
    const f = pick(raw, FIELDS.filter((k) => k !== 'schoolId' && k !== 'rfid'));
    if (f.level && !LEVELS.includes(f.level)) f.level = '';
    if (!['pending', 'verified', 'rejected'].includes(f.status)) f.status = 'pending';
    if (str(raw.rfid) && !(await User.exists({ rfid: raw.rfid, schoolId: { $ne: schoolId } }))) f.rfid = str(raw.rfid);
    const existing = await User.findOne({ schoolId });
    try {
      if (existing) { if (existing.role === 'admin' && !isSuper) { stat.usersSkipped++; continue; } await User.updateOne({ _id: existing._id }, f); stat.usersUpdated++; }
      else {
        const password = isSuper && /^\$2[aby]\$/.test(raw.passwordHash || '') ? raw.passwordHash : await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
        await User.create({ ...f, schoolId, password }); stat.usersCreated++;
      }
    } catch { stat.usersSkipped++; }
  }
  const ids = new Map((await User.find({ schoolId: { $in: [...new Set(att.map((a) => str(a.schoolId)))] } }).select('schoolId')).map((u) => [u.schoolId, u._id]));
  const ops = att.filter((a) => ids.has(str(a.schoolId)) && ['in', 'out'].includes(a.type) && !isNaN(new Date(a.timestamp)))
    .map((a) => { const doc = { user: ids.get(str(a.schoolId)), type: a.type, timestamp: new Date(a.timestamp) }; return { updateOne: { filter: doc, update: { $setOnInsert: doc }, upsert: true } }; });
  for (let i = 0; i < ops.length; i += 1000) stat.attendanceAdded += (await Attendance.bulkWrite(ops.slice(i, i + 1000), { ordered: false })).upsertedCount;
  res.json(stat);
});
export default r;

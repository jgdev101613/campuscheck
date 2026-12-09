import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Semester, Setting, User, TERMS, LEVELS, getAcademic, setSetting } from '../models.js';
import { admin, superOnly, fail, str } from '../middleware.js';

const r = Router();
const order = (a, b) => b.schoolYear.localeCompare(a.schoolYear) || [...TERMS.quarter, ...TERMS.semester].indexOf(a.term) - [...TERMS.quarter, ...TERMS.semester].indexOf(b.term);
const payload = async () => ({ ...(await getAcademic()), levels: LEVELS, terms: TERMS, semesters: (await Semester.find()).sort(order) });
const SYS = ['quarter', 'semester'];

r.get('/', async (_req, res) => res.json(await payload()));

// Set the current term of one academic system
r.patch('/current', admin, async (req, res) => {
  const system = str(req.body.system), name = str(req.body.semester);
  if (!SYS.includes(system) || !(await Semester.exists({ name, system }))) return fail(res, 400, 'Pick a term from the list.');
  await setSetting(`current.${system}`, name);
  res.json(await payload());
});

// Which academic system each level (and employees) follow
r.patch('/systems', admin, async (req, res) => {
  const { levelSystems = {}, employeeSystem } = req.body;
  const clean = {};
  for (const l of LEVELS) if (levelSystems[l] !== undefined) { if (!SYS.includes(levelSystems[l])) return fail(res, 400, 'Invalid system.'); clean[l] = levelSystems[l]; }
  if (employeeSystem !== undefined) { if (!SYS.includes(employeeSystem)) return fail(res, 400, 'Invalid system.'); await setSetting('employeeSystem', employeeSystem); }
  if (Object.keys(clean).length) await setSetting('levelSystems', JSON.stringify({ ...(await getAcademic()).levelSystems, ...clean }));
  res.json(await payload());
});

r.post('/semesters', admin, async (req, res) => {
  const schoolYear = str(req.body.schoolYear), term = str(req.body.term);
  const m = /^(\d{4})-(\d{4})$/.exec(schoolYear);
  if (!m || +m[2] !== +m[1] + 1) return fail(res, 400, 'School year must look like 2026-2027.');
  const system = SYS.find((s) => TERMS[s].includes(term));
  if (!system) return fail(res, 400, 'Choose a valid term.');
  const name = `${schoolYear} ${term}`;
  if (await Semester.exists({ name })) return fail(res, 409, `${name} already exists.`);
  await Semester.create({ schoolYear, term, system, name });
  res.status(201).json(await payload());
});

r.delete('/semesters/:id', admin, async (req, res) => {
  const s = await Semester.findById(req.params.id).catch(() => null);
  if (!s) return fail(res, 404, 'Term not found.');
  if (s.name === (await getAcademic()).current[s.system]) return fail(res, 400, "You can't delete the current term.");
  const used = await User.countDocuments({ semester: s.name });
  if (used) return fail(res, 409, `${used} user(s) are still on ${s.name}. Move them first.`);
  await s.deleteOne();
  res.json(await payload());
});

// Superadmin only: password that unlocks the tap station. Changing it locks every station again.
r.patch('/tap-password', superOnly, async (req, res) => {
  const pw = str(req.body.password);
  if (pw.length < 6) return fail(res, 400, 'Use at least 6 characters.');
  await setSetting('tapPassword', await bcrypt.hash(pw, 12));
  await setSetting('tapVersion', (parseInt((await Setting.findOne({ key: 'tapVersion' }))?.value) || 0) + 1);
  res.json({ ok: true });
});

// Superadmin only: shows typing fields for every RFID scan screen
r.patch('/test-mode', superOnly, async (req, res) => {
  await setSetting('testMode', !!req.body.enabled);
  res.json(await payload());
});
export default r;

import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const LEVELS = ['Kinder', 'Elementary', 'Junior High', 'Senior High', 'College'];
export const TERMS = { quarter: ['1st Quarter', '2nd Quarter', '3rd Quarter', '4th Quarter'], semester: ['1st Semester', '2nd Semester', 'Summer'] };
export const DEFAULT_SYSTEMS = { Kinder: 'quarter', Elementary: 'quarter', 'Junior High': 'quarter', 'Senior High': 'semester', College: 'semester' };

const userSchema = new Schema({
  schoolId: { type: String, required: true, unique: true, trim: true },
  fullName: { type: String, required: true, trim: true },
  role: { type: String, enum: ['student', 'employee', 'admin'], required: true },
  status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
  password: { type: String, required: true, select: false },
  rfid: { type: String, unique: true, sparse: true, trim: true },
  image: { type: String, default: '' }, // Base64 data URL
  level: { type: String, enum: [...LEVELS, ''], default: '' }, // students only
  semester: { type: String, default: '' }, // current term name, e.g. "2026-2027 1st Quarter"
  email: { type: String, default: '' }, // only admins can change it
  phone: { type: String, default: '' },
  department: { type: String, default: '' },
  address: { type: String, default: '' },
  birthdate: { type: Date },
  guardianName: { type: String, default: '' },
  guardianPhone: { type: String, default: '' },
  motherName: { type: String, default: '' },
  fatherName: { type: String, default: '' },
  preferences: { type: Schema.Types.Mixed, default: {} },
  allowStudentMessages: { type: Boolean, default: true }, // students can't message this user when false (employees and admins always can)
  lastActiveAt: { type: Date },
  extra: { type: Map, of: String, default: {} },
}, { timestamps: true });

const attendanceSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['in', 'out'], required: true },
  timestamp: { type: Date, default: Date.now, index: true },
});

export const User = model('User', userSchema);
export const Attendance = model('Attendance', attendanceSchema);
export const Setting = model('Setting', new Schema({ key: { type: String, unique: true }, value: String }));
export const Semester = model('Semester', new Schema({
  schoolYear: { type: String, required: true },
  term: { type: String, required: true },
  system: { type: String, enum: ['quarter', 'semester'], required: true },
  name: { type: String, unique: true }, // "2026-2027 1st Semester"
}));
export const LoginLog = model('LoginLog', new Schema({
  userKey: { type: String, index: true }, schoolId: String, fullName: String, success: Boolean, ip: String, device: String, location: String,
}, { timestamps: true }));
export const Announcement = model('Announcement', new Schema({
  title: { type: String, required: true }, body: { type: String, required: true }, author: String,
  reactions: { type: [new Schema({ user: String, type: String }, { _id: false })], default: [] },
  readBy: { type: [String], default: [], index: true },
}, { timestamps: true }));
export const PushSub = model('PushSub', new Schema({ userKey: { type: String, index: true }, endpoint: { type: String, unique: true }, keys: { p256dh: String, auth: String } }, { timestamps: true }));

/* ---------- academic system helpers ---------- */
export const setSetting = (key, value) => Setting.findOneAndUpdate({ key }, { value: String(value) }, { upsert: true });
export async function getAcademic() {
  const rows = Object.fromEntries((await Setting.find()).map((s) => [s.key, s.value]));
  let custom = {}; try { custom = JSON.parse(rows.levelSystems || '{}'); } catch { /* ignore */ }
  return {
    current: { quarter: rows['current.quarter'] || '', semester: rows['current.semester'] || '' },
    levelSystems: { ...DEFAULT_SYSTEMS, ...custom },
    employeeSystem: rows.employeeSystem || 'semester',
    testMode: rows.testMode === 'true',
  };
}
export const systemOf = (u, ac) => (u.role === 'employee' ? ac.employeeSystem : u.role === 'student' ? ac.levelSystems[u.level] || 'semester' : null);
export const currentFor = (u, ac) => { const s = systemOf(u, ac); return s ? ac.current[s] : ''; };

/* ---------- messaging ---------- */
const memberSchema = new Schema({
  user: { type: String, required: true },
  state: { type: String, enum: ['active', 'invited', 'declined', 'left'], default: 'active' },
  role: { type: String, default: 'member' },
  hidden: { type: Boolean, default: false }, // "deleted" on this person's side only
  archived: { type: Boolean, default: false },
  muted: { type: Boolean, default: false },
  deletedAt: Date, // messages before this are hidden for them
  lastReadAt: { type: Date, default: () => new Date(0) },
  invitedBy: String,
}, { _id: false });
export const Conversation = model('Conversation', new Schema({
  type: { type: String, enum: ['private', 'group'], required: true },
  title: String, createdBy: String,
  pinned: { type: Boolean, default: false }, // started by an admin: pinned on top, only staff can delete it
  closed: { type: Boolean, default: false }, // deleted for everyone by staff (kept for monitoring)
  pairKey: { type: String, unique: true, sparse: true },
  members: [memberSchema],
  lastMessageAt: { type: Date, default: Date.now, index: true },
  last: { id: String, text: String, sender: String, deleted: Boolean, system: Boolean },
}, { timestamps: true }));
const messageSchema = new Schema({
  conv: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender: { type: String, required: true },
  text: { type: String, required: true },
  reactions: { type: [new Schema({ user: String, type: String }, { _id: false })], default: [] },
  history: { type: [new Schema({ text: String, at: Date }, { _id: false })], default: [] }, // earlier versions, visible to admins
  editedAt: Date,
  system: String, // joined | declined | left: shown as a notice in the chat
  deleted: { type: Boolean, default: false }, // unsent: hidden from members, kept for admins
}, { timestamps: true });
messageSchema.index({ conv: 1, _id: -1 });
export const Message = model('Message', messageSchema);

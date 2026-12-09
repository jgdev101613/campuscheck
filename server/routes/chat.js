import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { User, Conversation, Message } from '../models.js';
import { auth, fail, str, escapeRegex, paging } from '../middleware.js';
import { sendTo, isOnline } from '../ws.js';

const r = Router();
const TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];
const OID = /^[a-f0-9]{24}$/;
const chat = auth(['student', 'employee', 'admin', 'superadmin']);
const staff = auth(['admin', 'superadmin']);
const superOnly = auth(['superadmin']);
const isStaff = (req) => ['admin', 'superadmin'].includes(req.user.role);
const key = (req) => String(req.user._id);
const mem = (c, k) => c.members.find((m) => m.user === k);
const sendLimiter = rateLimit({ windowMs: 60_000, limit: 90, keyGenerator: (req) => String(req.user?._id || 'x'), standardHeaders: true, legacyHeaders: false });
r.param('id', (_req, res, next, id) => (OID.test(id) ? next() : fail(res, 404, 'Not found.')));

const card = (u) => ({ _id: String(u._id), schoolId: u.schoolId, fullName: u.fullName, image: u.image, role: u.role, level: u.level, online: isOnline(String(u._id)), lastActiveAt: u.lastActiveAt, acceptsStudents: u.allowStudentMessages !== false });
const superCard = () => ({ _id: 'superadmin', schoolId: 'Superadmin', fullName: process.env.SUPERADMIN_NAME || 'Super Admin', image: '', role: 'superadmin', online: isOnline('superadmin'), acceptsStudents: true });
const FIELDS = 'fullName image role level schoolId lastActiveAt allowStudentMessages';
const peopleOf = async (convs) => {
  const ids = [...new Set(convs.flatMap((c) => c.members.map((m) => m.user)))];
  const map = new Map((await User.find({ _id: { $in: ids.filter((x) => OID.test(x)) } }).select(FIELDS).lean()).map((u) => [String(u._id), card(u)]));
  if (ids.includes('superadmin')) map.set('superadmin', superCard());
  return map;
};

function shapeConv(c, k, pm, reveal = false) {
  const me = k && mem(c, k);
  const members = c.members.filter((m) => reveal || c.type === 'group' || m.state !== 'declined').map((m) => ({ ...(pm.get(m.user) || { _id: m.user, fullName: 'Deleted user' }), state: m.state, groupRole: m.role, lastReadAt: m.lastReadAt }));
  const last = c.last?.id ? { ...c.last, text: c.last.deleted && !reveal ? '' : c.last.text } : null;
  return { _id: String(c._id), type: c.type, title: c.title, createdBy: c.createdBy, pinned: !!c.pinned, closed: !!c.closed, members,
    other: c.type === 'private' ? members.find((m) => m._id !== k) : null, last, lastMessageAt: c.lastMessageAt,
    unread: !!(me && last && last.sender !== k && new Date(me.lastReadAt) < new Date(c.lastMessageAt)),
    state: me?.state, invitedBy: me?.invitedBy, archived: !!me?.archived, muted: !!me?.muted };
}
const msgShape = (m, k, reveal = false) => {
  const counts = Object.fromEntries(TYPES.map((t) => [t, 0])); let mine = null;
  for (const x of m.reactions || []) { if (counts[x.type] !== undefined) counts[x.type]++; if (x.user === k) mine = x.type; }
  const o = { _id: String(m._id), conv: String(m.conv), sender: m.sender, system: m.system || null, text: m.deleted && !reveal ? '' : m.text, deleted: !!m.deleted, editedAt: m.editedAt || null, createdAt: m.createdAt, counts, total: (m.reactions || []).length, mine };
  if (reveal) o.history = m.history || [];
  return o;
};
const activeKeys = (c) => c.members.filter((m) => m.state === 'active').map((m) => m.user);
const emitMsg = (c, m, event, extra = {}) => { for (const mm of c.members) if (mm.state === 'active') sendTo(mm.user, { t: event, conv: String(c._id), message: msgShape(m, mm.user), muted: !!mm.muted, ...extra }); };
const myConv = async (req, k) => { const c = await Conversation.findById(req.params.id); const m = c && !c.closed && mem(c, k); return m ? { c, m } : {}; };
const lockedForUser = (req, c) => c.pinned && !isStaff(req); // started by staff: users can't delete, archive or leave it

// A notice inside the chat ("Ana accepted the invitation") that also updates the chat list
async function notice(c, actorKey, actorName, text, kind) {
  const msg = await Message.create({ conv: c._id, sender: actorKey, text, system: kind });
  await Conversation.updateOne({ _id: c._id }, { $set: { lastMessageAt: msg.createdAt, last: { id: String(msg._id), text: `${actorName} ${text}`.slice(0, 140), sender: actorKey, deleted: false, system: true } } });
  const fresh = await Conversation.findById(c._id);
  emitMsg(fresh, msg.toObject(), 'message', { system: true, fromName: actorName });
}

/* ----- find people ----- */
r.get('/users', chat, async (req, res) => {
  const { limit, page, skip } = paging(req, 30, 15), f = { status: 'verified' };
  if (OID.test(key(req))) f._id = { $ne: req.user._id };
  if (str(req.query.q)) { const re = new RegExp(escapeRegex(str(req.query.q)), 'i'); f.$or = [{ fullName: re }, { schoolId: re }]; }
  const [items, total] = await Promise.all([User.find(f).sort({ fullName: 1 }).skip(skip).limit(limit).select(FIELDS).lean(), User.countDocuments(f)]);
  res.json({ items: items.map((u) => ({ ...card(u), blocked: req.user.role === 'student' && u.allowStudentMessages === false })), total, page, hasMore: skip + items.length < total });
});
r.patch('/settings', chat, async (req, res) => res.json(req.user.isSuper ? req.user : await User.findByIdAndUpdate(req.user._id, { allowStudentMessages: !!req.body.allowStudents }, { new: true })));

/* ----- conversations ----- */
r.get('/conversations', chat, async (req, res) => {
  const { limit, page, skip } = paging(req, 50, 15), k = key(req), arch = req.query.archived === '1';
  const f = { closed: { $ne: true }, members: { $elemMatch: { user: k, state: 'active', hidden: { $ne: true }, archived: arch ? true : { $ne: true } } } };
  const sort = isStaff(req) ? { lastMessageAt: -1 } : { pinned: -1, lastMessageAt: -1 }; // staff chats are pinned on top for users
  const [items, total] = await Promise.all([Conversation.find(f).sort(sort).skip(skip).limit(limit).lean(), Conversation.countDocuments(f)]);
  const pm = await peopleOf(items);
  res.json({ items: items.map((c) => shapeConv(c, k, pm)), total, page, hasMore: skip + items.length < total });
});
r.get('/invites', chat, async (req, res) => {
  const k = key(req), items = await Conversation.find({ closed: { $ne: true }, members: { $elemMatch: { user: k, state: 'invited' } } }).sort({ createdAt: -1 }).limit(30).lean();
  const pm = await peopleOf(items);
  res.json(items.map((c) => ({ ...shapeConv(c, k, pm), inviter: pm.get(c.createdBy) })));
});
r.get('/unread-count', chat, async (req, res) => {
  const k = key(req);
  const convs = await Conversation.find({ closed: { $ne: true }, members: { $elemMatch: { user: k, state: 'active', hidden: { $ne: true } } }, 'last.sender': { $nin: [k, null] } }).select('members lastMessageAt').sort({ lastMessageAt: -1 }).limit(300).lean();
  const unread = convs.filter((c) => { const m = mem(c, k); return !m.muted && !m.archived && new Date(m.lastReadAt) < new Date(c.lastMessageAt); }).length;
  res.json({ count: unread + (await Conversation.countDocuments({ closed: { $ne: true }, members: { $elemMatch: { user: k, state: 'invited' } } })) });
});
r.get('/conversations/:id', chat, async (req, res) => {
  const k = key(req), { c } = await myConv(req, k);
  if (!c) return fail(res, 404, 'Conversation not found.');
  res.json(shapeConv(c, k, await peopleOf([c])));
});

r.post('/conversations', chat, async (req, res) => {
  const k = key(req);
  if (req.body.type === 'private') {
    const other = OID.test(str(req.body.userId)) ? await User.findOne({ _id: req.body.userId, status: 'verified' }) : null;
    if (!other || String(other._id) === k) return fail(res, 404, 'User not found.');
    if (req.user.role === 'student' && other.allowStudentMessages === false) return fail(res, 403, `${other.fullName} is not accepting messages from students.`);
    const pin = isStaff(req) && other.role !== 'admin'; // a message from staff to a user is pinned
    const pairKey = [k, String(other._id)].sort().join(':');
    let c = await Conversation.findOne({ pairKey });
    if (!c) c = await Conversation.create({ type: 'private', pairKey, createdBy: k, pinned: pin, members: [{ user: k, hidden: true }, { user: String(other._id), hidden: true }] });
    else {
      if (c.closed) { c.closed = false; c.members.forEach((m) => { m.hidden = true; m.archived = false; m.deletedAt = new Date(); }); }
      if (pin) c.pinned = true;
      await c.save();
    }
    return res.status(201).json(shapeConv(c, k, await peopleOf([c])));
  }
  const title = str(req.body.title).slice(0, 60);
  if (!title) return fail(res, 400, 'Give the group a name.');
  const ids = [...new Set((req.body.userIds || []).map(String).filter((x) => OID.test(x) && x !== k))].slice(0, 49);
  const users = await User.find({ _id: { $in: ids }, status: 'verified' }).select('_id');
  if (!users.length) return fail(res, 400, 'Pick at least one person.');
  const c = await Conversation.create({ type: 'group', title, createdBy: k, pinned: isStaff(req), members: [{ user: k, role: 'owner', lastReadAt: new Date() }, ...users.map((u) => ({ user: String(u._id), state: 'invited', invitedBy: k, hidden: true }))] });
  for (const u of users) sendTo(String(u._id), { t: 'invite', conv: String(c._id), by: req.user.fullName, title });
  res.status(201).json(shapeConv(c, k, await peopleOf([c])));
});

// Accept or reject a group invitation. The group is told either way.
r.post('/conversations/:id/respond', chat, async (req, res) => {
  const k = key(req), { c, m } = await myConv(req, k);
  if (!c || m.state !== 'invited') return fail(res, 404, 'No invitation found.');
  const accept = !!req.body.accept;
  await Conversation.updateOne({ _id: c._id, 'members.user': k }, { $set: accept ? { 'members.$.state': 'active', 'members.$.hidden': false, 'members.$.lastReadAt': new Date() } : { 'members.$.state': 'declined' } });
  await notice(c, k, req.user.fullName, accept ? 'accepted the invitation' : 'declined the invitation', accept ? 'joined' : 'declined');
  sendTo([...activeKeys(c), k], { t: 'conv', conv: String(c._id) });
  res.json({ ok: true, accepted: accept, conv: String(c._id) });
});

r.post('/conversations/:id/leave', chat, async (req, res) => {
  const k = key(req), { c, m } = await myConv(req, k);
  if (!c || c.type !== 'group' || m.state !== 'active') return fail(res, 404, 'Group not found.');
  if (lockedForUser(req, c)) return fail(res, 403, 'This group was started by school staff and can’t be left.');
  await Conversation.updateOne({ _id: c._id, 'members.user': k }, { $set: { 'members.$.state': 'left' } });
  await notice(c, k, req.user.fullName, 'left the group', 'left');
  sendTo([...activeKeys(c), k], { t: 'conv', conv: String(c._id) });
  res.json({ ok: true });
});

const memberFlag = (field) => async (req, res) => {
  const k = key(req), { c } = await myConv(req, k);
  if (!c) return fail(res, 404, 'Conversation not found.');
  const on = !!req.body[field];
  if (field === 'archived' && on && lockedForUser(req, c)) return fail(res, 403, 'A chat started by school staff stays in your chats.');
  await Conversation.updateOne({ _id: c._id, 'members.user': k }, { $set: { [`members.$.${field}`]: on } });
  sendTo(k, { t: 'conv', conv: String(c._id) });
  res.json({ ok: true });
};
r.post('/conversations/:id/archive', chat, memberFlag('archived'));
r.post('/conversations/:id/mute', chat, memberFlag('muted'));

// Delete the conversation on my side only (not allowed for chats started by staff)
r.delete('/conversations/:id', chat, async (req, res) => {
  const k = key(req), { c } = await myConv(req, k);
  if (!c) return fail(res, 404, 'Conversation not found.');
  if (lockedForUser(req, c)) return fail(res, 403, 'This chat was started by school staff and can only be deleted by an admin.');
  await Conversation.updateOne({ _id: c._id, 'members.user': k }, { $set: { 'members.$.hidden': true, 'members.$.deletedAt': new Date() } });
  sendTo(k, { t: 'conv', conv: String(c._id) });
  res.json({ ok: true });
});
// Staff: delete for everyone (both sides). The messages stay available to the monitor.
r.delete('/conversations/:id/all', staff, async (req, res) => {
  const { c } = await myConv(req, key(req));
  if (!c) return fail(res, 404, 'Conversation not found.');
  c.closed = true; await c.save();
  sendTo(c.members.map((m) => m.user), { t: 'conv', conv: String(c._id) });
  res.json({ ok: true });
});

r.post('/conversations/:id/read', chat, async (req, res) => {
  const k = key(req), at = new Date();
  await Conversation.updateOne({ _id: req.params.id, 'members.user': k }, { $set: { 'members.$.lastReadAt': at } });
  const c = await Conversation.findById(req.params.id).select('members');
  if (c) sendTo(activeKeys(c), { t: 'read', conv: String(c._id), user: k, at });
  res.json({ ok: true });
});

/* ----- messages ----- */
r.get('/conversations/:id/messages', chat, async (req, res) => {
  const k = key(req), { c, m } = await myConv(req, k);
  if (!c || m.state !== 'active') return fail(res, 404, 'Conversation not found.');
  const limit = Math.min(parseInt(req.query.limit) || 20, 50), f = { conv: c._id };
  if (OID.test(str(req.query.before))) f._id = { $lt: req.query.before };
  if (m.deletedAt) f.createdAt = { $gt: m.deletedAt };
  const items = await Message.find(f).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = items.length > limit; if (hasMore) items.pop();
  res.json({ items: items.map((x) => msgShape(x, k)), hasMore, next: items.length ? String(items.at(-1)._id) : null });
});

r.post('/conversations/:id/messages', chat, sendLimiter, async (req, res) => {
  const k = key(req), { c, m } = await myConv(req, k), text = str(req.body.text).slice(0, 2000);
  if (!c || m.state !== 'active') return fail(res, 404, 'Conversation not found.');
  if (!text) return fail(res, 400, 'Type a message first.');
  if (c.type === 'private' && req.user.role === 'student') {
    const other = OID.test(c.members.find((x) => x.user !== k)?.user || '') ? await User.findById(c.members.find((x) => x.user !== k).user).select('allowStudentMessages fullName') : null;
    if (other?.allowStudentMessages === false) return fail(res, 403, `${other.fullName} is not accepting messages from students.`);
  }
  const msg = await Message.create({ conv: c._id, sender: k, text });
  await Conversation.updateOne({ _id: c._id }, { $set: { lastMessageAt: msg.createdAt, last: { id: String(msg._id), text: text.slice(0, 140), sender: k, deleted: false, system: false } } });
  await Conversation.updateOne({ _id: c._id }, { $set: { 'members.$[].hidden': false } });
  await Conversation.updateOne({ _id: c._id }, { $set: { 'members.$[x].archived': false } }, { arrayFilters: [{ 'x.muted': { $ne: true } }] }); // new messages bring a chat back, unless muted
  await Conversation.updateOne({ _id: c._id }, { $set: { 'members.$[me].lastReadAt': msg.createdAt } }, { arrayFilters: [{ 'me.user': k }] });
  emitMsg(c, msg.toObject(), 'message', { fromName: req.user.fullName, title: c.type === 'group' ? c.title : null });
  res.status(201).json(msgShape(msg.toObject(), k));
});

const ownMessage = async (req, res) => {
  const k = key(req), msg = await Message.findById(req.params.id);
  const c = msg && (await Conversation.findById(msg.conv));
  if (!msg || !c || c.closed || mem(c, k)?.state !== 'active') { fail(res, 404, 'Message not found.'); return {}; }
  return { k, msg, c };
};
const syncLast = (c, msg, patch) => (c.last?.id === String(msg._id) ? Conversation.updateOne({ _id: c._id }, { $set: Object.fromEntries(Object.entries(patch).map(([a, b]) => [`last.${a}`, b])) }) : null);

r.patch('/messages/:id', chat, async (req, res) => {
  const { k, msg, c } = await ownMessage(req, res); if (!msg) return;
  const text = str(req.body.text).slice(0, 2000);
  if (msg.sender !== k || msg.deleted || msg.system) return fail(res, 403, 'You can only edit your own messages.');
  if (!text) return fail(res, 400, 'Type a message first.');
  if (text !== msg.text) { msg.history.push({ text: msg.text, at: new Date() }); msg.text = text; msg.editedAt = new Date(); await msg.save(); await syncLast(c, msg, { text: text.slice(0, 140) }); }
  emitMsg(c, msg.toObject(), 'message:update');
  res.json(msgShape(msg.toObject(), k));
});
r.delete('/messages/:id', chat, async (req, res) => {
  const { k, msg, c } = await ownMessage(req, res); if (!msg) return;
  if (msg.sender !== k || msg.system) return fail(res, 403, 'You can only delete your own messages.');
  msg.deleted = true; await msg.save(); await syncLast(c, msg, { deleted: true });
  emitMsg(c, msg.toObject(), 'message:update');
  res.json(msgShape(msg.toObject(), k));
});
r.post('/messages/:id/react', chat, async (req, res) => {
  const { k, msg, c } = await ownMessage(req, res); if (!msg) return;
  const type = req.body.type;
  if (msg.system) return fail(res, 400, 'Notices can’t be reacted to.');
  if (type !== null && !TYPES.includes(type)) return fail(res, 400, 'Invalid reaction.');
  msg.reactions = msg.reactions.filter((x) => x.user !== k); if (type) msg.reactions.push({ user: k, type });
  await msg.save();
  emitMsg(c, msg.toObject(), 'message:update');
  res.json(msgShape(msg.toObject(), k));
});

/* ----- admin / superadmin monitor: every conversation, including deleted messages ----- */
r.get('/admin/conversations', staff, async (req, res) => {
  const { limit, page, skip } = paging(req, 50, 15), f = {};
  if (str(req.query.q)) {
    const re = new RegExp(escapeRegex(str(req.query.q)), 'i');
    const ids = (await User.find({ $or: [{ fullName: re }, { schoolId: re }] }).select('_id').lean()).map((u) => String(u._id));
    f.$or = [{ 'members.user': { $in: ids } }, { title: re }];
  }
  const [items, total] = await Promise.all([Conversation.find(f).sort({ lastMessageAt: -1 }).skip(skip).limit(limit).lean(), Conversation.countDocuments(f)]);
  const pm = await peopleOf(items);
  res.json({ items: items.map((c) => shapeConv(c, null, pm, true)), total, page, hasMore: skip + items.length < total });
});
r.get('/admin/conversations/:id/messages', staff, async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 25, 50), f = { conv: req.params.id };
  if (OID.test(str(req.query.before))) f._id = { $lt: req.query.before };
  const items = await Message.find(f).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = items.length > limit; if (hasMore) items.pop();
  res.json({ items: items.map((x) => msgShape(x, null, true)), hasMore, next: items.length ? String(items.at(-1)._id) : null });
});
// Superadmin only: erase a whole conversation and every message from the database
r.delete('/admin/conversations/:id', superOnly, async (req, res) => {
  const c = await Conversation.findById(req.params.id);
  if (!c) return fail(res, 404, 'Conversation not found.');
  await Message.deleteMany({ conv: c._id }); await c.deleteOne();
  sendTo(c.members.map((m) => m.user), { t: 'conv', conv: String(c._id) });
  res.json({ ok: true });
});
export default r;

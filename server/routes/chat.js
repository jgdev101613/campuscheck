import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { User, Conversation, Message } from '../models.js';
import { auth, admin, fail, str, escapeRegex, paging } from '../middleware.js';
import { sendTo, isOnline } from '../ws.js';

const r = Router();
const TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];
const OID = /^[a-f0-9]{24}$/;
const chat = auth(['student', 'employee', 'admin']); // the superadmin only monitors
const key = (req) => String(req.user._id);
const mem = (c, k) => c.members.find((m) => m.user === k);
const sendLimiter = rateLimit({ windowMs: 60_000, limit: 90, keyGenerator: (req) => String(req.user?._id || 'x'), standardHeaders: true, legacyHeaders: false });
r.param('id', (_req, res, next, id) => (OID.test(id) ? next() : fail(res, 404, 'Not found.')));

const card = (u) => ({ _id: String(u._id), schoolId: u.schoolId, fullName: u.fullName, image: u.image, role: u.role, level: u.level, online: isOnline(String(u._id)), lastActiveAt: u.lastActiveAt, acceptsStudents: u.allowStudentMessages !== false });
const FIELDS = 'fullName image role level schoolId lastActiveAt allowStudentMessages';
const peopleOf = async (convs) => new Map((await User.find({ _id: { $in: [...new Set(convs.flatMap((c) => c.members.map((m) => m.user)))].filter((x) => OID.test(x)) } }).select(FIELDS).lean()).map((u) => [String(u._id), card(u)]));

function shapeConv(c, k, pm, reveal = false) {
  const me = k && mem(c, k);
  const members = c.members.filter((m) => reveal || m.state !== 'declined').map((m) => ({ ...(pm.get(m.user) || { _id: m.user, fullName: 'Deleted user' }), state: m.state, lastReadAt: m.lastReadAt }));
  const last = c.last?.id ? { ...c.last, text: c.last.deleted && !reveal ? '' : c.last.text } : null;
  return { _id: String(c._id), type: c.type, title: c.title, createdBy: c.createdBy, members, other: c.type === 'private' ? members.find((m) => m._id !== k) : null, last, lastMessageAt: c.lastMessageAt,
    unread: !!(me && last && last.sender !== k && new Date(me.lastReadAt) < new Date(c.lastMessageAt)), state: me?.state, invitedBy: me?.invitedBy };
}
const msgShape = (m, k, reveal = false) => {
  const counts = Object.fromEntries(TYPES.map((t) => [t, 0])); let mine = null;
  for (const x of m.reactions || []) { if (counts[x.type] !== undefined) counts[x.type]++; if (x.user === k) mine = x.type; }
  const o = { _id: String(m._id), conv: String(m.conv), sender: m.sender, text: m.deleted && !reveal ? '' : m.text, deleted: !!m.deleted, editedAt: m.editedAt || null, createdAt: m.createdAt, counts, total: (m.reactions || []).length, mine };
  if (reveal) o.history = m.history || [];
  return o;
};
const activeKeys = (c) => c.members.filter((m) => m.state === 'active').map((m) => m.user);
const emitMsg = (c, m, event, extra = {}) => { for (const k of activeKeys(c)) sendTo(k, { t: event, conv: String(c._id), message: msgShape(m, k), ...extra }); };
const myConv = async (req, k) => { const c = await Conversation.findById(req.params.id); const m = c && mem(c, k); return m ? { c, m } : {}; };

/* ----- find people ----- */
r.get('/users', chat, async (req, res) => {
  const { limit, page, skip } = paging(req, 30, 15), f = { status: 'verified', _id: { $ne: req.user._id } };
  if (str(req.query.q)) { const re = new RegExp(escapeRegex(str(req.query.q)), 'i'); f.$or = [{ fullName: re }, { schoolId: re }]; }
  const [items, total] = await Promise.all([User.find(f).sort({ fullName: 1 }).skip(skip).limit(limit).select(FIELDS).lean(), User.countDocuments(f)]);
  res.json({ items: items.map((u) => ({ ...card(u), blocked: req.user.role === 'student' && u.allowStudentMessages === false })), total, page, hasMore: skip + items.length < total });
});

r.patch('/settings', chat, async (req, res) => res.json(await User.findByIdAndUpdate(req.user._id, { allowStudentMessages: !!req.body.allowStudents }, { new: true })));

/* ----- conversations ----- */
r.get('/conversations', chat, async (req, res) => {
  const { limit, page, skip } = paging(req, 50, 15), k = key(req);
  const f = { members: { $elemMatch: { user: k, state: 'active', hidden: { $ne: true } } } };
  const [items, total] = await Promise.all([Conversation.find(f).sort({ lastMessageAt: -1 }).skip(skip).limit(limit).lean(), Conversation.countDocuments(f)]);
  const pm = await peopleOf(items);
  res.json({ items: items.map((c) => shapeConv(c, k, pm)), total, page, hasMore: skip + items.length < total });
});
r.get('/invites', chat, async (req, res) => {
  const k = key(req), items = await Conversation.find({ members: { $elemMatch: { user: k, state: 'invited' } } }).sort({ createdAt: -1 }).limit(30).lean();
  const pm = await peopleOf(items);
  res.json(items.map((c) => ({ ...shapeConv(c, k, pm), inviter: pm.get(c.createdBy) })));
});
r.get('/unread-count', chat, async (req, res) => {
  const k = key(req);
  const convs = await Conversation.find({ members: { $elemMatch: { user: k, state: 'active', hidden: { $ne: true } } }, 'last.sender': { $nin: [k, null] } }).select('members lastMessageAt last').sort({ lastMessageAt: -1 }).limit(300).lean();
  const unread = convs.filter((c) => new Date(mem(c, k).lastReadAt) < new Date(c.lastMessageAt)).length;
  res.json({ count: unread + (await Conversation.countDocuments({ members: { $elemMatch: { user: k, state: 'invited' } } })) });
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
    const pairKey = [k, String(other._id)].sort().join(':');
    const c = (await Conversation.findOne({ pairKey })) || (await Conversation.create({ type: 'private', pairKey, createdBy: k, members: [{ user: k, hidden: true }, { user: String(other._id), hidden: true }] }));
    return res.status(201).json(shapeConv(c, k, await peopleOf([c])));
  }
  const title = str(req.body.title).slice(0, 60);
  if (!title) return fail(res, 400, 'Give the group a name.');
  const ids = [...new Set((req.body.userIds || []).map(String).filter((x) => OID.test(x) && x !== k))].slice(0, 49);
  const users = await User.find({ _id: { $in: ids }, status: 'verified' }).select('_id');
  if (!users.length) return fail(res, 400, 'Pick at least one person.');
  const c = await Conversation.create({ type: 'group', title, createdBy: k, members: [{ user: k, role: 'owner', lastReadAt: new Date() }, ...users.map((u) => ({ user: String(u._id), state: 'invited', invitedBy: k, hidden: true }))] });
  for (const u of users) sendTo(String(u._id), { t: 'invite', conv: String(c._id), by: req.user.fullName, title });
  res.status(201).json(shapeConv(c, k, await peopleOf([c])));
});

// Accept or reject a group invitation
r.post('/conversations/:id/respond', chat, async (req, res) => {
  const k = key(req), { c, m } = await myConv(req, k);
  if (!c || m.state !== 'invited') return fail(res, 404, 'No invitation found.');
  const accept = !!req.body.accept;
  await Conversation.updateOne({ _id: c._id, 'members.user': k }, { $set: accept ? { 'members.$.state': 'active', 'members.$.hidden': false, 'members.$.lastReadAt': new Date() } : { 'members.$.state': 'declined' } });
  sendTo([...activeKeys(c), k], { t: 'conv', conv: String(c._id) });
  res.json({ ok: true, accepted: accept, conv: String(c._id) });
});

// Delete the conversation on my side only
r.delete('/conversations/:id', chat, async (req, res) => {
  const k = key(req);
  await Conversation.updateOne({ _id: req.params.id, 'members.user': k }, { $set: { 'members.$.hidden': true, 'members.$.deletedAt': new Date() } });
  sendTo(k, { t: 'conv', conv: req.params.id });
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
  if (c.type === 'private') {
    const other = await User.findById(c.members.find((x) => x.user !== k)?.user).select('allowStudentMessages fullName');
    if (req.user.role === 'student' && other?.allowStudentMessages === false) return fail(res, 403, `${other.fullName} is not accepting messages from students.`);
  }
  const msg = await Message.create({ conv: c._id, sender: k, text });
  await Conversation.updateOne({ _id: c._id }, { $set: { lastMessageAt: msg.createdAt, last: { id: String(msg._id), text: text.slice(0, 140), sender: k, deleted: false } } });
  await Conversation.updateOne({ _id: c._id }, { $set: { 'members.$[].hidden': false } });
  await Conversation.updateOne({ _id: c._id }, { $set: { 'members.$[me].lastReadAt': msg.createdAt } }, { arrayFilters: [{ 'me.user': k }] });
  emitMsg(c, msg.toObject(), 'message', { fromName: req.user.fullName, title: c.type === 'group' ? c.title : null });
  res.status(201).json(msgShape(msg.toObject(), k));
});

const ownMessage = async (req, res) => {
  const k = key(req), msg = await Message.findById(req.params.id);
  const c = msg && (await Conversation.findById(msg.conv));
  if (!msg || !c || mem(c, k)?.state !== 'active') { fail(res, 404, 'Message not found.'); return {}; }
  return { k, msg, c };
};
const syncLast = (c, msg, patch) => (c.last?.id === String(msg._id) ? Conversation.updateOne({ _id: c._id }, { $set: Object.fromEntries(Object.entries(patch).map(([a, b]) => [`last.${a}`, b])) }) : null);

r.patch('/messages/:id', chat, async (req, res) => {
  const { k, msg, c } = await ownMessage(req, res); if (!msg) return;
  const text = str(req.body.text).slice(0, 2000);
  if (msg.sender !== k || msg.deleted) return fail(res, 403, 'You can only edit your own messages.');
  if (!text) return fail(res, 400, 'Type a message first.');
  if (text !== msg.text) { msg.history.push({ text: msg.text, at: new Date() }); msg.text = text; msg.editedAt = new Date(); await msg.save(); await syncLast(c, msg, { text: text.slice(0, 140) }); }
  emitMsg(c, msg.toObject(), 'message:update');
  res.json(msgShape(msg.toObject(), k));
});
r.delete('/messages/:id', chat, async (req, res) => {
  const { k, msg, c } = await ownMessage(req, res); if (!msg) return;
  if (msg.sender !== k) return fail(res, 403, 'You can only delete your own messages.');
  msg.deleted = true; await msg.save(); await syncLast(c, msg, { deleted: true });
  emitMsg(c, msg.toObject(), 'message:update');
  res.json(msgShape(msg.toObject(), k));
});
r.post('/messages/:id/react', chat, async (req, res) => {
  const { k, msg, c } = await ownMessage(req, res); if (!msg) return;
  const type = req.body.type;
  if (type !== null && !TYPES.includes(type)) return fail(res, 400, 'Invalid reaction.');
  msg.reactions = msg.reactions.filter((x) => x.user !== k); if (type) msg.reactions.push({ user: k, type });
  await msg.save();
  emitMsg(c, msg.toObject(), 'message:update');
  res.json(msgShape(msg.toObject(), k));
});

/* ----- admin / superadmin monitor: every conversation, including deleted messages ----- */
r.get('/admin/conversations', admin, async (req, res) => {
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
r.get('/admin/conversations/:id/messages', admin, async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 25, 50), f = { conv: req.params.id };
  if (OID.test(str(req.query.before))) f._id = { $lt: req.query.before };
  const items = await Message.find(f).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = items.length > limit; if (hasMore) items.pop();
  res.json({ items: items.map((x) => msgShape(x, null, true)), hasMore, next: items.length ? String(items.at(-1)._id) : null });
});
export default r;

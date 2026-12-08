import { Router } from 'express';
import { Announcement } from '../models.js';
import { auth, admin, fail, str, paging } from '../middleware.js';
import { addClient, broadcast } from '../realtime.js';
import { pushAll } from '../push.js';

const r = Router();
const TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];
const keyOf = (req) => String(req.user._id);
const clean = (b) => ({ title: str(b.title).slice(0, 120), body: str(b.body).slice(0, 4000) });
const shape = (a, key) => {
  const counts = Object.fromEntries(TYPES.map((t) => [t, 0])); let mine = null;
  for (const x of a.reactions || []) { if (counts[x.type] !== undefined) counts[x.type]++; if (x.user === key) mine = x.type; }
  return { _id: a._id, title: a.title, body: a.body, author: a.author, createdAt: a.createdAt, updatedAt: a.updatedAt, counts, total: (a.reactions || []).length, mine, read: (a.readBy || []).includes(key) };
};
r.param('id', (_req, res, next, id) => (/^[a-f0-9]{24}$/.test(id) ? next() : fail(res, 404, 'Not found.')));

// Live updates (Server-Sent Events)
r.get('/stream', auth(), (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders(); res.write('retry: 5000\n\n');
  const off = addClient(res, keyOf(req));
  req.on('close', off);
});

r.get('/unread-count', auth(), async (req, res) => res.json({ count: await Announcement.countDocuments({ readBy: { $ne: keyOf(req) } }) }));

r.get('/', auth(), async (req, res) => {
  const { limit, page, skip } = paging(req, 50, 10), k = keyOf(req), f = {};
  if (req.query.read === '0') f.readBy = { $ne: k };
  if (req.query.read === '1') f.readBy = k;
  const [items, total] = await Promise.all([Announcement.find(f).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(), Announcement.countDocuments(f)]);
  res.json({ items: items.map((a) => shape(a, k)), total, page, hasMore: skip + items.length < total });
});

r.post('/', admin, async (req, res) => {
  const d = clean(req.body), k = keyOf(req);
  if (!d.title || !d.body) return fail(res, 400, 'Title and message are required.');
  const a = await Announcement.create({ ...d, author: req.user.fullName, readBy: [k] });
  broadcast('new', { id: a._id, title: a.title, by: k });
  pushAll({ title: 'New announcement', body: a.title, url: '/announcements', tag: `ann-${a._id}` }, k).catch(() => {});
  res.status(201).json(shape(a.toObject(), k));
});
r.patch('/:id', admin, async (req, res) => {
  const d = clean(req.body);
  if (!d.title || !d.body) return fail(res, 400, 'Title and message are required.');
  const a = await Announcement.findByIdAndUpdate(req.params.id, d, { new: true }).lean();
  if (!a) return fail(res, 404, 'Not found.');
  broadcast('update', { id: a._id });
  res.json(shape(a, keyOf(req)));
});
r.delete('/:id', admin, async (req, res) => { await Announcement.findByIdAndDelete(req.params.id); broadcast('delete', { id: req.params.id }); res.json({ ok: true }); });

// Opening or reacting marks it as read for this user
r.post('/:id/read', auth(), async (req, res) => {
  const a = await Announcement.findByIdAndUpdate(req.params.id, { $addToSet: { readBy: keyOf(req) } }, { new: true }).lean();
  a ? res.json(shape(a, keyOf(req))) : fail(res, 404, 'Not found.');
});
r.post('/:id/react', auth(), async (req, res) => {
  const k = keyOf(req), type = req.body.type;
  if (type !== null && !TYPES.includes(type)) return fail(res, 400, 'Invalid reaction.');
  await Announcement.updateOne({ _id: req.params.id }, { $pull: { reactions: { user: k } } });
  const update = { $addToSet: { readBy: k }, ...(type ? { $push: { reactions: { user: k, type } } } : {}) };
  const a = await Announcement.findByIdAndUpdate(req.params.id, update, { new: true }).lean();
  if (!a) return fail(res, 404, 'Not found.');
  broadcast('react', { id: a._id });
  res.json(shape(a, k));
});
export default r;

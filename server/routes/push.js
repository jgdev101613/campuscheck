import { Router } from 'express';
import { PushSub } from '../models.js';
import { pushEnabled } from '../push.js';
import { auth, fail, str } from '../middleware.js';

const r = Router();
r.get('/key', auth(), (_req, res) => (pushEnabled() ? res.json({ key: process.env.VAPID_PUBLIC_KEY }) : fail(res, 503, 'Push notifications are not set up on the server yet. Ask the admin to add the VAPID keys.')));
r.post('/subscribe', auth(), async (req, res) => {
  const endpoint = str(req.body.endpoint), { p256dh, auth: a } = req.body.keys || {};
  if (!endpoint || !p256dh || !a) return fail(res, 400, 'Invalid subscription.');
  await PushSub.findOneAndUpdate({ endpoint }, { userKey: String(req.user._id), endpoint, keys: { p256dh, auth: a } }, { upsert: true });
  res.json({ ok: true });
});
r.delete('/subscribe', auth(), async (req, res) => { await PushSub.deleteOne({ endpoint: str(req.body.endpoint), userKey: String(req.user._id) }); res.json({ ok: true }); });
export default r;

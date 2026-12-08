import webpush from 'web-push';
import { PushSub } from './models.js';

export const pushEnabled = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
if (pushEnabled()) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

// Web Push to every subscribed device (works when the app is closed). Expired subscriptions are removed.
export async function pushAll(payload, excludeKey) {
  if (!pushEnabled()) return;
  const subs = await PushSub.find({ userKey: { $ne: excludeKey } });
  await Promise.all(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload))
    .catch((e) => (e.statusCode === 404 || e.statusCode === 410 ? s.deleteOne() : null))));
}

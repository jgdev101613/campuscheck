import { api } from './api.js';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64 = (s) => { const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map((c) => c.charCodeAt(0))); };
const registration = async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw new Error('Notifications work in the installed or production version of the app (not the dev server).');
  return navigator.serviceWorker.ready;
};

export async function pushActive() {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  try { return !!(await (await registration()).pushManager.getSubscription()); } catch { return false; }
}
export async function enablePush() {
  if (!pushSupported()) throw new Error('This browser does not support push notifications. On iPhone, add the app to your Home Screen first.');
  const reg = await registration();
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them in your browser or phone settings, then try again.');
  const { key } = await api('/push/key');
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
  await api('/push/subscribe', { method: 'POST', body: sub.toJSON() });
}
export async function disablePush() {
  const sub = await (await registration()).pushManager.getSubscription();
  if (sub) { await api('/push/subscribe', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
}
export async function testNotification() {
  await (await registration()).showNotification('CampusCheck', { body: 'Notifications are working on this device.', icon: '/icons/icon-192.png', tag: 'test' });
}

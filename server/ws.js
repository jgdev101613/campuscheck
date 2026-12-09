import jwt from 'jsonwebtoken';
import { WebSocketServer } from 'ws';
import { User, Conversation } from './models.js';
import { superEnabled } from './middleware.js';

const sockets = new Map(); // userKey -> Set<ws>
export const isOnline = (key) => (sockets.get(key)?.size || 0) > 0;
export const onlineKeys = () => [...sockets.keys()];

const send = (ws, payload) => { if (ws.readyState === 1) ws.send(JSON.stringify(payload)); };
export const sendTo = (keys, payload) => { for (const k of [].concat(keys)) for (const ws of sockets.get(k) || []) send(ws, payload); };
const broadcast = (payload, except) => { for (const [k, set] of sockets) if (k !== except) for (const ws of set) send(ws, payload); };

async function authenticate(req) {
  try {
    const o = req.headers.origin;
    if (o && new URL(o).host !== req.headers.host) return null; // same-origin only
    const token = (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === 'token')?.[1];
    const p = jwt.verify(decodeURIComponent(token || ''), process.env.JWT_SECRET);
    if (p.sa) return superEnabled() ? { key: 'superadmin', name: process.env.SUPERADMIN_NAME || 'Super Admin' } : null;
    const u = await User.findById(p.id).select('status fullName');
    return u?.status === 'verified' ? { key: String(u._id), name: u.fullName } : null;
  } catch { return null; }
}

export function attachWs(server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith('/ws')) return socket.destroy();
    authenticate(req).then((who) => {
      if (!who) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, who));
    });
  });
  wss.on('connection', (ws, { key, name }) => {
    const first = !isOnline(key);
    if (!sockets.has(key)) sockets.set(key, new Set());
    sockets.get(key).add(ws);
    ws.on('message', async (raw) => { // typing indicator: relayed to the other active members
      let d; try { d = JSON.parse(raw); } catch { return; }
      if (d.t !== 'typing' || !/^[a-f0-9]{24}$/.test(d.conv) || Date.now() - (ws.lastTyping || 0) < 1500) return;
      ws.lastTyping = Date.now();
      const c = await Conversation.findById(d.conv).select('members closed');
      if (!c || c.closed || c.members.find((m) => m.user === key)?.state !== 'active') return;
      sendTo(c.members.filter((m) => m.state === 'active' && m.user !== key).map((m) => m.user), { t: 'typing', conv: d.conv, user: key, name });
    });
    ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
    send(ws, { t: 'presence:all', online: onlineKeys() });
    if (first) broadcast({ t: 'presence', user: key, online: true }, key);
    ws.on('close', () => {
      const set = sockets.get(key); set?.delete(ws);
      if (!set?.size) { sockets.delete(key); if (/^[a-f0-9]{24}$/.test(key)) User.updateOne({ _id: key }, { lastActiveAt: new Date() }).catch(() => {}); broadcast({ t: 'presence', user: key, online: false }); }
    });
    ws.on('error', () => ws.terminate());
  });
  setInterval(() => { for (const set of sockets.values()) for (const ws of set) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000).unref();
}

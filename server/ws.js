import jwt from 'jsonwebtoken';
import { WebSocketServer } from 'ws';
import { User } from './models.js';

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
    if (p.sa) return null; // the superadmin only monitors, never chats
    const u = await User.findById(p.id).select('status');
    return u?.status === 'verified' ? String(u._id) : null;
  } catch { return null; }
}

export function attachWs(server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (!req.url?.startsWith('/ws')) return socket.destroy();
    authenticate(req).then((key) => {
      if (!key) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, key));
    });
  });
  wss.on('connection', (ws, key) => {
    const first = !isOnline(key);
    if (!sockets.has(key)) sockets.set(key, new Set());
    sockets.get(key).add(ws);
    ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
    send(ws, { t: 'presence:all', online: onlineKeys() });
    if (first) broadcast({ t: 'presence', user: key, online: true }, key);
    ws.on('close', () => {
      const set = sockets.get(key); set?.delete(ws);
      if (!set?.size) { sockets.delete(key); User.updateOne({ _id: key }, { lastActiveAt: new Date() }).catch(() => {}); broadcast({ t: 'presence', user: key, online: false }); }
    });
    ws.on('error', () => ws.terminate());
  });
  setInterval(() => { for (const set of sockets.values()) for (const ws of set) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000).unref();
}

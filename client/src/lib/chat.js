import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, isAdmin } from './api.js';

/* ---- who is online (from the WebSocket) ---- */
let online = new Set(), activeConv = null, currentWs = null, typing = {}, lastSent = 0;
const tsubs = new Set();
const emitTyping = () => tsubs.forEach((f) => f());
const subs = new Set();
const setOnline = (s) => { online = s; subs.forEach((f) => f()); };
export const setActiveConv = (id) => { activeConv = id; };
export const usePresence = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => online);

// Typing indicator: names of people typing in a conversation right now
export const sendTyping = (conv) => { if (Date.now() - lastSent < 2000 || currentWs?.readyState !== 1) return; lastSent = Date.now(); currentWs.send(JSON.stringify({ t: 'typing', conv })); };
export function useTyping(conv) {
  const [, t] = useState(0);
  useEffect(() => { const f = () => t((n) => n + 1); tsubs.add(f); return () => tsubs.delete(f); }, []);
  return Object.values(typing[conv] || {}).filter((x) => x.until > Date.now()).map((x) => x.name);
}

export const timeAgo = (d) => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 45) return 'now';
  const m = Math.round(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  const dd = Math.round(h / 24); if (dd < 7) return `${dd}d ago`;
  return new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' });
};
export const useTick = (ms = 30000) => { const [, t] = useState(0); useEffect(() => { const i = setInterval(() => t((n) => n + 1), ms); return () => clearInterval(i); }, [ms]); };
export const useChatUnread = (enabled = true) => useQuery({ queryKey: ['chat', 'unread'], queryFn: () => api('/chat/unread-count'), enabled, select: (d) => d.count }).data ?? 0;

/* ---- message cache helpers (new messages go to the newest page) ---- */
export const addMessage = (qc, conv, msg) => qc.setQueryData(['chat', 'msgs', conv], (old) => {
  if (!old || old.pages.some((p) => p.items.some((m) => m._id === msg._id))) return old;
  return { ...old, pages: old.pages.map((p, i) => (i === 0 ? { ...p, items: [msg, ...p.items] } : p)) };
});
export const patchMessage = (qc, conv, msg) => qc.setQueryData(['chat', 'msgs', conv], (old) => old && { ...old, pages: old.pages.map((p) => ({ ...p, items: p.items.map((m) => (m._id === msg._id ? msg : m)) })) });

// One WebSocket per signed-in user: live messages, read receipts, invitations and presence
export function useChatSocket(me, enabled = true) {
  const qc = useQueryClient(), nav = useNavigate();
  const ref = useRef(me); ref.current = me;
  useEffect(() => {
    if (!enabled) return;
    let ws, stop = false, timer, seen = false;
    const lists = () => { qc.invalidateQueries({ queryKey: ['chat', 'convs'] }); qc.invalidateQueries({ queryKey: ['chat', 'unread'] }); };
    const connect = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); currentWs = ws;
      ws.onopen = () => { if (seen) qc.invalidateQueries({ queryKey: ['chat'] }); seen = true; }; // catch up after a dropped connection
      ws.onmessage = (e) => {
        let d; try { d = JSON.parse(e.data); } catch { return; }
        const m = ref.current, base = isAdmin(m) ? '/admin' : '/app';
        if (d.t === 'presence:all') setOnline(new Set(d.online));
        else if (d.t === 'presence') { const s = new Set(online); if (d.online) s.add(d.user); else s.delete(d.user); setOnline(s); }
        else if (d.t === 'message') {
          addMessage(qc, d.conv, d.message); lists();
          if (typing[d.conv]) { const { [d.message.sender]: _x, ...rest } = typing[d.conv]; typing = { ...typing, [d.conv]: rest }; emitTyping(); }
          if (d.message.sender !== String(m._id)) {
            if (activeConv === d.conv && document.visibilityState === 'visible') api(`/chat/conversations/${d.conv}/read`, { method: 'POST' }).catch(() => {});
            else if (!d.muted && !d.system) toast(d.title ? `${d.fromName} in ${d.title}` : d.fromName, { description: d.message.text.slice(0, 90), action: { label: 'Open', onClick: () => nav(`${base}/messages?c=${d.conv}`) } });
          }
        } else if (d.t === 'message:update') { patchMessage(qc, d.conv, d.message); lists(); }
        else if (d.t === 'read') { qc.invalidateQueries({ queryKey: ['chat', 'conv', d.conv] }); lists(); }
        else if (d.t === 'invite') { qc.invalidateQueries({ queryKey: ['chat', 'invites'] }); lists(); toast('Group invitation', { description: `${d.by} invited you to "${d.title}"`, action: { label: 'View', onClick: () => nav(`${base}/messages`) } }); }
        else if (d.t === 'typing') { typing = { ...typing, [d.conv]: { ...typing[d.conv], [d.user]: { name: d.name, until: Date.now() + 4000 } } }; emitTyping(); setTimeout(emitTyping, 4100); }
        else if (d.t === 'conv') qc.invalidateQueries({ queryKey: ['chat'] });
      };
      ws.onclose = () => { if (currentWs === ws) currentWs = null; setOnline(new Set()); if (!stop) timer = setTimeout(connect, 2500); };
    };
    connect();
    return () => { stop = true; clearTimeout(timer); ws?.close(); };
  }, [me._id, enabled]); // eslint-disable-line
}

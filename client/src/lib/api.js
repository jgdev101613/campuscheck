import { useQuery } from '@tanstack/react-query';

export const CARD_LEN = 10;

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method, credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || 'Request failed'), { data });
  return data;
}
export const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api('/auth/me'), staleTime: 60_000 });

// Accepts up to 5 MB, then resizes and recompresses to a small JPEG (Base64) so the database stays light.
export const MAX_IMAGE_MB = 5;
export function fileToBase64(file, size = 400) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) return reject(new Error(`Image must be ${MAX_IMAGE_MB} MB or smaller.`));
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, size / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      let q = 0.82, out = c.toDataURL('image/jpeg', q);
      while (out.length > 300_000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(img.src); resolve(out);
    };
    img.onerror = () => reject(new Error('Could not read that image.'));
    img.src = URL.createObjectURL(file);
  });
}
export const isAdmin = (me) => me?.role === 'admin' || me?.role === 'superadmin';

/* ---- dates (all local time) ---- */
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
export const fmt = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
export const fmtTime = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const fmtDay = (key) => new Date(key + 'T00:00').toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
export const hoursToClock = (h) => { const m = Math.round(h * 60); return fmtTime(new Date(2000, 0, 1, Math.floor(m / 60), m % 60)); };
export const toLocalInput = (d) => new Date(new Date(d) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

export function groupByDay(records) {
  const map = new Map();
  [...records].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)).forEach((r) => {
    const k = dayKey(r.timestamp); map.set(k, [...(map.get(k) || []), r]);
  });
  return map;
}
export function dayStats(recs = []) {
  let start = null, ms = 0, firstIn = null;
  recs.forEach((r) => {
    const t = new Date(r.timestamp);
    if (r.type === 'in') { start ??= t; firstIn ??= t; }
    else if (start) { ms += t - start; start = null; }
  });
  return { hours: ms / 36e5, arrival: firstIn ? firstIn.getHours() + firstIn.getMinutes() / 60 : null, present: !!firstIn };
}
export const fmtClock = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Server-Sent Events: pushes announcement changes to every open app instantly.
const clients = new Set();
export const addClient = (res, key) => { const c = { res, key }; clients.add(c); return () => clients.delete(c); };
export const broadcast = (event, data) => {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) { try { c.res.write(msg); } catch { clients.delete(c); } }
};
setInterval(() => { for (const c of clients) { try { c.res.write(': ping\n\n'); } catch { clients.delete(c); } } }, 25000).unref();

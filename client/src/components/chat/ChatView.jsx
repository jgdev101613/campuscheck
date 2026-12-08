import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Ban, Check, CheckCheck, Pencil, Send, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, fmtDay, fmtTime, dayKey, qs } from '../../lib/api.js';
import { addMessage, patchMessage, setActiveConv, timeAgo, usePresence } from '../../lib/chat.js';
import { REACTIONS } from '../Reactions.jsx';
import { useConfirm } from '../Confirm.jsx';
import { IconBtn, Skeleton } from '../ui.jsx';
import { ConvAvatar, convTitle } from './parts.jsx';
import { Avatar } from '../ui.jsx';

const dayLabel = (k) => (k === dayKey(new Date()) ? 'Today' : k === dayKey(Date.now() - 864e5) ? 'Yesterday' : fmtDay(k));

export default function ChatView({ id, me, onBack }) {
  const qc = useQueryClient(), ask = useConfirm(), online = usePresence();
  const { data: conv, isError } = useQuery({ queryKey: ['chat', 'conv', id], queryFn: () => api('/chat/conversations/' + id) });
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfiniteQuery({
    queryKey: ['chat', 'msgs', id], initialPageParam: undefined,
    queryFn: ({ pageParam }) => api(`/chat/conversations/${id}/messages?${qs({ before: pageParam, limit: 20 })}`),
    getNextPageParam: (l) => (l.hasMore ? l.next : undefined),
  });
  const [text, setText] = useState(''), [editing, setEditing] = useState(null), [sel, setSel] = useState(null);
  const msgs = useMemo(() => [...(data?.pages.flatMap((p) => p.items) ?? [])].reverse(), [data]); // oldest at the top, newest at the bottom
  const box = useRef(null), top = useRef(null), ta = useRef(null), prev = useRef({}), stick = useRef(true);

  /* scrolling: jump to the bottom on open, keep position when older messages load above */
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const last = msgs.at(-1)?._id, first = msgs[0]?._id, p = prev.current;
    if (p.conv !== id || !p.first) el.scrollTop = el.scrollHeight;
    else if (first !== p.first && last === p.last) el.scrollTop += el.scrollHeight - p.h;
    else if (last !== p.last && (stick.current || msgs.at(-1)?.sender === me._id)) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    prev.current = { conv: id, h: el.scrollHeight, first, last };
  }, [msgs, id]); // eslint-disable-line
  useEffect(() => {
    const el = top.current, root = box.current; if (!el || !root) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage(); }, { root, rootMargin: '150px' });
    io.observe(el); return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, id, isLoading]);

  /* mark as read while this chat is open and visible */
  useEffect(() => {
    setActiveConv(id); setText(''); setEditing(null); setSel(null);
    const read = () => document.visibilityState === 'visible' && api(`/chat/conversations/${id}/read`, { method: 'POST' }).then(() => { qc.invalidateQueries({ queryKey: ['chat', 'convs'] }); qc.invalidateQueries({ queryKey: ['chat', 'unread'] }); }).catch(() => {});
    read(); document.addEventListener('visibilitychange', read);
    return () => { setActiveConv(null); document.removeEventListener('visibilitychange', read); };
  }, [id]); // eslint-disable-line
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 130) + 'px'; } }, [text]);

  const lists = () => qc.invalidateQueries({ queryKey: ['chat', 'convs'] });
  const send = useMutation({ meta: { silent: true }, mutationFn: (t) => api(`/chat/conversations/${id}/messages`, { method: 'POST', body: { text: t } }), onSuccess: (m) => { addMessage(qc, id, m); lists(); }, onError: (e, t) => { setText(t); toast.error(e.message); } });
  const edit = useMutation({ meta: { silent: true }, mutationFn: ({ mid, t }) => api('/chat/messages/' + mid, { method: 'PATCH', body: { text: t } }), onSuccess: (m) => { patchMessage(qc, id, m); lists(); }, onError: (e) => toast.error(e.message) });
  const del = useMutation({ meta: { silent: true }, mutationFn: (mid) => api('/chat/messages/' + mid, { method: 'DELETE' }), onSuccess: (m) => { patchMessage(qc, id, m); lists(); } });
  const react = useMutation({ meta: { silent: true }, mutationFn: ({ mid, type }) => api(`/chat/messages/${mid}/react`, { method: 'POST', body: { type } }), onSuccess: (m) => patchMessage(qc, id, m) });

  const submit = () => {
    const t = text.trim(); if (!t) return;
    if (editing) edit.mutate({ mid: editing._id, t }); else send.mutate(t);
    setText(''); setEditing(null); stick.current = true;
  };

  if (isError) return <div className="grid h-full place-items-center rounded-3xl border border-sage/40 bg-card p-6 text-sm text-faint">This conversation isn't available.<button className="btn btn-ghost mt-2" onClick={onBack}>Back</button></div>;
  const members = conv?.members ?? [], nameOf = (uid) => members.find((m) => m._id === uid)?.fullName || 'Someone', avatarOf = (uid) => members.find((m) => m._id === uid);
  const other = conv?.other, isGroup = conv?.type === 'group';
  const others = members.filter((m) => m._id !== me._id && m.state === 'active');
  const blocked = conv && !isGroup && me.role === 'student' && other && other.acceptsStudents === false;
  const myLast = [...msgs].reverse().find((m) => m.sender === me._id);
  const seenBy = (m) => others.filter((o) => new Date(o.lastReadAt) >= new Date(m.createdAt));

  const rows = [];
  msgs.forEach((m, i) => {
    const k = dayKey(m.createdAt), pm = msgs[i - 1], nm = msgs[i + 1];
    if (!pm || dayKey(pm.createdAt) !== k) rows.push({ sep: k });
    rows.push({ m, mine: m.sender === me._id, name: isGroup && m.sender !== me._id && (!pm || pm.sender !== m.sender || dayKey(pm.createdAt) !== k), avatar: m.sender !== me._id && (!nm || nm.sender !== m.sender || dayKey(nm.createdAt) !== k) });
  });
  const status = isGroup ? `${members.filter((x) => x.state === 'active').length} members` : other ? (online.has(other._id) ? 'Active now' : other.lastActiveAt ? `Offline · active ${timeAgo(other.lastActiveAt)}` : 'Offline') : '';

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-sage/40 bg-card">
      <div className="flex items-center gap-3 border-b border-sage/30 p-3 sm:p-4">
        <button onClick={onBack} aria-label="Back" className="rounded-full p-2 text-sub hover:bg-soft lg:hidden"><ArrowLeft size={20} /></button>
        {conv ? <ConvAvatar c={conv} size={44} /> : <Skeleton className="size-11 !rounded-full" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-head">{conv ? convTitle(conv, me) : '…'}</p>
          {conv && <p className="flex items-center gap-1.5 truncate text-xs text-faint">{!isGroup && <span className={`size-2 shrink-0 rounded-full ${online.has(other?._id) ? 'bg-emerald-500' : 'bg-sage'}`} />}<span className={!isGroup && online.has(other?._id) ? 'font-semibold text-emerald-600' : ''}>{status}</span></p>}
        </div>
        {isGroup && <p className="hidden max-w-48 truncate text-xs text-faint sm:block">{members.map((x) => x.fullName.split(' ')[0]).join(', ')}</p>}
      </div>

      <div ref={box} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
        <div ref={top} className="h-px" />
        {(isFetchingNextPage || isLoading) && <div className="space-y-3 py-2">{[0, 1, 2].map((i) => <Skeleton key={i} className={`h-11 ${i % 2 ? 'ml-auto w-1/2' : 'w-2/3'} !rounded-2xl`} />)}</div>}
        {!hasNextPage && !isLoading && msgs.length > 0 && <p className="pb-3 text-center text-[11px] text-faint">Beginning of the conversation</p>}
        {!isLoading && msgs.length === 0 && <p className="grid h-full place-items-center text-center text-sm text-faint">No messages yet. Say hi 👋</p>}

        {rows.map((r) => r.sep ? (
          <div key={'s' + r.sep} className="my-3 flex justify-center"><span className="rounded-full bg-soft px-3 py-1 text-[11px] font-semibold text-sub">{dayLabel(r.sep)}</span></div>
        ) : (
          <Bubble key={r.m._id} {...r} sel={sel === r.m._id} onSel={() => setSel(sel === r.m._id ? null : r.m._id)} sender={avatarOf(r.m.sender)} senderName={nameOf(r.m.sender)}
            status={r.m._id === myLast?._id && r.mine ? { seen: seenBy(r.m), group: isGroup, none: others.length === 0 } : null}
            onReact={(type) => react.mutate({ mid: r.m._id, type: r.m.mine === type ? null : type })}
            onEdit={() => { setEditing(r.m); setText(r.m.text); setSel(null); ta.current?.focus(); }}
            onDelete={async () => { setSel(null); if (await ask({ title: 'Delete this message?', message: 'It is removed for everyone in this chat.', confirmText: 'Delete', danger: true })) del.mutate(r.m._id); }} />
        ))}
      </div>

      {blocked ? (
        <p className="flex items-center gap-2 border-t border-sage/30 bg-soft p-4 text-sm font-medium text-sub"><Ban size={16} className="shrink-0" /> {other.fullName} isn't accepting messages from students.</p>
      ) : (
        <div className="border-t border-sage/30 p-3">
          {editing && <div className="mb-2 flex items-center justify-between rounded-xl bg-soft px-3 py-1.5 text-xs font-semibold text-sub"><span className="flex items-center gap-1.5"><Pencil size={13} /> Editing message</span><button aria-label="Cancel edit" onClick={() => { setEditing(null); setText(''); }}><X size={14} /></button></div>}
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <textarea ref={ta} rows={1} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" aria-label="Message"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} className="input max-h-32 min-h-11 flex-1 resize-none !rounded-2xl !py-2.5" />
            <button aria-label="Send" disabled={!text.trim() || send.isPending} className="btn btn-primary !size-11 !rounded-full !p-0"><Send size={18} /></button>
          </form>
        </div>
      )}
    </div>
  );
}

function Bubble({ m, mine, name, avatar, sel, onSel, sender, senderName, status, onReact, onEdit, onDelete }) {
  const top = REACTIONS.filter(([k]) => m.counts[k] > 0).sort((a, b) => m.counts[b[0]] - m.counts[a[0]]).slice(0, 3);
  return (
    <div className={`mt-1 flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
      {!mine && <div className="w-8 shrink-0">{avatar && <Avatar src={sender?.image} name={senderName} size={32} />}</div>}
      <div className={`flex min-w-0 max-w-[82%] flex-col sm:max-w-[70%] ${mine ? 'items-end' : 'items-start'}`}>
        {name && <span className="mb-0.5 ml-1 text-[11px] font-semibold text-faint">{senderName}</span>}
        <button onClick={m.deleted ? undefined : onSel} className={`relative max-w-full select-text px-3.5 py-2 text-left text-[15px] leading-snug transition ${m.deleted ? 'cursor-default italic opacity-70' : 'cursor-pointer'} ${mine ? 'rounded-2xl rounded-br-md bg-forest text-mist dark:bg-leaf dark:text-ink' : 'rounded-2xl rounded-bl-md bg-soft text-body'} ${sel ? 'ring-2 ring-fern' : ''}`}>
          <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.deleted ? 'Message removed' : m.text}</span>
          {top.length > 0 && !m.deleted && <span className={`absolute -bottom-3 ${mine ? 'right-2' : 'left-2'} flex items-center gap-0.5 rounded-full bg-card px-1.5 py-0.5 text-xs shadow ring-1 ring-sage/40`}>{top.map(([k, e]) => <span key={k}>{e}</span>)}{m.total > 1 && <span className="ml-0.5 text-[10px] font-bold text-sub">{m.total}</span>}</span>}
        </button>
        <AnimatePresence initial={false}>
          {sel && !m.deleted && (
            <motion.div initial={{ opacity: 0, y: -6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="mt-4 flex flex-wrap items-center gap-0.5 rounded-full bg-card p-1 shadow-lg ring-1 ring-sage/50">
              {REACTIONS.map(([k, e, l], i) => <motion.button key={k} title={l} aria-label={l} onClick={() => onReact(k)} initial={{ opacity: 0, y: 8, scale: 0.5 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: i * 0.03, type: 'spring', stiffness: 500, damping: 18 }} whileHover={{ scale: 1.35, y: -4 }} whileTap={{ scale: 0.9 }} className={`rounded-full p-1 text-xl leading-none ${m.mine === k ? 'bg-leaf/60' : ''}`}>{e}</motion.button>)}
              {mine && <><span className="mx-0.5 h-5 w-px bg-sage/50" /><IconBtn t="Edit" onClick={onEdit}><Pencil size={15} /></IconBtn><IconBtn t="Delete" danger onClick={onDelete}><Trash2 size={15} /></IconBtn></>}
            </motion.div>
          )}
        </AnimatePresence>
        <span className={`mt-1 flex items-center gap-1 text-[11px] text-faint ${top.length > 0 ? 'mt-3.5' : ''}`}>
          {fmtTime(m.createdAt)}{m.editedAt && !m.deleted && ' · edited'}
          {status && !m.deleted && <span className={`ml-1 flex items-center gap-0.5 font-semibold ${status.seen.length ? 'text-fern' : ''}`}>{status.seen.length ? <CheckCheck size={13} /> : <Check size={13} />}{status.seen.length ? (status.group ? `Seen by ${status.seen.length}` : 'Seen') : 'Sent'}</span>}
        </span>
      </div>
    </div>
  );
}

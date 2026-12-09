import { useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useMe } from '../../lib/api.js';
import { useConfirm } from '../Confirm.jsx';
import { ArrowRight, Search, Trash2, UsersRound } from 'lucide-react';
import { api, fmt, qs } from '../../lib/api.js';
import { useDebounced, useInfiniteList } from '../../lib/hooks.js';
import { timeAgo } from '../../lib/chat.js';
import { Empty, ListFooter, ListSkeleton, Modal } from '../ui.jsx';
import { GroupAvatar, PersonAvatar } from './parts.jsx';

// Admin and superadmin: every conversation, with deleted and edited messages shown as they were written
export default function Monitor() {
  const [q, setQ] = useState(''), [open, setOpen] = useState(null);
  const { data: me } = useMe(), qc = useQueryClient(), ask = useConfirm();
  const erase = async () => {
    if (!(await ask({ title: 'Erase this conversation?', message: 'The conversation and every message in it are permanently deleted from the database for everyone. This cannot be undone.', confirmText: 'Erase permanently', danger: true }))) return;
    try { await api(`/chat/admin/conversations/${open._id}`, { method: 'DELETE' }); toast.success('Conversation erased'); setOpen(null); qc.invalidateQueries({ queryKey: ['chat'] }); } catch (e) { toast.error(e.message); }
  };
  const { items, total, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['chat', 'admin', 'convs'], '/chat/admin/conversations', { q: useDebounced(q) }, 15);
  const name = (c) => (c.type === 'group' ? c.title : c.members.map((m) => m.fullName.split(' ')[0]).join(' ↔ '));
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-sage/40 bg-card">
      <div className="space-y-3 border-b border-sage/30 p-4">
        <div className="flex items-baseline justify-between"><h2 className="font-display text-3xl font-bold text-head">All conversations</h2><span className="text-xs text-faint">{total} total</span></div>
        <div className="relative"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-10" placeholder="Search by person name, school ID or group" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {isLoading && <ListSkeleton rows={5} h="h-[4.5rem]" />}
        {!isLoading && items.length === 0 && <Empty>No conversations found.</Empty>}
        {items.map((c) => (
          <button key={c._id} onClick={() => setOpen(c)} className="flex w-full items-center gap-3 rounded-2xl border border-sage/40 p-3 text-left transition hover:border-fern hover:bg-soft">
            {c.type === 'group' ? <GroupAvatar size={46} /> : <PersonAvatar u={c.members[0]} size={46} />}
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2"><span className="truncate text-sm font-bold">{name(c)}</span><span className="shrink-0 text-[11px] text-faint">{timeAgo(c.lastMessageAt)}</span></span>
              <span className={`block truncate text-xs ${c.last?.deleted ? 'text-red-700' : 'text-faint'}`}>{c.last ? `${c.last.deleted ? '(deleted) ' : ''}${c.last.text}` : 'No messages'}</span>
              <span className="text-[11px] text-sub">{c.type === 'group' ? `${c.members.length} members` : 'Private'}{c.pinned && ' · Pinned by staff'}{c.closed && ' · Deleted for everyone'}</span>
            </span><ArrowRight size={16} className="shrink-0 text-faint" />
          </button>
        ))}
        <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? name(open) : ''} wide>{open && <><Thread conv={open} />{me.role === 'superadmin' && <button className="btn mt-4 w-full border border-red-200 bg-red-50 text-red-800 hover:bg-red-100" onClick={erase}><Trash2 size={16} /> Erase conversation permanently</button>}</>}</Modal>
    </div>
  );
}

function Thread({ conv }) {
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfiniteQuery({
    queryKey: ['chat', 'admin', 'msgs', conv._id], initialPageParam: undefined,
    queryFn: ({ pageParam }) => api(`/chat/admin/conversations/${conv._id}/messages?${qs({ before: pageParam, limit: 25 })}`),
    getNextPageParam: (l) => (l.hasMore ? l.next : undefined),
  });
  const msgs = (data?.pages.flatMap((p) => p.items) ?? []); // newest first
  const who = (id) => conv.members.find((m) => m._id === id)?.fullName || 'Unknown';
  return (
    <div>
      <p className="mb-3 text-xs text-faint">Members: {conv.members.map((m) => `${m.fullName} (${m.schoolId || m.state})${m.state !== 'active' ? ` · ${m.state}` : ''}`).join(', ')}</p>
      <div className="max-h-[58dvh] space-y-2 overflow-y-auto pr-1">
        {isLoading && <ListSkeleton rows={4} h="h-14" />}
        {msgs.map((m) => (
          <div key={m._id} className={`rounded-2xl p-3 ${m.deleted ? 'border border-red-200 bg-red-50 text-red-950' : 'bg-soft'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-bold">{who(m.sender)}</span><span className="text-faint">{fmt(m.createdAt)}</span></div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.text}</p>
            {m.deleted && <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-red-700"><Trash2 size={12} /> Deleted by the sender</p>}
            {m.history?.length > 0 && <div className="mt-1 border-t border-sage/40 pt-1 text-[11px] text-faint"><p className="font-semibold">Edited. Earlier versions:</p>{m.history.map((h, i) => <p key={i} className="break-words">“{h.text}” <span>({fmt(h.at)})</span></p>)}</div>}
          </div>
        ))}
        {hasNextPage && <button className="btn btn-ghost w-full border border-sage/60" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? 'Loading…' : 'Load older messages'}</button>}
        {!hasNextPage && msgs.length > 0 && <p className="py-2 text-center text-[11px] text-faint">Start of the conversation</p>}
        {!isLoading && msgs.length === 0 && <Empty>No messages in this conversation.</Empty>}
      </div>
    </div>
  );
}

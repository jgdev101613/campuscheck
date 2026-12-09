import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Archive, ArchiveRestore, Bell, BellOff, Check, MessageSquarePlus, MoreHorizontal, Pin, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useInfiniteList } from '../../lib/hooks.js';
import { timeAgo, useTick, useTyping } from '../../lib/chat.js';
import { useConfirm } from '../Confirm.jsx';
import { Chips, Empty, ListFooter, ListSkeleton, Modal } from '../ui.jsx';
import { ConvAvatar, GroupAvatar, convTitle } from './parts.jsx';
import NewChat from './NewChat.jsx';

export default function ConversationList({ activeId, onOpen, me }) {
  const qc = useQueryClient(), ask = useConfirm(); useTick();
  const staff = ['admin', 'superadmin'].includes(me.role);
  const [tab, setTab] = useState('chats'), [newOpen, setNewOpen] = useState(false), [opt, setOpt] = useState(null);
  const archived = tab === 'archived';
  const { items, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['chat', 'convs'], '/chat/conversations', { archived: archived ? '1' : '' }, 15);
  const { data: invites = [] } = useQuery({ queryKey: ['chat', 'invites'], queryFn: () => api('/chat/invites') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['chat'] });
  const respond = useMutation({
    meta: { silent: true }, mutationFn: ({ id, accept }) => api(`/chat/conversations/${id}/respond`, { method: 'POST', body: { accept } }),
    onSuccess: (r) => { refresh(); toast.success(r.accepted ? 'You joined the group' : 'Invitation declined'); if (r.accepted) onOpen(r.conv); }, onError: (e) => toast.error(e.message),
  });
  const flag = useMutation({
    meta: { silent: true }, mutationFn: ({ id, path, body }) => api(`/chat/conversations/${id}/${path}`, { method: 'POST', body }),
    onSuccess: (_, v) => { refresh(); toast.success(v.msg); if (v.hide && v.id === activeId) onOpen(null); setOpt(null); }, onError: (e) => toast.error(e.message),
  });
  const del = useMutation({
    meta: { silent: true }, mutationFn: (id) => api(`/chat/conversations/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => { refresh(); if (id === activeId) onOpen(null); setOpt(null); toast.success('Conversation deleted for you'); }, onError: (e) => toast.error(e.message),
  });

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-sage/40 bg-card">
      <div className="space-y-3 border-b border-sage/30 p-4">
        <div className="flex items-center justify-between gap-3"><h2 className="font-display text-3xl font-bold text-head">Chats</h2><button className="btn btn-primary !px-4 !py-2.5" onClick={() => setNewOpen(true)}><MessageSquarePlus size={17} /> New</button></div>
        <Chips value={tab} onChange={setTab} options={[['chats', 'Chats'], ['archived', 'Archived']]} />
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        <AnimatePresence initial={false}>
          {!archived && invites.map((c) => (
            <motion.div key={c._id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-leaf bg-leaf/15 p-3">
              <div className="flex items-center gap-3"><GroupAvatar size={42} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{c.title}</p><p className="truncate text-xs text-sub">{c.inviter?.fullName || 'Someone'} invited you to this group</p></div></div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn border border-sage/60 !py-2 text-sub hover:bg-soft" disabled={respond.isPending} onClick={() => respond.mutate({ id: c._id, accept: false })}><X size={15} /> Reject</button>
                <button className="btn btn-primary !py-2" disabled={respond.isPending} onClick={() => respond.mutate({ id: c._id, accept: true })}><Check size={15} /> Accept</button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {isLoading && <ListSkeleton rows={5} h="h-[4.5rem]" />}
        {!isLoading && items.length === 0 && (archived || invites.length === 0) && <Empty>{archived ? 'No archived chats.' : 'No conversations yet. Start one with the New button.'}</Empty>}
        {items.map((c) => <Card key={c._id} c={c} me={me} staff={staff} active={activeId === c._id} onOpen={() => onOpen(c._id)} onMore={() => setOpt(c)} />)}
        <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
      </div>

      <Modal open={!!opt} onClose={() => setOpt(null)} title="Chat options">
        {opt && (() => {
          const locked = opt.pinned && !staff;
          return (<div className="space-y-2">
            <p className="mb-1 truncate text-sm font-semibold text-sub">{convTitle(opt, me)}</p>
            <button className="btn btn-ghost w-full justify-start border border-sage/60" onClick={() => flag.mutate({ id: opt._id, path: 'mute', body: { muted: !opt.muted }, msg: opt.muted ? 'Unmuted' : 'Muted' })}>{opt.muted ? <Bell size={17} /> : <BellOff size={17} />} {opt.muted ? 'Unmute notifications' : 'Mute notifications'}</button>
            <button className="btn btn-ghost w-full justify-start border border-sage/60" disabled={locked && !opt.archived} onClick={() => flag.mutate({ id: opt._id, path: 'archive', body: { archived: !opt.archived }, msg: opt.archived ? 'Moved back to chats' : 'Archived', hide: true })}>{opt.archived ? <ArchiveRestore size={17} /> : <Archive size={17} />} {opt.archived ? 'Unarchive' : 'Archive'}</button>
            <button className="btn w-full justify-start border border-red-200 bg-red-50 text-red-800 hover:bg-red-100" disabled={locked} onClick={async () => (await ask({ title: 'Delete this conversation?', message: 'It is removed from your side only. The other people keep their copy, and you will see it again if they message you.', confirmText: 'Delete', danger: true })) && del.mutate(opt._id)}><Trash2 size={17} /> Delete for me</button>
            {locked && <p className="flex items-start gap-2 text-xs text-faint"><Pin size={14} className="mt-0.5 shrink-0" /> Started by school staff: it stays pinned and only an admin can delete it.</p>}
          </div>);
        })()}
      </Modal>
      <NewChat me={me} open={newOpen} onClose={() => setNewOpen(false)} onOpenConv={(id) => { setNewOpen(false); onOpen(id); }} />
    </div>
  );
}

function Card({ c, me, staff, active, onOpen, onMore }) {
  const typing = useTyping(c._id);
  const mine = c.last?.sender === me._id;
  const text = typing.length ? 'typing…' : !c.last ? 'No messages yet' : c.last.system ? c.last.text : c.last.deleted ? 'Message removed' : `${c.type === 'group' && !mine ? `${(c.members.find((m) => m._id === c.last.sender)?.fullName || 'Someone').split(' ')[0]}: ` : mine ? 'You: ' : ''}${c.last.text}`;
  return (
    <motion.div layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition ${active ? 'border-fern bg-soft' : c.pinned && !staff ? 'border-leaf/60 bg-leaf/10 hover:bg-soft' : 'border-transparent hover:bg-soft'}`}>
      <ConvAvatar c={c} size={48} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className={`flex min-w-0 items-center gap-1.5 truncate text-sm ${c.unread ? 'font-extrabold text-head' : 'font-medium'}`}><span className="truncate">{convTitle(c, me)}</span>{c.pinned && !staff && <Pin size={12} className="shrink-0 text-fern" />}{c.muted && <BellOff size={12} className="shrink-0 text-faint" />}</p>
          <span className={`shrink-0 text-[11px] ${c.unread ? 'font-bold text-head' : 'text-faint'}`}>{timeAgo(c.lastMessageAt)}</span>
        </div>
        <div className="flex items-center gap-2">
          <p className={`min-w-0 flex-1 truncate text-xs ${typing.length ? 'font-semibold text-fern' : c.unread ? 'font-bold text-head' : 'text-faint'} ${c.last?.deleted ? 'italic' : ''}`}>{text}</p>
          {c.unread && <span className="size-2.5 shrink-0 rounded-full bg-fern" aria-label="Unread" />}
        </div>
      </div>
      <button aria-label="Chat options" onClick={(e) => { e.stopPropagation(); onMore(); }} className="shrink-0 rounded-full p-2 text-faint hover:bg-sage/30"><MoreHorizontal size={18} /></button>
    </motion.div>
  );
}

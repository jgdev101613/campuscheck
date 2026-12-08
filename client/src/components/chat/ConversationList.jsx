import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Check, MessageSquarePlus, Trash2, UsersRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useInfiniteList } from '../../lib/hooks.js';
import { timeAgo, useTick } from '../../lib/chat.js';
import { useConfirm } from '../Confirm.jsx';
import { Empty, IconBtn, ListFooter, ListSkeleton } from '../ui.jsx';
import { ConvAvatar, GroupAvatar, convTitle } from './parts.jsx';
import NewChat from './NewChat.jsx';

export default function ConversationList({ activeId, onOpen, me }) {
  const qc = useQueryClient(), ask = useConfirm(); useTick();
  const [newOpen, setNewOpen] = useState(false);
  const { items, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['chat', 'convs'], '/chat/conversations', {}, 15);
  const { data: invites = [] } = useQuery({ queryKey: ['chat', 'invites'], queryFn: () => api('/chat/invites') });
  const respond = useMutation({
    meta: { silent: true }, mutationFn: ({ id, accept }) => api(`/chat/conversations/${id}/respond`, { method: 'POST', body: { accept } }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['chat'] }); toast.success(r.accepted ? 'You joined the group' : 'Invitation declined'); if (r.accepted) onOpen(r.conv); },
    onError: (e) => toast.error(e.message),
  });
  const del = useMutation({
    meta: { silent: true }, mutationFn: (id) => api(`/chat/conversations/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => { qc.invalidateQueries({ queryKey: ['chat'] }); if (id === activeId) onOpen(null); toast.success('Conversation deleted for you'); },
  });
  const preview = (c) => {
    if (!c.last) return 'No messages yet';
    if (c.last.deleted) return 'Message removed';
    const mine = c.last.sender === me._id, who = c.type === 'group' && !mine ? `${(c.members.find((m) => m._id === c.last.sender)?.fullName || 'Someone').split(' ')[0]}: ` : mine ? 'You: ' : '';
    return who + c.last.text;
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-sage/40 bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-sage/30 p-4">
        <h2 className="font-display text-3xl font-bold text-head">Chats</h2>
        <button className="btn btn-primary !px-4 !py-2.5" onClick={() => setNewOpen(true)}><MessageSquarePlus size={17} /> New</button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        <AnimatePresence initial={false}>
          {invites.map((c) => (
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
        {!isLoading && items.length === 0 && invites.length === 0 && <Empty>No conversations yet. Start one with the New button.</Empty>}
        {items.map((c) => (
          <motion.div key={c._id} layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} onClick={() => onOpen(c._id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(c._id)}
            className={`group flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition ${activeId === c._id ? 'border-fern bg-soft' : 'border-transparent hover:bg-soft'}`}>
            <ConvAvatar c={c} size={48} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className={`truncate text-sm ${c.unread ? 'font-extrabold text-head' : 'font-medium'}`}>{convTitle(c, me)}</p>
                <span className={`shrink-0 text-[11px] ${c.unread ? 'font-bold text-head' : 'text-faint'}`}>{timeAgo(c.lastMessageAt)}</span>
              </div>
              <div className="flex items-center gap-2">
                <p className={`min-w-0 flex-1 truncate text-xs ${c.unread ? 'font-bold text-head' : 'text-faint'} ${c.last?.deleted ? 'italic' : ''}`}>{preview(c)}</p>
                {c.unread && <span className="size-2.5 shrink-0 rounded-full bg-fern" aria-label="Unread" />}
              </div>
            </div>
            <div onClick={(e) => e.stopPropagation()} className="shrink-0 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
              <IconBtn t="Delete conversation" danger onClick={async () => (await ask({ title: 'Delete this conversation?', message: 'It is removed from your side only. The other people keep their copy, and you will see it again if they message you.', confirmText: 'Delete', danger: true })) && del.mutate(c._id)}><Trash2 size={16} /></IconBtn>
            </div>
          </motion.div>
        ))}
        <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
      </div>
      <NewChat open={newOpen} onClose={() => setNewOpen(false)} onOpenConv={(id) => { setNewOpen(false); onOpen(id); }} />
    </div>
  );
}

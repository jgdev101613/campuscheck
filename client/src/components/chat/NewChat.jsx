import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, Search, ShieldAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useDebounced, useInfiniteList } from '../../lib/hooks.js';
import { useConfirm } from '../Confirm.jsx';
import { Chips, Empty, Field, ListFooter, ListSkeleton, Modal } from '../ui.jsx';
import { PersonAvatar, roleLabel } from './parts.jsx';

const ACK = 'campuscheck-chat-ack';

export default function NewChat({ open, onClose, onOpenConv, me }) {
  const qc = useQueryClient(), ask = useConfirm();
  const [mode, setMode] = useState('private'), [q, setQ] = useState(''), [picked, setPicked] = useState([]), [title, setTitle] = useState('');
  useEffect(() => { if (open) { setMode('private'); setQ(''); setPicked([]); setTitle(''); } }, [open]);
  const { items, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['chat', 'users'], '/chat/users', { q: useDebounced(q) }, 15);
  const create = useMutation({
    meta: { silent: true }, mutationFn: (body) => api('/chat/conversations', { method: 'POST', body }),
    onSuccess: (c, b) => { qc.invalidateQueries({ queryKey: ['chat'] }); if (b.type === 'group') toast.success('Invitations sent. People join once they accept.'); onOpenConv(c._id); },
    onError: (e) => toast.error(e.message),
  });

  // Everyone is told once that admins can read conversations
  const warn = async () => {
    if (localStorage.getItem(ACK)) return true;
    const ok = await ask({ title: 'Before you chat', message: 'Messages are not private. Admins and the superadmin can read every conversation, private or group, including messages that were deleted. Keep it respectful and school related.', confirmText: 'I understand' });
    if (ok) localStorage.setItem(ACK, '1');
    return ok;
  };
  const choose = async (u) => {
    if (u.blocked) return toast.error(`${u.fullName} is not accepting messages from students.`);
    if (mode === 'private') { if (await warn()) create.mutate({ type: 'private', userId: u._id }); }
    else setPicked((p) => (p.some((x) => x._id === u._id) ? p.filter((x) => x._id !== u._id) : [...p, u]));
  };
  const makeGroup = async () => { if (await warn()) create.mutate({ type: 'group', title, userIds: picked.map((p) => p._id) }); };

  return (
    <Modal open={open} onClose={onClose} title="New conversation" wide>
      <p className="mb-3 flex items-start gap-2 rounded-2xl bg-amber-100 p-3 text-xs font-medium text-amber-900"><ShieldAlert size={16} className="mt-0.5 shrink-0" /> Admins can read all messages, including deleted ones.</p>
      {['admin', 'superadmin'].includes(me.role) && <p className="mb-3 rounded-2xl bg-soft p-3 text-xs font-medium text-sub">Messages you start are pinned at the top of the person's chats, and only an admin can delete them.</p>}
      <Chips value={mode} onChange={(m) => { setMode(m); setPicked([]); }} options={[['private', 'Private chat'], ['group', 'Group chat']]} />
      {mode === 'group' && <div className="mt-3"><Field label="Group name"><input className="input" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Grade 10 - Section A" /></Field></div>}
      {picked.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{picked.map((u) => <span key={u._id} className="flex items-center gap-1 rounded-full bg-soft py-1 pl-3 pr-1.5 text-xs font-semibold">{u.fullName}<button aria-label={`Remove ${u.fullName}`} onClick={() => choose(u)} className="rounded-full p-0.5 hover:bg-sage/40"><X size={12} /></button></span>)}</div>}
      <div className="relative mt-3"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-10" placeholder="Search by name or school ID" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
      <div className="mt-3 max-h-[42dvh] space-y-1.5 overflow-y-auto pr-1">
        {isLoading && <ListSkeleton rows={4} h="h-16" />}
        {!isLoading && items.length === 0 && <Empty>No one found.</Empty>}
        {items.map((u) => {
          const on = picked.some((p) => p._id === u._id);
          return (
            <button key={u._id} onClick={() => choose(u)} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${on ? 'border-fern bg-soft' : 'border-sage/40 hover:bg-soft'} ${u.blocked ? 'opacity-60' : ''}`}>
              <PersonAvatar u={u} size={44} />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{u.fullName}</span><span className="block truncate text-xs text-faint">{u.schoolId} · {roleLabel(u)}</span>
                {u.blocked && <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-red-700"><Ban size={12} /> Not accepting messages from students</span>}</span>
              {mode === 'group' && !u.blocked && <span className={`grid size-6 place-items-center rounded-full border ${on ? 'border-fern bg-fern text-white' : 'border-sage'}`}>{on && <Check size={14} />}</span>}
            </button>
          );
        })}
        <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
      </div>
      {mode === 'group' && <button className="btn btn-primary mt-4 w-full" disabled={!title.trim() || picked.length === 0 || create.isPending} onClick={makeGroup}>Send invitations{picked.length ? ` (${picked.length})` : ''}</button>}
    </Modal>
  );
}

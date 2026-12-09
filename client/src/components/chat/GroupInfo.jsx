import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Bell, BellOff, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useConfirm } from '../Confirm.jsx';
import { Modal } from '../ui.jsx';
import { PersonAvatar, roleLabel } from './parts.jsx';

const chip = { active: 'bg-leaf/60 text-ink', invited: 'bg-amber-100 text-amber-800', declined: 'bg-red-100 text-red-800', left: 'bg-soft text-faint' };
const label = { active: 'Active', invited: 'Invited', declined: 'Declined', left: 'Left' };
const order = { active: 0, invited: 1, declined: 2, left: 3 };

// Who is in this group, and what each person did with the invitation
export default function GroupInfo({ open, onClose, conv, me, onLeft }) {
  const qc = useQueryClient(), ask = useConfirm();
  const staff = ['admin', 'superadmin'].includes(me.role), locked = conv?.pinned && !staff;
  const act = useMutation({
    meta: { silent: true }, mutationFn: ({ path, body }) => api(`/chat/conversations/${conv._id}/${path}`, { method: 'POST', body }),
    onSuccess: (_, v) => { qc.invalidateQueries({ queryKey: ['chat'] }); toast.success(v.msg); v.after?.(); }, onError: (e) => toast.error(e.message),
  });
  if (!conv) return null;
  const members = [...conv.members].sort((a, b) => order[a.state] - order[b.state] || (b.groupRole === 'owner') - (a.groupRole === 'owner'));
  const leave = async () => { if (await ask({ title: 'Leave this group?', message: 'The group will see that you left, and you will no longer get its messages.', confirmText: 'Leave group', danger: true })) act.mutate({ path: 'leave', msg: 'You left the group', after: () => { onClose(); onLeft(); } }); };
  return (
    <Modal open={open} onClose={onClose} title={conv.title}>
      <p className="mb-3 text-xs font-semibold text-faint">{members.filter((m) => m.state === 'active').length} active · {members.length} total{conv.pinned && ' · Official group'}</p>
      <ul className="max-h-[45dvh] space-y-1.5 overflow-y-auto pr-1">
        {members.map((m) => (
          <li key={m._id} className="flex items-center gap-3 rounded-2xl border border-sage/40 p-2.5">
            <PersonAvatar u={m} size={42} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{m.fullName}{m._id === me._id && ' (you)'}</span><span className="block truncate text-xs text-faint">{roleLabel(m)}{m.groupRole === 'owner' && ' · Owner'}</span></span>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chip[m.state]}`}>{label[m.state]}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button className="btn btn-ghost border border-sage/60" onClick={() => act.mutate({ path: 'mute', body: { muted: !conv.muted }, msg: conv.muted ? 'Unmuted' : 'Muted' })}>{conv.muted ? <Bell size={16} /> : <BellOff size={16} />} {conv.muted ? 'Unmute' : 'Mute'}</button>
        <button className="btn btn-ghost border border-sage/60" disabled={locked && !conv.archived} onClick={() => act.mutate({ path: 'archive', body: { archived: !conv.archived }, msg: conv.archived ? 'Moved back to chats' : 'Archived', after: !conv.archived ? () => { onClose(); onLeft(); } : undefined })}>{conv.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />} {conv.archived ? 'Unarchive' : 'Archive'}</button>
      </div>
      {!locked && conv.state === 'active' && <button className="btn mt-2 w-full border border-red-200 bg-red-50 text-red-800 hover:bg-red-100" onClick={leave}><LogOut size={16} /> Leave group</button>}
      {locked && <p className="mt-3 text-xs text-faint">This group was started by school staff, so it can't be archived or left.</p>}
    </Modal>
  );
}

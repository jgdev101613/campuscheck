import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ChevronRight, CreditCard, GraduationCap, Plus, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { api, useMe } from '../../lib/api.js';
import { useDebounced, useInfiniteList, useSettings } from '../../lib/hooks.js';
import { currentOf, isStale } from '../../lib/academic.js';
import { Avatar, Chips, Empty, IconBtn, ListFooter, ListSkeleton, Modal, Msg, Page } from '../../components/ui.jsx';
import { ClearFilters } from '../../components/Filters.jsx';
import { useConfirm } from '../../components/Confirm.jsx';
import UserFields, { cleanUser } from '../../components/UserFields.jsx';
import { fmt } from '../../lib/api.js';

export const badge = { verified: 'bg-leaf/60 text-ink', pending: 'bg-amber-100 text-amber-800', rejected: 'bg-red-100 text-red-800' };

export default function Users() {
  const qc = useQueryClient(), ask = useConfirm(), nav = useNavigate(), { data: me } = useMe(), { data: sys } = useSettings();
  const [role, setRole] = useState(''), [status, setStatus] = useState(''), [card, setCard] = useState(''), [sem, setSem] = useState(''), [level, setLevel] = useState(''), [q, setQ] = useState('');
  const [adding, setAdding] = useState(false), [review, setReview] = useState(null);
  const params = { role, status, card, sem, level, q: useDebounced(q) };
  const { items, total, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['users', 'list'], '/users', params);
  const { data: s } = useQuery({ queryKey: ['users', 'stats'], queryFn: () => api('/users/stats') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });
  const patch = useMutation({ mutationFn: ({ id, body }) => api('/users/' + id, { method: 'PATCH', body }), onSuccess: (u) => { refresh(); setReview(null); toast.success(u.status === 'verified' ? `${u.fullName} approved` : `${u.fullName} rejected`); }, onError: (e) => toast.error(e.message) });
  const del = useMutation({ mutationFn: (id) => api('/users/' + id, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('User deleted'); }, onError: (e) => toast.error(e.message) });
  const clear = () => { setRole(''); setStatus(''); setCard(''); setSem(''); setLevel(''); setQ(''); };

  return (
    <Page title="People" action={<button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add user</button>}>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Total', s?.total], ['Awaiting verification', s?.pending], ['Cards activated', s?.cards], ['Need renewal', s?.expired]].map(([l, n]) => (
          <div key={l} className="rounded-2xl bg-forest p-4 text-mist"><p className="font-display text-4xl font-bold">{n ?? '–'}</p><p className="text-xs text-sage">{l}</p></div>
        ))}
      </div>
      {sys && (sys.current.quarter || sys.current.semester) && <p className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-sub"><GraduationCap size={16} /> {sys.current.quarter && <span>Quarter: <b>{sys.current.quarter}</b></span>}{sys.current.semester && <span>Semester: <b>{sys.current.semester}</b></span>}</p>}

      <div className="mb-4 space-y-3">
        <Chips value={role} onChange={setRole} options={[['', 'All'], ['student', 'Students'], ['employee', 'Employees'], ['admin', 'Admins']]} />
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-52 flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-10" placeholder="Search name or school ID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input !w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select>
          <select className="input !w-auto" aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">Any level</option>{(sys?.levels ?? []).map((l) => <option key={l}>{l}</option>)}</select>
          <select className="input !w-auto" aria-label="Card" value={card} onChange={(e) => setCard(e.target.value)}><option value="">Any card</option><option value="has">Card activated</option><option value="none">No card</option></select>
          <select className="input !w-auto" aria-label="Term" value={sem} onChange={(e) => setSem(e.target.value)}><option value="">Any term</option><option value="current">Current term</option><option value="expired">Needs renewal</option></select>
        </div>
        <div className="flex items-center gap-3"><span className="text-xs text-faint">{total} {total === 1 ? 'person' : 'people'}</span><ClearFilters show={role || status || card || sem || level || q} onClick={clear} /></div>
      </div>

      {isLoading && <ListSkeleton rows={5} />}
      {!isLoading && items.length === 0 && <Empty>No users match these filters. New registrations will appear here.</Empty>}
      <div className="space-y-2">
        {items.map((u) => {
          const stale = u.role !== 'admin' && sys && isStale(u, sys), canManage = u.role !== 'admin' || me.role === 'superadmin';
          return (
            <motion.div key={u._id} layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} onClick={() => nav(`/admin/people/${u._id}`)}
              className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-sage/40 bg-card p-4 transition hover:border-fern hover:shadow-md">
              <Avatar src={u.image} name={u.fullName} size={48} />
              <div className="min-w-40 flex-1"><p className="font-semibold">{u.fullName}</p><p className="text-xs capitalize text-faint">{u.role} · {u.schoolId}{u.level && ` · ${u.level}`}{u.department && ` · ${u.department}`}</p></div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${badge[u.status]}`}>{u.status}</span>
              {u.role !== 'admin' && u.status === 'verified' && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${stale ? 'bg-red-100 text-red-800' : 'bg-soft text-sub'}`}>{stale ? 'Needs renewal' : u.semester || (sys && currentOf(u, sys) ? 'No term' : 'Term not set')}</span>}
              <span className={`flex items-center gap-1.5 text-xs ${u.rfid ? 'text-faint' : 'text-sub/50'}`}><CreditCard size={14} />{u.rfid ? <span className="font-mono">{u.rfid}</span> : 'No card'}</span>
              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {u.status !== 'verified' && canManage && <IconBtn t="Review registration" onClick={() => setReview(u)}><UserCheck size={17} /></IconBtn>}
                {canManage && <IconBtn t="Delete" danger onClick={async () => (await ask({ title: `Delete ${u.fullName}?`, message: 'Their account and all attendance records will be permanently removed.', confirmText: 'Delete', danger: true })) && del.mutate(u._id)}><Trash2 size={17} /></IconBtn>}
              </div>
              <ChevronRight size={18} className="text-faint" />
            </motion.div>
          );
        })}
      </div>
      <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
      <Review user={review} busy={patch.isPending} onClose={() => setReview(null)} onDecide={(st) => patch.mutate({ id: review._id, body: { status: st } })} />
      <AddUser open={adding} onClose={() => setAdding(false)} onSaved={refresh} />
    </Page>
  );
}

function Review({ user, busy, onClose, onDecide }) {
  const rows = user && [['School ID', user.schoolId], ['Registered as', <span className="capitalize">{user.role}</span>], ['Education level', user.level], ['Email', user.email], ['Registered on', fmt(user.createdAt)]];
  return (
    <Modal open={!!user} onClose={onClose} title="Review registration">
      {user && (<>
        <div className="flex items-center gap-4 rounded-2xl bg-forest p-4 text-mist"><Avatar src={user.image} name={user.fullName} size={64} />
          <div className="min-w-0"><p className="break-words font-display text-3xl font-bold leading-tight">{user.fullName}</p><span className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${badge[user.status]}`}>{user.status}</span></div></div>
        <dl className="mt-4 divide-y divide-sage/30">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5 text-sm"><dt className="text-faint">{k}</dt><dd className="text-right font-semibold">{v || <span className="font-normal text-sage">Not provided</span>}</dd></div>)}</dl>
        <p className="mt-3 text-xs text-faint">Check that this matches the school's records before approving. Only one account per school ID is allowed.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button disabled={busy || user.status === 'rejected'} onClick={() => onDecide('rejected')} className="btn border border-red-200 bg-red-50 text-red-800 hover:bg-red-100"><UserX size={16} /> Reject</button>
          <button disabled={busy} onClick={() => onDecide('verified')} className="btn btn-primary"><UserCheck size={16} /> Approve</button>
        </div>
      </>)}
    </Modal>
  );
}

function AddUser({ open, onClose, onSaved }) {
  const [f, setF] = useState({ role: 'student', status: 'verified' });
  const m = useMutation({
    mutationFn: () => api('/users', { method: 'POST', body: cleanUser(f) }),
    onSuccess: () => { onSaved(); onClose(); setF({ role: 'student', status: 'verified' }); toast.success('User added'); },
  });
  return (
    <Modal open={open} onClose={onClose} title="Add user" wide>
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        <UserFields f={f} setF={setF} isNew />
        <Msg>{m.error?.message}</Msg>
        <button className="btn btn-primary w-full" disabled={m.isPending}>Add user</button>
      </form>
    </Modal>
  );
}

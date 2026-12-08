import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Briefcase, CalendarDays, CreditCard, GraduationCap, LogIn, LogOut, Mail, Pencil, Phone, Trash2, UserCheck, UserX, Users, X, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { api, fmt, fmtTime, qs, useMe } from '../../lib/api.js';
import { useSettings } from '../../lib/hooks.js';
import { currentOf, isStale, systemName, systemOf } from '../../lib/academic.js';
import { Avatar, Msg, Skeleton } from '../../components/ui.jsx';
import { useConfirm } from '../../components/Confirm.jsx';
import UserFields, { cleanUser } from '../../components/UserFields.jsx';
import { badge } from './Users.jsx';

const Info = ({ k, v }) => <div><dt className="text-xs font-semibold text-faint">{k}</dt><dd className="mt-0.5 break-words text-sm font-medium">{v || <span className="font-normal text-sage">Not set</span>}</dd></div>;
const Card = ({ icon: I, title, children, className = '' }) => (
  <section className={`rounded-3xl border border-sage/40 bg-card p-5 ${className}`}>
    <h3 className="mb-4 flex items-center gap-2 font-display text-2xl font-bold text-head"><I size={18} className="text-faint" /> {title}</h3>{children}
  </section>
);

export default function UserDetail() {
  const { id } = useParams(), nav = useNavigate(), qc = useQueryClient(), ask = useConfirm();
  const { data: me } = useMe(), { data: s } = useSettings();
  const { data: u, isLoading, error } = useQuery({ queryKey: ['users', 'one', id], queryFn: () => api('/users/' + id) });
  const { data: att } = useQuery({ queryKey: ['att', 'user', id], queryFn: () => api('/attendance?' + qs({ userId: id, limit: 6 })) });
  const [editing, setEditing] = useState(false), [f, setF] = useState({});
  useEffect(() => { if (editing && u) setF({ ...u, password: '', birthdate: u.birthdate?.slice(0, 10) || '' }); }, [editing]); // eslint-disable-line
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });
  const save = useMutation({ mutationFn: (body) => api('/users/' + id, { method: 'PATCH', body }), onSuccess: (d) => { qc.setQueryData(['users', 'one', id], d); refresh(); setEditing(false); toast.success('Saved'); }, onError: (e) => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => api('/users/' + id, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('User deleted'); nav('/admin/people'); }, onError: (e) => toast.error(e.message) });
  const unlink = useMutation({ mutationFn: () => api(`/users/${id}/rfid`, { method: 'DELETE' }), onSuccess: (d) => { qc.setQueryData(['users', 'one', id], d); refresh(); toast.success('Card removed'); } });

  if (isLoading) return <div className="mx-auto max-w-5xl space-y-3"><Skeleton className="h-44 !rounded-3xl" /><Skeleton className="h-60 !rounded-3xl" /></div>;
  if (error) return <div className="mx-auto max-w-5xl"><Link to="/admin/people" className="btn btn-ghost"><ArrowLeft size={16} /> Back</Link><Msg>{error.message}</Msg></div>;
  const canManage = u.role !== 'admin' || me.role === 'superadmin';
  const sys = s && systemOf(u, s), cur = s && currentOf(u, s), stale = s && isStale(u, s);

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/admin/people" className="btn btn-ghost mb-3 !px-3"><ArrowLeft size={16} /> People</Link>
      <div className="relative overflow-hidden rounded-3xl bg-forest p-6 text-mist sm:p-8">
        <div className="absolute -right-16 -top-16 size-64 rounded-full border border-fern/30" /><div className="absolute -right-4 -top-4 size-40 rounded-full border border-fern/30" />
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar src={editing ? f.image : u.image} name={u.fullName} size={112} />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-4xl font-bold leading-tight sm:text-5xl">{u.fullName}</h1>
            <p className="mt-1 text-sm text-sage">ID {u.schoolId}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold capitalize">{u.role}</span>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${badge[u.status]}`}>{u.status}</span>
              {u.level && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">{u.level}</span>}
              {stale && <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">Needs renewal</span>}
            </div>
          </div>
          {canManage && !editing && (
            <div className="flex flex-wrap gap-2">
              {u.status === 'pending' && <button className="btn bg-leaf text-ink hover:bg-leaf/80" onClick={() => save.mutate({ status: 'verified' })}><UserCheck size={16} /> Approve</button>}
              {u.status === 'pending' && <button className="btn bg-white/10 text-mist hover:bg-white/20" onClick={() => save.mutate({ status: 'rejected' })}><UserX size={16} /> Reject</button>}
              <button className="btn bg-white/10 text-mist hover:bg-white/20" onClick={() => setEditing(true)}><Pencil size={16} /> Edit</button>
              <button className="btn bg-red-500/20 text-red-100 hover:bg-red-500/40" onClick={async () => (await ask({ title: `Delete ${u.fullName}?`, message: 'Their account and all attendance records will be permanently removed.', confirmText: 'Delete', danger: true })) && del.mutate()}><Trash2 size={16} /></button>
            </div>
          )}
        </div>
      </div>

      {editing ? (
        <form className="mt-4 space-y-4 rounded-3xl border border-sage/40 bg-card p-6" onSubmit={(e) => { e.preventDefault(); save.mutate(cleanUser(f)); }}>
          <UserFields f={f} setF={setF} />
          <div className="flex gap-3"><button className="btn btn-primary" disabled={save.isPending}>Save changes</button><button type="button" className="btn btn-ghost border border-sage/60" onClick={() => setEditing(false)}><X size={16} /> Cancel</button></div>
        </form>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Card icon={Mail} title="Contact"><dl className="space-y-4"><Info k="Email" v={u.email} /><Info k="Phone" v={u.phone} /><Info k="Address" v={u.address} /></dl></Card>
          <Card icon={GraduationCap} title="Academic">
            <dl className="grid grid-cols-2 gap-4"><Info k="Education level" v={u.level} /><Info k="Department / Section" v={u.department} />
              <Info k="System" v={sys && `${systemName(sys)} system`} /><Info k="Current term" v={cur} />
              <div className="col-span-2"><Info k="User's term" v={u.semester} /></div></dl>
            {sys && <p className={`mt-4 rounded-xl px-3 py-2 text-xs font-semibold ${stale ? 'bg-red-100 text-red-800' : 'bg-soft text-sub'}`}>{!cur ? 'No current term is set for this system.' : stale ? `Needs renewal for ${cur}. Use ID Cards.` : 'Up to date. Taps are enabled.'}</p>}
          </Card>
          <Card icon={CalendarDays} title="Personal"><dl className="grid grid-cols-2 gap-4"><Info k="Birthdate" v={u.birthdate && new Date(u.birthdate).toLocaleDateString([], { dateStyle: 'long' })} /><Info k="Joined" v={fmt(u.createdAt)} /><Info k="Last updated" v={fmt(u.updatedAt)} /></dl></Card>
          <Card icon={Users} title="Family and guardian"><dl className="grid grid-cols-2 gap-4"><Info k="Guardian" v={u.guardianName} /><Info k="Guardian phone" v={u.guardianPhone} /><Info k="Mother" v={u.motherName} /><Info k="Father" v={u.fatherName} /></dl></Card>
          <Card icon={CreditCard} title="ID card">
            <p className="text-xs font-semibold text-faint">Card ID</p><p className="mt-0.5 break-all font-mono text-sm font-medium">{u.rfid || <span className="font-sans font-normal text-sage">No card registered yet</span>}</p>
            <div className="mt-3 flex flex-wrap gap-2"><Link to="/admin/cards" className="btn btn-ghost border border-sage/60 !py-2">Go to ID Cards</Link>{u.rfid && canManage && <button className="btn btn-ghost border border-red-200 !py-2 text-red-700" onClick={() => unlink.mutate()}>Remove card</button>}</div>
          </Card>
          <Card icon={Briefcase} title="Recent attendance">
            {att?.items?.length ? <ul className="space-y-2">{att.items.map((a) => <li key={a._id} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2 font-semibold">{a.type === 'in' ? <LogIn size={15} className="text-fern" /> : <LogOut size={15} className="text-sub" />} Time {a.type}</span><span className="tabular-nums text-faint">{new Date(a.timestamp).toLocaleDateString()} {fmtTime(a.timestamp)}</span></li>)}</ul> : <p className="text-sm text-faint">No taps yet.</p>}
          </Card>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Lock, Pencil, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, fileToBase64, useMe } from '../../lib/api.js';
import { useSettings } from '../../lib/hooks.js';
import { currentOf, systemName, systemOf } from '../../lib/academic.js';
import { Avatar, Field, Msg, Page } from '../../components/ui.jsx';

const Info = ({ k, v }) => <div><dt className="text-xs font-semibold text-faint">{k}</dt><dd className="mt-0.5 break-words text-sm">{v || <span className="text-sage">Not set</span>}</dd></div>;
const Block = ({ title, children }) => <div className="border-t border-sage/30 p-6 first:border-0"><h3 className="mb-4 font-display text-2xl font-bold text-head">{title}</h3>{children}</div>;
const EDIT = ['fullName', 'phone', 'department', 'address', 'birthdate', 'guardianName', 'guardianPhone', 'motherName', 'fatherName', 'image', 'level'];

export default function Profile() {
  const { data: me } = useMe(), { data: s } = useSettings(), qc = useQueryClient();
  const [editing, setEditing] = useState(false), [f, setF] = useState({});
  const sup = me.role === 'superadmin';
  useEffect(() => { if (editing) setF({ ...Object.fromEntries(EDIT.map((k) => [k, me[k] ?? ''])), birthdate: me.birthdate?.slice(0, 10) || '' }); }, [editing]); // eslint-disable-line
  const m = useMutation({
    mutationFn: () => { const b = { ...f }; if (!b.birthdate) delete b.birthdate; if (me.role !== 'student') delete b.level; return api('/auth/profile', { method: 'PATCH', body: b }); },
    onSuccess: (u) => { qc.setQueryData(['me'], u); setEditing(false); toast.success('Profile updated'); },
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = async (e) => { try { if (e.target.files[0]) setF({ ...f, image: await fileToBase64(e.target.files[0]) }); } catch (er) { toast.error(er.message); } e.target.value = ''; };
  const T = (k, label, p = {}) => <Field key={k} label={label}><input className="input" value={f[k] || ''} onChange={set(k)} {...p} /></Field>;
  const sys = s && systemOf(me, s), cur = s && currentOf(me, s);
  const active = !cur || me.semester === cur;

  return (
    <Page title="Profile" action={!sup && !editing && <button className="btn btn-primary" onClick={() => setEditing(true)}><Pencil size={16} /> Edit profile</button>}>
      <div className="overflow-hidden rounded-3xl border border-sage/40 bg-card">
        <div className="flex flex-wrap items-center gap-5 bg-forest p-6 text-mist">
          <Avatar src={editing ? f.image : me.image} name={me.fullName} size={96} />
          <div className="min-w-0 flex-1">
            <h2 className="break-words font-display text-4xl font-bold leading-tight">{me.fullName}</h2>
            <p className="mt-1 text-sm capitalize text-sage">{me.role === 'superadmin' ? 'Superadmin' : me.role}{me.level && ` · ${me.level}`}</p>
            {!sup && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs"><CreditCard size={13} /> {!me.rfid ? 'Card not activated. Visit the admin office.' : active ? 'ID active' : 'ID needs renewal. Visit Admin or MIS.'}</p>}
          </div>
        </div>

        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <label className="btn btn-ghost cursor-pointer border border-sage/60"><Upload size={16} /> Change photo<input type="file" accept="image/*" hidden onChange={pick} /></label>
              {f.image && <button type="button" className="text-xs font-semibold text-red-700" onClick={() => setF({ ...f, image: '' })}>Remove photo</button>}
              <span className="text-xs text-faint">Up to 5 MB. It is resized automatically.</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {T('fullName', 'Full name', {required: true})}{T('phone', 'Phone')}
              {me.role === 'student' && <Field label="Education level" hint="Changing it can change your academic system. You may need to renew your ID."><select className="input" value={f.level || ''} onChange={set('level')}><option value="">Not set</option>{(s?.levels ?? []).map((l) => <option key={l}>{l}</option>)}</select></Field>}
              {T('department', 'Department / Section')}{T('birthdate', 'Birthdate', {type: 'date'})}
            </div>
            {T('address', 'Address')}
            <p className="pt-1 font-display text-2xl font-bold text-head">Family and guardian</p>
            <div className="grid gap-4 sm:grid-cols-2">{T('guardianName', 'Guardian name')}{T('guardianPhone', 'Guardian phone')}{T('motherName', "Mother's name")}{T('fatherName', "Father's name")}</div>
            <p className="flex items-center gap-2 rounded-2xl bg-soft p-3 text-xs text-sub"><Lock size={14} className="shrink-0" /> School ID, role and email can only be changed by an admin.</p>
            <Msg>{m.error?.message}</Msg>
            <div className="flex gap-3"><button className="btn btn-primary" disabled={m.isPending}>Save changes</button><button type="button" className="btn btn-ghost border border-sage/60" onClick={() => setEditing(false)}><X size={16} /> Cancel</button></div>
          </form>
        ) : (<>
          <Block title="Personal"><dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <Info k="School ID" v={me.schoolId} /><Info k="Role" v={<span className="capitalize">{me.role}</span>} /><Info k="Email" v={me.email} /><Info k="Phone" v={me.phone} />
            <Info k="Education level" v={me.level} /><Info k="Department / Section" v={me.department} />
            {sys && <Info k={`${systemName(sys)} term`} v={me.semester} />}
            <Info k="Birthdate" v={me.birthdate && new Date(me.birthdate).toLocaleDateString([], { dateStyle: 'long' })} /><Info k="Address" v={me.address} /></dl></Block>
          {!sup && <Block title="Family and guardian"><dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2"><Info k="Guardian" v={me.guardianName} /><Info k="Guardian phone" v={me.guardianPhone} /><Info k="Mother" v={me.motherName} /><Info k="Father" v={me.fatherName} /></dl></Block>}
          {sup && <p className="border-t border-sage/30 p-4 text-center text-xs text-faint">The superadmin account is managed in the server environment and cannot be edited here.</p>}
        </>)}
      </div>
    </Page>
  );
}

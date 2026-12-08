import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { fileToBase64, useMe } from '../lib/api.js';
import { useSettings } from '../lib/hooks.js';
import { systemName, systemOf } from '../lib/academic.js';
import { Avatar, Field, PasswordInput } from './ui.jsx';

// All editable user data in one form. Used for adding users, editing from the detail page and in the card pop-ups.
export default function UserFields({ f, setF, isNew, withPassword = true }) {
  const { data: me } = useMe(), { data: s } = useSettings();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sys = systemOf(f, s);
  const terms = (s?.semesters ?? []).filter((x) => x.system === sys);
  const T = (k, label, p = {}) => <Field key={k} label={label}><input className="input" value={f[k] || ''} onChange={set(k)} {...p} /></Field>; // a function, not a component, so inputs keep focus while typing
  const pick = async (e) => { try { if (e.target.files[0]) setF({ ...f, image: await fileToBase64(e.target.files[0]) }); } catch (er) { toast.error(er.message); } e.target.value = ''; };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4"><Avatar src={f.image} size={72} />
        <label className="btn btn-ghost cursor-pointer border border-sage/60"><Upload size={16} /> Photo<input type="file" accept="image/*" hidden onChange={pick} /></label>
        {f.image && <button type="button" className="text-xs font-semibold text-red-700" onClick={() => setF({ ...f, image: '' })}>Remove</button>}</div>
      <div className="grid gap-4 sm:grid-cols-2">
        {T('schoolId', 'School ID', {required: true})}{T('fullName', 'Full name', {required: true})}
        <Field label="Role"><select className="input" value={f.role || 'student'} onChange={set('role')}><option value="student">Student</option><option value="employee">Employee</option>{me.role === 'superadmin' && <option value="admin">Admin</option>}</select></Field>
        <Field label="Status"><select className="input" value={f.status || 'pending'} onChange={set('status')}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></Field>
        {f.role === 'student' && <Field label="Education level"><select className="input" value={f.level || ''} onChange={set('level')}><option value="">Not set</option>{(s?.levels ?? []).map((l) => <option key={l}>{l}</option>)}</select></Field>}
        {T('department', 'Department / Section')}
        {T('email', 'Email', {type: 'email'})}{T('phone', 'Phone')}
        {T('birthdate', 'Birthdate', {type: 'date'})}
        {sys && <Field label={`${systemName(sys)} term`} hint={`${systemName(sys)} system · current: ${s.current[sys] || 'not set'}`}>
          <select className="input" value={f.semester || ''} onChange={set('semester')}><option value="">None</option>{terms.map((x) => <option key={x._id} value={x.name}>{x.name}</option>)}</select></Field>}
      </div>
      {T('address', 'Address')}
      <p className="pt-1 font-display text-2xl font-bold text-head">Family and guardian</p>
      <div className="grid gap-4 sm:grid-cols-2">{T('guardianName', 'Guardian name')}{T('guardianPhone', 'Guardian phone')}{T('motherName', "Mother's name")}{T('fatherName', "Father's name")}</div>
      {withPassword && <Field label={isNew ? 'Password' : 'New password'} hint={isNew ? 'At least 8 characters.' : 'Leave empty to keep the current one.'}>
        <PasswordInput required={isNew} minLength={8} value={f.password || ''} onChange={set('password')} autoComplete="new-password" /></Field>}
    </div>
  );
}

export const cleanUser = (f) => {
  const b = { ...f }; if (!b.password) delete b.password; if (!b.birthdate) delete b.birthdate;
  ['_id', 'rfid', 'createdAt', 'updatedAt', '__v', 'preferences'].forEach((k) => delete b[k]);
  if (b.birthdate) b.birthdate = String(b.birthdate).slice(0, 10);
  return b;
};

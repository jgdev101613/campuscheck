import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarRange, Database, Download, FlaskConical, GraduationCap, Lock, Plus, Star, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api, qs, useMe } from '../lib/api.js';
import { useSettings } from '../lib/hooks.js';
import { systemName } from '../lib/academic.js';
import { ATT_COLS, USER_COLS, USER_PDF_COLS, downloadCsv, downloadJson, downloadPdf, flatAtt, flatUsers } from '../lib/exporters.js';
import { useConfirm } from './Confirm.jsx';
import { Field, IconBtn, Msg, PasswordInput, Section, Switch } from './ui.jsx';

const SYS = ['quarter', 'semester'];
const thisYear = new Date().getFullYear();

export function AcademicSection() {
  const qc = useQueryClient(), ask = useConfirm();
  const { data: s } = useSettings();
  const { data: stats } = useQuery({ queryKey: ['users', 'stats'], queryFn: () => api('/users/stats') });
  const [pick, setPick] = useState({}), [year, setYear] = useState(thisYear), [term, setTerm] = useState('1st Quarter');
  const done = (d, msg) => { qc.setQueryData(['settings'], d); qc.invalidateQueries({ queryKey: ['users'] }); toast.success(msg); };
  const err = (e) => toast.error(e.message);
  const setCurrent = useMutation({ mutationFn: (b) => api('/settings/current', { method: 'PATCH', body: b }), onSuccess: (d, b) => done(d, `Current ${b.system} term updated`), onError: err });
  const setSystems = useMutation({ mutationFn: (b) => api('/settings/systems', { method: 'PATCH', body: b }), onSuccess: (d) => done(d, 'Academic system updated'), onError: err });
  const add = useMutation({ mutationFn: () => api('/settings/semesters', { method: 'POST', body: { schoolYear: `${year}-${+year + 1}`, term } }), onSuccess: (d) => done(d, 'Term added'), onError: err });
  const del = useMutation({ mutationFn: (id) => api('/settings/semesters/' + id, { method: 'DELETE' }), onSuccess: (d) => done(d, 'Term deleted'), onError: err });
  if (!s) return null;
  const list = s.semesters;

  const changeSystem = async (body, who) => {
    if (await ask({ title: 'Change academic system?', message: `${who} will switch systems. Their current term no longer applies, so their IDs must be renewed under the new system before tapping works again. Nothing else is affected.`, confirmText: 'Change system' })) setSystems.mutate(body);
  };
  const change = async (system) => {
    if (await ask({ title: `Change current ${system} term?`, message: `Taps will only work for users on "${pick[system]}". Others will need their ID renewed.`, confirmText: 'Change term' })) setCurrent.mutate({ system, semester: pick[system] });
  };

  return (<>
    <Section icon={GraduationCap} title="Current terms" subtitle={`${s.current.quarter || 'No quarter set'} · ${s.current.semester || 'No semester set'}`}>
      <p className="text-sm text-sub">Each academic system has its own current term. Taps only work for users whose term matches the current term of their system.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {SYS.map((sys) => (
          <div key={sys} className="rounded-2xl bg-page p-4">
            <p className="mb-2 text-sm font-bold text-head">{systemName(sys)} system</p>
            <Field label="Current term"><select className="input" value={pick[sys] ?? s.current[sys]} onChange={(e) => setPick({ ...pick, [sys]: e.target.value })}><option value="" disabled>Select a term</option>{list.filter((x) => x.system === sys).map((x) => <option key={x._id} value={x.name}>{x.name}</option>)}</select></Field>
            <button className="btn btn-primary mt-3 w-full" disabled={!pick[sys] || pick[sys] === s.current[sys]} onClick={() => change(sys)}>Set as current</button>
          </div>
        ))}
      </div>
      {stats?.expired > 0 && <p className="mt-4 rounded-2xl bg-soft p-4 text-sm text-sub"><b>{stats.expired}</b> verified user(s) need renewal. Renew them in ID Cards by tapping their card.</p>}
    </Section>

    <Section icon={GraduationCap} title="Academic system by level" subtitle="Quarter or semester for each level">
      <p className="mb-4 text-sm text-sub">Default: Kinder to Junior High use quarters, Senior High and College use semesters. Employees follow their own setting.</p>
      <ul className="divide-y divide-sage/30">
        {[...s.levels.map((l) => [l, s.levelSystems[l], { levelSystems: {} }]), ['Employees', s.employeeSystem, null]].map(([name, cur]) => (
          <li key={name} className="flex items-center justify-between gap-4 py-3">
            <span className="text-sm font-semibold">{name}</span>
            <select aria-label={`${name} system`} className="input !w-auto" value={cur} onChange={(e) => changeSystem(name === 'Employees' ? { employeeSystem: e.target.value } : { levelSystems: { [name]: e.target.value } }, name === 'Employees' ? 'Employees' : `${name} students`)}>
              <option value="quarter">Quarter system</option><option value="semester">Semester system</option>
            </select>
          </li>
        ))}
      </ul>
    </Section>

    <Section icon={CalendarRange} title="Manage terms" subtitle={`${list.length} recorded`}>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <div className="w-40"><Field label="School year" hint={`${year}-${+year + 1}`}><input className="input" type="number" min="2000" max="2999" required value={year} onChange={(e) => setYear(e.target.value)} /></Field></div>
        <div className="min-w-44 flex-1"><Field label="Term"><select className="input" value={term} onChange={(e) => setTerm(e.target.value)}>{SYS.map((k) => <optgroup key={k} label={`${systemName(k)} system`}>{s.terms[k].map((t) => <option key={t}>{t}</option>)}</optgroup>)}</select></Field></div>
        <button className="btn btn-primary" disabled={add.isPending}><Plus size={16} /> Add</button>
      </form>
      <ul className="mt-5 space-y-2">
        {list.map((x) => (
          <li key={x._id} className="flex items-center gap-3 rounded-2xl border border-sage/40 bg-page px-4 py-3">
            <span className="min-w-0 flex-1 text-sm font-semibold">{x.name}</span>
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs text-sub">{systemName(x.system)}</span>
            {x.name === s.current[x.system] && <span className="flex items-center gap-1 rounded-full bg-leaf/60 px-3 py-1 text-xs font-bold text-ink"><Star size={12} /> Current</span>}
            <IconBtn t="Delete" danger onClick={async () => (await ask({ title: 'Delete term?', message: `${x.name} will be removed.`, confirmText: 'Delete', danger: true })) && del.mutate(x._id)}><Trash2 size={17} /></IconBtn>
          </li>
        ))}
        {list.length === 0 && <p className="text-sm text-faint">No terms yet.</p>}
      </ul>
    </Section>
  </>);
}

export function DataSection() {
  const qc = useQueryClient(), ask = useConfirm(), { data: me } = useMe();
  const [busy, setBusy] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState(''), [pw, setPw] = useState(false);
  const stamp = new Date().toISOString().slice(0, 10);
  const run = (id, fn) => async () => { setBusy(id); try { await fn(); toast.success('Download ready'); } catch (e) { toast.error(e.message); } setBusy(''); };
  const users = (type, pass) => api(`/data/export?${qs({ type: 'users', passwords: pass ? 1 : '' })}`);
  const att = () => api(`/data/export?${qs({ type: 'attendance', from: from && new Date(from + 'T00:00').toISOString(), to: to && new Date(to + 'T23:59:59').toISOString() })}`);
  const B = ({ id, icon: I = Download, children, fn }) => <button className="btn btn-ghost border border-sage/60 !py-2" disabled={!!busy} onClick={run(id, fn)}><I size={15} className={busy === id ? 'animate-pulse' : ''} /> {children}</button>;

  const importFile = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    let d; try { d = JSON.parse(await file.text()); } catch { return toast.error('That file is not valid JSON.'); }
    if (d?.app !== 'CampusCheck') return toast.error('This is not a CampusCheck export.');
    if (!(await ask({ title: 'Import data?', message: `${d.users?.length ?? 0} users and ${d.attendance?.length ?? 0} attendance records. Users with the same school ID are updated, new ones are created. Nothing is deleted.`, confirmText: 'Import' }))) return;
    setBusy('import');
    try {
      const r = await api('/data/import', { method: 'POST', body: d });
      toast.success(`Imported: ${r.usersCreated} new, ${r.usersUpdated} updated, ${r.attendanceAdded} attendance${r.usersSkipped ? `, ${r.usersSkipped} skipped` : ''}`);
      qc.invalidateQueries();
    } catch (er) { toast.error(er.message); }
    setBusy('');
  };

  return (
    <Section icon={Database} title="Data export and import" subtitle="Back up or move data between CampusCheck systems">
      <div className="space-y-6">
        <div><p className="mb-2 text-sm font-bold text-head">Users</p><div className="flex flex-wrap gap-2">
          <B id="u-json" fn={async () => downloadJson(await users(), `campuscheck-users-${stamp}.json`)}>JSON</B>
          <B id="u-csv" fn={async () => downloadCsv(flatUsers((await users()).users), USER_COLS, `campuscheck-users-${stamp}.csv`)}>CSV</B>
          <B id="u-pdf" fn={async () => downloadPdf('Users', flatUsers((await users()).users), USER_PDF_COLS, `campuscheck-users-${stamp}.pdf`)}>PDF</B></div></div>
        <div><p className="mb-2 text-sm font-bold text-head">Attendance</p>
          <div className="mb-3 flex flex-wrap items-center gap-3"><input type="date" aria-label="From" className="input !w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /><span className="text-sm text-faint">to</span><input type="date" aria-label="To" className="input !w-auto" value={to} onChange={(e) => setTo(e.target.value)} /><span className="text-xs text-faint">Leave empty for everything</span></div>
          <div className="flex flex-wrap gap-2">
            <B id="a-json" fn={async () => downloadJson(await att(), `campuscheck-attendance-${stamp}.json`)}>JSON</B>
            <B id="a-csv" fn={async () => downloadCsv(flatAtt((await att()).attendance), ATT_COLS, `campuscheck-attendance-${stamp}.csv`)}>CSV</B>
            <B id="a-pdf" fn={async () => downloadPdf('Attendance', flatAtt((await att()).attendance), ATT_COLS, `campuscheck-attendance-${stamp}.pdf`)}>PDF</B></div></div>
        <div><p className="mb-2 text-sm font-bold text-head">Full backup</p>
          <div className="flex flex-wrap items-center gap-3">
            <B id="backup" fn={async () => downloadJson(await api(`/data/export?${qs({ type: 'backup', passwords: pw ? 1 : '' })}`), `campuscheck-backup-${stamp}.json`)}>Download backup (JSON)</B>
            {me.role === 'superadmin' && <label className="flex items-center gap-2 text-sm text-sub"><input type="checkbox" checked={pw} onChange={(e) => setPw(e.target.checked)} /> Include password hashes</label>}</div>
          <p className="mt-2 text-xs text-faint">Users, attendance and terms. Passwords are left out unless the superadmin includes them.</p></div>
        <div><p className="mb-2 text-sm font-bold text-head">Import</p>
          <label className={`btn btn-primary cursor-pointer ${busy === 'import' ? 'opacity-60' : ''}`}><Upload size={16} /> {busy === 'import' ? 'Importing...' : 'Choose a CampusCheck JSON file'}<input type="file" accept="application/json,.json" hidden onChange={importFile} disabled={!!busy} /></label>
          <p className="mt-2 text-xs text-faint">Accepts files exported from CampusCheck. New users get a random password until an admin sets one.</p></div>
      </div>
    </Section>
  );
}

export function TestingSection() {
  const qc = useQueryClient(), { data: s } = useSettings();
  const m = useMutation({ mutationFn: (enabled) => api('/settings/test-mode', { method: 'PATCH', body: { enabled } }), onSuccess: (d) => { qc.setQueryData(['settings'], d); toast.success(d.testMode ? 'Testing mode on' : 'Testing mode off'); } });
  return (
    <Section icon={FlaskConical} title="Testing mode" subtitle={s?.testMode ? 'On: scan fields are visible' : 'Off'}>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-sub">When on, every RFID scan screen (tap station and ID Cards) shows a typing field so you can enter a card ID without a reader. Turn it off for normal use.</p>
        <Switch on={!!s?.testMode} onChange={(v) => m.mutate(v)} label="Testing mode" />
      </div>
    </Section>
  );
}

export function TapPasswordSection() {
  const qc = useQueryClient();
  const { data: st } = useQuery({ queryKey: ['tap', 'status'], queryFn: () => api('/attendance/tap/status'), staleTime: 0 });
  const [f, setF] = useState({ password: '', confirm: '' });
  const m = useMutation({
    mutationFn: () => api('/settings/tap-password', { method: 'PATCH', body: { password: f.password } }),
    onSuccess: () => { toast.success('Tap station password saved. Every station must unlock again.'); setF({ password: '', confirm: '' }); qc.invalidateQueries({ queryKey: ['tap'] }); },
  });
  const bad = f.confirm && f.confirm !== f.password;
  return (
    <Section icon={Lock} title="Tap station password" subtitle={st?.configured ? 'Password is set' : 'Not set: the tap station stays locked'}>
      <p className="mb-4 text-sm text-sub">The tap station asks for this password before it works, and only runs on a PC or laptop. Changing it locks every station until the new password is entered.</p>
      <form className="max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); if (!bad) m.mutate(); }}>
        <Field label={st?.configured ? 'New password' : 'Password'} hint="At least 6 characters."><PasswordInput required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></Field>
        <Field label="Confirm password"><PasswordInput required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" /></Field>
        <Msg>{bad ? 'Passwords do not match.' : m.error?.message}</Msg>
        <button className="btn btn-primary" disabled={m.isPending || !!bad}>{st?.configured ? 'Change password' : 'Set password'}</button>
      </form>
    </Section>
  );
}

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Eye, History, KeyRound, MessageSquareLock, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { api, fmt, useMe } from '../lib/api.js';
import { useInfiniteList } from '../lib/hooks.js';
import { WIDGETS, useWidgets } from '../lib/widgets.jsx';
import { disablePush, enablePush, pushActive, pushSupported, testNotification } from '../lib/push.js';
import { ThemeSwitch } from '../lib/theme.jsx';
import { Field, ListFooter, ListSkeleton, MediaImage, Msg, PasswordInput, Section, Switch } from './ui.jsx';

export function PreferencesSection({ admin }) {
  const { on, set, setAll, hidden } = useWidgets();
  return (
    <Section icon={Eye} title="Preferences" subtitle={admin ? 'Theme' : 'Theme and dashboard cards'}>
      <p className="mb-2 text-xs font-semibold text-sub">Theme</p>
      <ThemeSwitch />
      {!admin && (<>
        <div className="mb-1 mt-7 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-sub">Dashboard cards and charts</p>
          <button className="btn btn-ghost border border-sage/60 !py-2" onClick={() => setAll(hidden > 0)}>{hidden > 0 ? 'Show all' : 'Hide all'}</button>
        </div>
        <ul className="divide-y divide-sage/30">
          {Object.entries(WIDGETS).map(([id, w]) => (
            <li key={id} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="text-sm font-semibold">{w.title}</p><p className="truncate text-xs text-faint">{w.info}</p></div><Switch on={on(id)} onChange={(v) => set(id, v)} label={w.title} /></li>
          ))}
        </ul>
      </>)}
    </Section>
  );
}

export function NotificationsSection() {
  const { data: me } = useMe(), qc = useQueryClient();
  const push = useQuery({ queryKey: ['push'], queryFn: pushActive, staleTime: 0 });
  const toggle = useMutation({
    mutationFn: async (on) => (on ? enablePush() : disablePush()),
    onSuccess: (_, on) => { qc.invalidateQueries({ queryKey: ['push'] }); toast.success(on ? 'Phone notifications are on' : 'Phone notifications are off'); },
    onError: (e) => { qc.invalidateQueries({ queryKey: ['push'] }); toast.error(e.message); },
  });
  const app = useMutation({
    mutationFn: (v) => api('/auth/preferences', { method: 'PATCH', body: { notify: { app: v } } }),
    onMutate: (v) => qc.setQueryData(['me'], (o) => o && { ...o, preferences: { ...o.preferences, notify: { ...o.preferences?.notify, app: v } } }),
    onError: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
  const test = async () => { try { await testNotification(); } catch (e) { toast.error(e.message); } };
  const supported = pushSupported();
  const rows = [
    ['Push notifications', supported ? 'A notification on this device for new announcements, even when the app is closed.' : 'Not supported in this browser. On iPhone, add the app to your Home Screen first.', !!push.data, (v) => toggle.mutate(v), !supported || toggle.isPending],
    ['In-app alerts', 'Show a pop-up message when an announcement arrives while you are using the app.', me.preferences?.notify?.app !== false, (v) => app.mutate(v), false],
    ['Email notifications', 'Coming soon.', false, () => {}, true],
  ];
  return (
    <Section icon={Bell} title="Notifications" subtitle="How you want to be notified">
      <ul className="divide-y divide-sage/30">
        {rows.map(([t, d, v, fn, off]) => <li key={t} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="text-sm font-semibold">{t}</p><p className="text-xs text-faint">{d}</p></div><Switch on={v} onChange={fn} label={t} disabled={off} /></li>)}
      </ul>
      {push.data && <button className="btn btn-ghost mt-3 border border-sage/60 !py-2" onClick={test}><Bell size={15} /> Send a test notification</button>}
    </Section>
  );
}

export function PrivacySection() {
  const { data: me } = useMe(), qc = useQueryClient();
  const m = useMutation({
    mutationFn: (allowStudents) => api('/chat/settings', { method: 'PATCH', body: { allowStudents } }),
    onSuccess: (u) => { qc.setQueryData(['me'], u); toast.success(u.allowStudentMessages ? 'Students can message you' : 'Students can no longer message you'); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Section icon={MessageSquareLock} title="Messages privacy" subtitle="Who can start a chat with you">
      <div className="flex items-center justify-between gap-4">
        <div><p className="text-sm font-semibold">Allow messages from other students</p><p className="text-xs text-faint">When off, students see that you are not accepting their messages. Employees and admins can always message you. Group invitations still ask you first.</p></div>
        <Switch on={me.allowStudentMessages !== false} onChange={(v) => m.mutate(v)} label="Allow messages from students" disabled={m.isPending} />
      </div>
    </Section>
  );
}

export function SecuritySection() {
  const { data: me } = useMe();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const m = useMutation({
    mutationFn: () => api('/auth/password', { method: 'POST', body: f }),
    onSuccess: () => { toast.success('Password changed'); setF({ currentPassword: '', newPassword: '', confirm: '' }); },
  });
  const bad = f.confirm && f.confirm !== f.newPassword;
  return (
    <Section icon={KeyRound} title="Security" subtitle="Change your password">
      {me.role === 'superadmin' ? <p className="text-sm text-faint">The superadmin password is managed in the server environment settings.</p> : (
        <form className="max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); if (!bad) m.mutate(); }}>
          <Field label="Current password"><PasswordInput required value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} autoComplete="current-password" /></Field>
          <Field label="New password" hint="At least 8 characters."><PasswordInput required minLength={8} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><PasswordInput required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" /></Field>
          <Msg>{bad ? 'Passwords do not match.' : m.error?.message}</Msg>
          <button className="btn btn-primary" disabled={m.isPending || !!bad}>Update password</button>
        </form>
      )}
    </Section>
  );
}

function LogList() {
  const { items, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['logs'], '/auth/logs', {}, 10);
  if (isLoading) return <ListSkeleton rows={3} h="h-14" />;
  return (<>
    {items.length === 0 && <p className="text-sm text-faint">No sign-ins recorded yet.</p>}
    <ul className="space-y-2">
      {items.map((l) => (
        <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-page px-4 py-3">
          <div className="min-w-0"><p className="text-sm font-semibold">{l.device}</p><p className="text-xs text-faint">{l.location || 'Location unknown'} · {l.ip || 'no IP'}</p></div>
          <div className="text-right"><p className="text-xs tabular-nums text-sub">{fmt(l.createdAt)}</p><span className={`text-[11px] font-bold ${l.success ? 'text-fern' : 'text-red-600'}`}>{l.success ? 'Signed in' : 'Failed attempt'}</span></div>
        </li>
      ))}
    </ul>
    <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
  </>);
}
export const LogsSection = () => <Section icon={History} title="Sign-in activity" subtitle="Device and location of recent sign-ins"><LogList /></Section>;

const IOS_STEPS = [
  ['Open CampusCheck in Safari', 'It has to be Safari. Other browsers on iPhone cannot add apps to the Home Screen.'],
  ['Tap the Share button', 'The square with an arrow pointing up, at the bottom (or top) of the screen.'],
  ['Choose "Add to Home Screen"', 'Scroll down the list if you do not see it. This also creates the shortcut.'],
  ['Tap "Add"', 'The CampusCheck icon now appears on your Home Screen. Open it from there, like any app.'],
];
export function InstallSection() {
  return (
    <Section icon={Smartphone} title="Install the app" subtitle="Add CampusCheck to your phone">
      <p className="mb-1 text-sm font-bold text-head">iPhone and iPad</p>
      <p className="mb-4 text-xs text-faint">Installing is also required to get notifications on iPhone.</p>
      <ol className="grid gap-4 sm:grid-cols-2">
        {IOS_STEPS.map(([t, d], i) => (
          <li key={t} className="flex flex-col gap-3 rounded-2xl bg-page p-3">
            <MediaImage name={`ios-install-${i + 1}`} alt={`iPhone step ${i + 1}: ${t}`} className="aspect-[9/16] max-h-80 w-full" />
            <div className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-forest text-sm font-bold text-mist">{i + 1}</span><div><p className="text-sm font-semibold">{t}</p><p className="text-xs text-faint">{d}</p></div></div>
          </li>
        ))}
      </ol>
      <p className="mb-2 mt-7 text-sm font-bold text-head">Android</p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-page p-4">
        <div><p className="text-sm font-semibold">CampusCheck APK</p><p className="text-xs text-faint">A direct download for Android is on the way.</p></div>
        <button className="btn btn-primary" disabled>Coming soon</button>
      </div>
    </Section>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { GraduationCap, Briefcase, ArrowRight, Radio } from 'lucide-react';
import { api, isAdmin } from '../lib/api.js';
import { useSettings } from '../lib/hooks.js';
import { Field, Logo, MediaBg, Msg, PasswordInput } from '../components/ui.jsx';

export default function Auth({ mode }) {
  const isLogin = mode === 'login';
  const nav = useNavigate(), qc = useQueryClient();
  const { data: s } = useSettings();
  const [f, setF] = useState({ schoolId: '', fullName: '', password: '', role: 'student', email: '', level: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const m = useMutation({
    mutationFn: () => api(isLogin ? '/auth/login' : '/auth/register', { method: 'POST', body: f }),
    onSuccess: (me) => {
      if (isLogin) { qc.setQueryData(['me'], me); nav(isAdmin(me) ? '/admin' : '/app'); toast.success(`Welcome back, ${me.fullName.split(' ')[0]}!`); }
      else toast.success('Registered. Wait for an admin to verify your account.');
    },
  });

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* One media layer: full screen on mobile, left column on desktop */}
      <MediaBg name="login" className="inset-0 lg:right-auto lg:w-[52.4%]" />
      <div className="absolute inset-0 bg-ink/55 lg:right-auto lg:w-[52.4%] lg:bg-gradient-to-br lg:from-forest/70 lg:to-ink/70" />
      <div className="absolute inset-y-0 right-0 hidden w-[47.6%] bg-page lg:block" />

      <motion.aside initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.9 }} className="relative hidden flex-col justify-between p-12 text-mist lg:flex">
        <Logo light />
        <div className="max-w-md">
          <h1 className="font-display text-6xl font-bold leading-[1.02]">Tap in. Walk in. Be counted.</h1>
          <p className="mt-5 max-w-sm leading-relaxed text-sage">One card for every arrival and departure, kept accurately for students and staff alike.</p>
        </div>
        <Link to="/tap" className="flex w-fit items-center gap-2 text-sm text-sage hover:text-leaf"><Radio size={16} /> Open the tap station</Link>
      </motion.aside>

      <main className="relative grid place-items-center p-4 sm:p-6">
        <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="w-full max-w-sm space-y-4 rounded-[2rem] bg-page/92 p-6 shadow-2xl backdrop-blur-xl sm:p-8 lg:bg-transparent lg:p-0 lg:shadow-none">
          <Logo className="mb-6 lg:hidden" />
          <h2 className="font-display text-5xl font-bold text-head">{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <p className="pb-2 text-sm text-faint">{isLogin ? 'Sign in with your school ID.' : 'An admin will verify your school ID before you can sign in.'}</p>
          {!isLogin && (
            <div className="grid grid-cols-2 gap-2">
              {[['student', GraduationCap, 'Student'], ['employee', Briefcase, 'Employee']].map(([v, Icon, label]) => (
                <button type="button" key={v} onClick={() => setF({ ...f, role: v })}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${f.role === v ? 'border-forest bg-forest text-mist' : 'border-sage/60 bg-card text-sub hover:border-fern'}`}><Icon size={16} /> {label}</button>
              ))}
            </div>
          )}
          <Field label="School ID"><input className="input" value={f.schoolId} onChange={set('schoolId')} required autoComplete="username" /></Field>
          {!isLogin && <Field label="Full name"><input className="input" value={f.fullName} onChange={set('fullName')} required /></Field>}
          {!isLogin && f.role === 'student' && <Field label="Education level"><select className="input" required value={f.level} onChange={set('level')}><option value="" disabled>Select your level</option>{(s?.levels ?? []).map((l) => <option key={l}>{l}</option>)}</select></Field>}
          {!isLogin && <Field label="Email (optional)"><input className="input" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></Field>}
          <Field label="Password" hint={!isLogin ? 'At least 8 characters.' : undefined}>
            <PasswordInput value={f.password} onChange={set('password')} required minLength={isLogin ? 1 : 8} autoComplete={isLogin ? 'current-password' : 'new-password'} />
          </Field>
          <Msg>{m.error?.message}</Msg>
          {!isLogin && m.isSuccess && <Msg ok>Registered. Wait for an admin to verify your account.</Msg>}
          <button className="btn btn-primary w-full" disabled={m.isPending}>{isLogin ? 'Sign in' : 'Register'} <ArrowRight size={16} /></button>
          <p className="pt-2 text-center text-sm text-faint">
            {isLogin ? 'New here? ' : 'Already verified? '}
            <Link className="font-semibold text-head underline underline-offset-4" to={isLogin ? '/register' : '/login'}>{isLogin ? 'Register' : 'Sign in'}</Link>
          </p>
        </form>
      </main>
    </div>
  );
}

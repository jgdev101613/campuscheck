import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarX2, CreditCard, GraduationCap, LogIn, LogOut, ShieldAlert, Lock, Monitor } from 'lucide-react';
import { api, fmtClock } from '../lib/api.js';
import Scanner from '../components/Scanner.jsx';
import { Avatar, Logo, MediaBg, Msg, PasswordInput } from '../components/ui.jsx';

const SHOW_MS = 5000;
const longDate = (d) => new Date(d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

function TapStation({ onLocked }) {
  const [tap, setTap] = useState(null);
  const [now, setNow] = useState(new Date());
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: () => api('/settings'), staleTime: 60_000, refetchInterval: 5 * 60_000 });

  const m = useMutation({
    mutationFn: (rfid) => api('/attendance/tap', { method: 'POST', body: { rfid } }),
    onSuccess: (d) => setTap({ ...d, key: `${Date.now()}-${Math.random()}` }),
    onError: (e) => (e.data?.code === 'LOCKED' ? onLocked() : setTap({ error: e.message, ...e.data, key: `${Date.now()}-${Math.random()}` })),
  });

  // A new tap changes `tap`, which restarts this timer, so the previous pop-up never delays the new one.
  useEffect(() => {
    if (!tap) return;
    const t = setTimeout(() => setTap(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [tap]);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);

  const isIn = tap?.type === 'in', expired = tap?.code === 'SEMESTER';

  return (
    <div className="relative min-h-screen overflow-hidden bg-ink text-white">
      <MediaBg name="tap" className="inset-0" />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/60 to-ink/90" />

      <header className="relative flex flex-wrap items-center justify-between gap-3 p-6 sm:p-10">
        <Logo light />
        <div className="flex flex-wrap items-center gap-3">
          {(settings?.current?.quarter || settings?.current?.semester) && <span className="flex items-center gap-2 rounded-full bg-white/10 px-5 py-2 text-base font-semibold text-leaf ring-1 ring-white/20 backdrop-blur"><GraduationCap size={20} /> {[settings.current.quarter, settings.current.semester].filter(Boolean).join(' · ')}</span>}
          <button onClick={async () => { await api('/attendance/tap/lock', { method: 'POST' }).catch(() => {}); onLocked(); }} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-mist ring-1 ring-white/20 backdrop-blur hover:bg-white/20"><Lock size={16} /> Lock</button>
        </div>
      </header>

      <main className="relative mx-auto flex min-h-[calc(100vh-130px)] max-w-4xl flex-col items-center justify-center px-6 pb-16 text-center">
        <p className="font-display text-6xl font-semibold tabular-nums leading-none drop-shadow-lg sm:text-8xl lg:text-9xl">{fmtClock(now)}</p>
        <p className="mt-4 text-xl font-medium text-mist sm:text-2xl">{longDate(now)}</p>
        <div className="mt-14 flex items-center gap-5 rounded-full border border-white/25 bg-ink/80 py-4 pl-4 pr-9 shadow-2xl backdrop-blur-xl">
          <motion.span animate={{ boxShadow: ['0 0 0 0 #b6e36b77', '0 0 0 20px #b6e36b00'] }} transition={{ repeat: Infinity, duration: 1.8 }} className="grid size-16 place-items-center rounded-full bg-leaf text-ink"><CreditCard size={30} /></motion.span>
          <span className="text-left"><span className="block text-2xl font-bold sm:text-3xl">Tap your ID</span><span className="block text-base text-sage sm:text-lg">Place it on the reader to time in or out</span></span>
        </div>
        <div className="mt-6 w-full"><Scanner dark onScan={(id) => m.mutate(id)} /></div>
      </main>

      <AnimatePresence>
        {tap && (
          <motion.div key={tap.key} className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
            <div className="absolute inset-0 bg-ink/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.92, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97 }} transition={{ type: 'spring', damping: 22, stiffness: 280 }}
              className="relative w-full max-w-4xl overflow-hidden rounded-[2.5rem] bg-page text-body shadow-2xl md:grid md:grid-cols-[21rem_1fr]">
              {tap.error && !tap.fullName ? (
                <div className="col-span-2 flex flex-col items-center p-12 text-center">
                  <span className="grid size-28 place-items-center rounded-full bg-red-100 text-red-700"><ShieldAlert size={56} /></span>
                  <h2 className="mt-6 font-display text-5xl font-bold text-red-800">ID not recognized</h2>
                  <p className="mt-3 text-xl text-red-700/90">{tap.error}</p>
                </div>
              ) : (<>
                <div className={`grid place-items-center p-8 sm:p-10 ${expired ? 'bg-amber-700' : isIn ? 'bg-moss' : 'bg-forest'}`}>
                  <div className="rounded-full bg-page p-2 shadow-xl"><Avatar src={tap.image} name={tap.fullName} size={224} /></div>
                </div>
                <div className="flex flex-col justify-center p-8 text-center sm:p-12 md:text-left">
                  {expired ? (
                    <span className="inline-flex w-fit items-center gap-3 self-center rounded-full bg-amber-100 px-6 py-3 text-xl font-bold text-amber-900 md:self-start"><CalendarX2 size={24} /> ID needs renewal</span>
                  ) : (
                    <span className={`inline-flex w-fit items-center gap-3 self-center rounded-full px-7 py-3 text-2xl font-extrabold uppercase tracking-wide md:self-start ${isIn ? 'bg-leaf text-ink' : 'bg-forest text-mist'}`}>
                      {isIn ? <LogIn size={26} /> : <LogOut size={26} />} Time {tap.type}
                    </span>
                  )}
                  <h2 className="mt-6 font-display text-5xl font-bold leading-[1.05] text-head sm:text-6xl">{tap.fullName}</h2>
                  {tap.department && <p className="mt-4 inline-flex w-fit items-center gap-2 self-center rounded-xl bg-soft px-4 py-2 text-xl font-semibold text-sub md:self-start"><GraduationCap size={22} /> {tap.department}</p>}
                  {expired ? <p className="mt-6 text-xl leading-snug text-amber-900">{tap.error}</p> : (
                    <div className="mt-8 border-t border-sage/60 pt-6">
                      <p className="font-display text-6xl font-bold tabular-nums text-sub sm:text-7xl">{fmtClock(tap.timestamp)}</p>
                      <p className="mt-2 text-xl font-medium text-faint">{longDate(tap.timestamp)}</p>
                    </div>
                  )}
                </div>
              </>)}
              <motion.div className={`absolute bottom-0 left-0 h-2 ${tap.error ? (expired ? 'bg-amber-600' : 'bg-red-500') : 'bg-fern'}`} initial={{ width: '100%' }} animate={{ width: 0 }} transition={{ duration: SHOW_MS / 1000, ease: 'linear' }} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// The tap station only runs on a PC or laptop screen (vertical is fine), never a phone or tablet
const bigScreen = () => {
  const s = Math.min(screen.width, screen.height), l = Math.max(screen.width, screen.height);
  return !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && matchMedia('(any-pointer: fine)').matches && s >= 700 && l >= 1000;
};
function Gate({ icon: I, title, children }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-ink p-4 text-white">
      <MediaBg name="tap" className="inset-0" /><div className="absolute inset-0 bg-ink/80" />
      <div className="relative w-full max-w-md rounded-3xl border border-white/20 bg-ink/80 p-6 text-center shadow-2xl backdrop-blur-xl sm:p-8">
        <Logo light className="mb-6 justify-center" />
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-leaf text-ink"><I size={28} /></span>
        <h1 className="mt-5 font-display text-4xl font-bold">{title}</h1>{children}
      </div>
    </div>
  );
}

export default function Tap() {
  const qc = useQueryClient();
  const { data: st, isLoading } = useQuery({ queryKey: ['tap', 'status'], queryFn: () => api('/attendance/tap/status'), staleTime: 0 });
  const [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['tap', 'status'] });
  const unlock = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/attendance/tap/unlock', { method: 'POST', body: { password: pw } }); setPw(''); await refresh(); } catch (er) { setErr(er.message); }
    setBusy(false);
  };
  if (isLoading) return <div className="grid min-h-screen place-items-center bg-ink text-sage">Loading…</div>;
  if (!bigScreen() || st?.deviceOk === false) return <Gate icon={Monitor} title="PC or laptop only"><p className="mt-3 text-sage">The tap station only works on a PC or laptop screen, not on phones or tablets. Open this page on the station computer.</p></Gate>;
  if (!st?.configured) return <Gate icon={Lock} title="Tap station is locked"><p className="mt-3 text-sage">The superadmin needs to set the tap station password in Settings before it can be used.</p></Gate>;
  if (!st.unlocked) return (
    <Gate icon={Lock} title="Enter the station password">
      <form onSubmit={unlock} className="mt-5 space-y-3 text-left">
        <PasswordInput autoFocus required value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Station password" autoComplete="off" />
        <Msg>{err}</Msg>
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Checking…' : 'Unlock tap station'}</button>
      </form>
    </Gate>
  );
  return <TapStation onLocked={refresh} />;
}

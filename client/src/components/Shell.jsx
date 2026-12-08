import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, LogOut, Settings, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { api, isAdmin, useMe } from '../lib/api.js';
import { applyTheme } from '../lib/theme.jsx';
import { useRealtime, useUnread } from '../lib/announce.js';
import { useChatSocket, useChatUnread } from '../lib/chat.js';
import { Avatar, Logo } from './ui.jsx';

function UserPopover({ me, open, onClose, className }) {
  const nav = useNavigate(), qc = useQueryClient();
  const base = isAdmin(me) ? '/admin' : '/app';
  const go = (p) => { onClose(); nav(base + p); };
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); qc.clear(); nav('/login'); toast.success('Signed out. See you soon!'); };
  const Item = ({ icon: I, label, to }) => <button onClick={() => go(to)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-sub hover:bg-soft"><I size={17} /> {label}</button>;
  return (
    <AnimatePresence>
      {open && (<>
        <div className="fixed inset-0 z-40" onClick={onClose} />
        <motion.div initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
          className={`absolute z-50 w-64 rounded-2xl bg-page p-3 text-body shadow-2xl ring-1 ring-sage/40 ${className}`}>
          <div className="flex items-center gap-3 p-1">
            <Avatar src={me.image} name={me.fullName} size={44} />
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{me.fullName}</p><p className="truncate text-xs text-faint">{me.email || `ID ${me.schoolId}`}</p>
              {me.role === 'superadmin' && <span className="mt-0.5 inline-block rounded-full bg-leaf/70 px-2 py-0.5 text-[10px] font-bold text-ink">SUPERADMIN</span>}</div>
          </div>
          <div className="my-2 border-t border-sage/30 pt-2"><Item icon={UserRound} label="My profile" to="/profile" /><Item icon={Settings} label="Settings" to="/settings" /></div>
          <button onClick={logout} className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-2.5 text-sm font-semibold text-mist hover:bg-moss"><LogOut size={16} /> Log out</button>
        </motion.div>
      </>)}
    </AnimatePresence>
  );
}

export default function Shell({ items }) {
  const { data: me } = useMe();
  const loc = useLocation();
  const unread = useUnread();
  useRealtime(me);
  const chatOn = me.role !== 'superadmin';
  useChatSocket(me, chatOn);
  const chatUnread = useChatUnread(chatOn);
  useEffect(() => { const t = me.preferences?.theme; if (t && t !== (document.documentElement.classList.contains('dark') ? 'dark' : 'light')) applyTheme(t); }, [me.preferences?.theme]); // eslint-disable-line
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const spring = { type: 'spring', damping: 28, stiffness: 340 };
  const badge = (it) => { const n = it.to.endsWith('announcements') ? unread : it.to.endsWith('messages') ? chatUnread : 0; return n > 0 ? <span className="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4 text-white">{n > 99 ? '99+' : n}</span> : null; };

  return (
    <div className="min-h-screen overflow-x-clip lg:flex">
      <motion.aside animate={{ width: collapsed ? 88 : 256 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="sticky top-0 z-30 hidden h-screen shrink-0 flex-col bg-forest p-4 lg:flex">
        <button onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3.5 top-10 z-40 grid size-7 place-items-center rounded-full bg-leaf text-ink shadow-lg ring-4 ring-page transition hover:scale-110">
          {collapsed ? <ChevronRight size={15} strokeWidth={3} /> : <ChevronLeft size={15} strokeWidth={3} />}
        </button>
        <div className={`mb-8 flex ${collapsed ? 'justify-center' : 'px-1'}`}><Logo light className={collapsed ? '[&>span:last-child]:hidden' : ''} /></div>
        <nav className="flex flex-col gap-1.5">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} title={it.label}
              className={({ isActive }) => `relative flex items-center rounded-full text-sm font-semibold transition ${collapsed ? 'mx-auto size-12 justify-center' : 'gap-3 px-4 py-3'} ${isActive ? 'text-ink' : 'text-sage hover:text-mist'}`}>
              {({ isActive }) => (<>
                {isActive && <motion.span layoutId="pill-d" className="absolute inset-0 rounded-full bg-leaf" transition={spring} />}
                <span className="relative"><it.icon size={20} className="shrink-0" />{badge(it)}</span>
                {!collapsed && <span className="relative whitespace-nowrap">{it.label}</span>}
              </>)}
            </NavLink>
          ))}
        </nav>
        <div className="relative mt-auto">
          <button onClick={() => setMenu(!menu)} className={`flex w-full items-center rounded-2xl p-2 text-left hover:bg-white/5 ${collapsed ? 'justify-center' : 'gap-3'}`}>
            <Avatar src={me.image} name={me.fullName} size={40} />
            {!collapsed && <span className="min-w-0"><span className="block truncate text-sm font-semibold text-mist">{me.fullName}</span><span className="block text-xs capitalize text-sage">{me.role}</span></span>}
          </button>
          <UserPopover me={me} open={menu} onClose={() => setMenu(false)} className="bottom-full left-0 mb-2" />
        </div>
      </motion.aside>

      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
        <div className="pointer-events-auto relative flex w-full max-w-md items-center justify-between rounded-full bg-forest/95 py-2 pl-4 pr-2 shadow-xl shadow-ink/20 backdrop-blur">
          <Logo light small />
          <button onClick={() => setMenu(!menu)} aria-label="Account"><Avatar src={me.image} name={me.fullName} size={38} /></button>
          <UserPopover me={me} open={menu} onClose={() => setMenu(false)} className="right-0 top-full mt-2" />
        </div>
      </header>

      <main className="min-w-0 flex-1 px-4 pb-32 pt-24 lg:p-10">
        <motion.div key={loc.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: 'easeOut' }}><Outlet /></motion.div>
      </main>

      <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="pointer-events-auto flex w-full max-w-sm items-center gap-1 rounded-full bg-forest/95 p-1.5 shadow-xl shadow-ink/25 backdrop-blur">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} aria-label={it.label}
              className={({ isActive }) => `relative flex min-w-0 items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold transition-colors duration-300 flex-[1_1_0%] ${isActive ? 'text-ink' : 'text-sage'}`}>
              {({ isActive }) => (<>
                {isActive && <motion.span layoutId="pill-m" className="absolute inset-0 rounded-full bg-leaf" transition={spring} />}
                <span className="relative"><it.icon size={20} className="shrink-0" />{badge(it)}</span>
              </>)}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LayoutDashboard, CalendarDays, UserRound, Settings as Cog, Users, Clock, Megaphone, ScanLine, MessageCircle } from 'lucide-react';
import { isAdmin, useMe } from './lib/api.js';
import Shell from './components/Shell.jsx';
import { Skeleton, TopBar } from './components/ui.jsx';
import Auth from './pages/Auth.jsx';
import Tap from './pages/Tap.jsx';
import Dashboard from './pages/user/Dashboard.jsx';
import MyAttendance from './pages/user/Attendance.jsx';
import Profile from './pages/user/Profile.jsx';
import Settings from './pages/Settings.jsx';
import Announcements from './pages/Announcements.jsx';
import Messages from './pages/Messages.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import UserDetail from './pages/admin/UserDetail.jsx';
import IdCards from './pages/admin/IdCards.jsx';
import AdminAttendance from './pages/admin/Attendance.jsx';

const USER_NAV = [
  { to: '/app', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/app/attendance', icon: CalendarDays, label: 'Attendance' },
  { to: '/app/announcements', icon: Megaphone, label: 'News' },
  { to: '/app/messages', icon: MessageCircle, label: 'Messages' },
  { to: '/app/profile', icon: UserRound, label: 'Profile' },
  { to: '/app/settings', icon: Cog, label: 'Settings' },
];
const ADMIN_NAV = [
  { to: '/admin', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/admin/attendance', icon: CalendarDays, label: 'My Attendance' },
  { to: '/admin/people', icon: Users, label: 'People' },
  { to: '/admin/records', icon: Clock, label: 'Records' },
  { to: '/admin/cards', icon: ScanLine, label: 'ID Cards' },
  { to: '/admin/announcements', icon: Megaphone, label: 'News' },
  { to: '/admin/messages', icon: MessageCircle, label: 'Messages' },
  { to: '/admin/settings', icon: Cog, label: 'Settings' },
];
// The superadmin has no ID card or attendance of their own
const SUPER_NAV = ADMIN_NAV.filter((i) => !['/admin', '/admin/attendance'].includes(i.to));
const home = (me) => (me.role === 'superadmin' ? '/admin/people' : isAdmin(me) ? '/admin' : '/app');

function Protected({ admin, nav }) {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <div className="mx-auto max-w-3xl space-y-3 p-8 pt-28"><Skeleton className="h-12 w-1/2" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  if (!me) return <Navigate to="/login" replace />;
  if (!!admin !== isAdmin(me)) return <Navigate to={home(me)} replace />;
  return <Shell items={admin && me.role === 'superadmin' ? SUPER_NAV : nav} />;
}

// Superadmin has no personal attendance pages
function OwnOnly({ children }) {
  const { data: me } = useMe();
  return me?.role === 'superadmin' ? <Navigate to="/admin/people" replace /> : children;
}

function Home() {
  const { data: me, isLoading } = useMe();
  if (isLoading) return null;
  const loc = useLocation();
  const base = !me ? '/login' : home(me);
  return <Navigate to={me && loc.pathname === '/announcements' ? `${isAdmin(me) ? '/admin' : '/app'}/announcements` : base} replace />;
}

export default function App() {
  return (
    <>
      <TopBar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/tap" element={<Tap />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/register" element={<Auth mode="register" />} />
        <Route path="/app" element={<Protected nav={USER_NAV} />}>
          <Route index element={<Dashboard />} />
          <Route path="attendance" element={<MyAttendance />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="messages" element={<Messages />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="/admin" element={<Protected admin nav={ADMIN_NAV} />}>
          <Route index element={<OwnOnly><Dashboard /></OwnOnly>} />
          <Route path="attendance" element={<OwnOnly><MyAttendance /></OwnOnly>} />
          <Route path="people" element={<AdminUsers />} />
          <Route path="people/:id" element={<UserDetail />} />
          <Route path="records" element={<AdminAttendance />} />
          <Route path="cards" element={<IdCards />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="messages" element={<Messages />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="/announcements" element={<Home />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

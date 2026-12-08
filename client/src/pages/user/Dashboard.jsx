import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarCheck, CalendarX2, Clock3, LogIn, LogOut, Sunrise, Timer } from 'lucide-react';
import { currentOf } from '../../lib/academic.js';
import { api, dayKey, dayStats, fmtDay, fmtTime, groupByDay, hoursToClock, qs, useMe } from '../../lib/api.js';
import Calendar from '../../components/Calendar.jsx';
import { Empty, Page } from '../../components/ui.jsx';
import { WIDGETS, WidgetActions, useWidgets } from '../../lib/widgets.jsx';
import { useTheme } from '../../lib/theme.jsx';


export default function Dashboard() {
  const { data: me } = useMe();
  const { on, hidden } = useWidgets();
  const { dark } = useTheme();
  const C = dark ? { bar: '#8fd9a8', line: '#b6e36b', grid: '#1d4130', axis: '#7fb597', tipBg: '#10271c', tipText: '#e3eee7' } : { bar: '#1f5e45', line: '#1f5e45', grid: '#e7f0ea', axis: '#3f8a64', tipBg: '#fff', tipText: '#06130e' };
  const tip = { borderRadius: 12, border: '1px solid #a9c7b3', fontSize: 12, background: C.tipBg, color: C.tipText };
  const { data: sys } = useQuery({ queryKey: ['settings'], queryFn: () => api('/settings') });
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [sel, setSel] = useState(dayKey(new Date()));

  const monthQ = useQuery({
    queryKey: ['mine', 'month', cursor.toISOString()],
    queryFn: () => api('/attendance/mine?' + qs({ from: cursor.toISOString(), to: new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59).toISOString(), limit: 500 })),
  });
  const recentQ = useQuery({
    queryKey: ['mine', 'recent'],
    queryFn: () => { const f = new Date(); f.setDate(f.getDate() - 13); f.setHours(0, 0, 0, 0); return api('/attendance/mine?' + qs({ from: f.toISOString(), limit: 500 })); },
  });

  const month = useMemo(() => groupByDay(monthQ.data?.items ?? []), [monthQ.data]);
  const mStats = useMemo(() => {
    const all = [...month.values()].map(dayStats);
    const arr = all.filter((d) => d.arrival != null);
    return { days: all.filter((d) => d.present).length, hours: all.reduce((s, d) => s + d.hours, 0), avg: arr.length ? arr.reduce((s, d) => s + d.arrival, 0) / arr.length : null };
  }, [month]);

  const chart = useMemo(() => {
    const g = groupByDay(recentQ.data?.items ?? []);
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (13 - i));
      const s = dayStats(g.get(dayKey(d)));
      return { day: d.toLocaleDateString([], { month: 'short', day: 'numeric' }), hours: +s.hours.toFixed(2), arrival: s.arrival };
    });
  }, [recentQ.data]);

  const latest = recentQ.data?.items?.[0];
  const status = latest ? (latest.type === 'in' ? 'On campus' : 'Signed out') : 'No taps yet';
  const dayRecs = month.get(sel) ?? [];
  const cards = [
    ['days', CalendarCheck, mStats.days, 'this month'],
    ['hours', Timer, mStats.hours.toFixed(1), 'this month'],
    ['avg', Sunrise, mStats.avg == null ? '--' : hoursToClock(mStats.avg), 'this month'],
    ['status', Clock3, status, latest ? `since ${fmtTime(latest.timestamp)}` : ''],
  ].filter(([id]) => on(id));
  const showCharts = on('hoursChart') || on('arrivalChart');
  const nothing = cards.length === 0 && !on('calendar') && !showCharts;
  const cur = sys ? currentOf(me, sys) : '';
  const needsRenewal = cur && me.semester !== cur;

  return (
    <Page>
      {needsRenewal && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-100 p-4 text-amber-900">
          <CalendarX2 className="mt-0.5 shrink-0" size={20} />
          <p className="text-sm"><b>Your ID is not active for {cur}.</b> Taps will not work until you visit the Admin or MIS office to renew it.</p>
        </div>
      )}
      {nothing && <Empty>Everything is hidden. Turn cards and charts back on in Settings, under Preferences.</Empty>}
      {cards.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map(([id, I, v, sub]) => (
            <div key={id} className="relative rounded-3xl bg-forest p-5 text-mist">
              <WidgetActions id={id} dark className="absolute right-3 top-3" />
              <I size={18} className="text-leaf" />
              <p className="mt-3 break-words font-display text-2xl font-bold leading-tight sm:text-3xl">{v}</p>
              <p className="mt-1 text-xs font-semibold leading-snug text-mist">{WIDGETS[id].title}</p>
              {sub && <p className="text-[11px] leading-snug text-sage">{sub}</p>}
            </div>
          ))}
        </div>
      )}

      {on('calendar') && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_20rem]">
          <Calendar cursor={cursor} onMonth={setCursor} days={new Set(month.keys())} selected={sel} onSelect={setSel} actions={<WidgetActions id="calendar" />} />
          <section className="rounded-3xl border border-sage/40 bg-card p-5">
            <h3 className="font-display text-2xl font-bold text-head">{fmtDay(sel)}</h3>
            {dayRecs.length === 0 ? <div className="mt-3"><Empty>No taps on this day.</Empty></div> : (
              <ul className="mt-3 space-y-2">
                {dayRecs.map((r) => (
                  <li key={r._id} className="flex items-center gap-3 rounded-2xl bg-page p-3">
                    <span className={`grid size-10 place-items-center rounded-xl ${r.type === 'in' ? 'bg-leaf/60 text-ink' : 'bg-forest text-mist'}`}>{r.type === 'in' ? <LogIn size={17} /> : <LogOut size={17} />}</span>
                    <span className="text-sm font-semibold">Time {r.type}</span>
                    <span className="ml-auto font-semibold tabular-nums text-sub">{fmtTime(r.timestamp)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {showCharts && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {on('hoursChart') && (
            <section className="rounded-3xl border border-sage/40 bg-card p-5">
              <div className="flex items-start justify-between"><div><h3 className="font-display text-2xl font-bold text-head">Hours on campus</h3><p className="mb-3 text-xs text-faint">Last 14 days</p></div><WidgetActions id="hoursChart" /></div>
              <div className="h-52"><ResponsiveContainer><BarChart data={chart}>
                <CartesianGrid vertical={false} stroke={C.grid} /><XAxis dataKey="day" tick={{ fontSize: 10, fill: C.axis }} tickLine={false} axisLine={false} interval={1} />
                <YAxis tick={{ fontSize: 10, fill: C.axis }} tickLine={false} axisLine={false} width={28} />
                <Tooltip contentStyle={tip} cursor={{ fill: C.grid }} formatter={(v) => [`${v} h`, 'Hours']} />
                <Bar dataKey="hours" fill={C.bar} radius={[6, 6, 0, 0]} />
              </BarChart></ResponsiveContainer></div>
            </section>
          )}
          {on('arrivalChart') && (
            <section className="rounded-3xl border border-sage/40 bg-card p-5">
              <div className="flex items-start justify-between"><div><h3 className="font-display text-2xl font-bold text-head">Arrival time</h3><p className="mb-3 text-xs text-faint">First time in each day, last 14 days</p></div><WidgetActions id="arrivalChart" /></div>
              <div className="h-52"><ResponsiveContainer><AreaChart data={chart}>
                <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.line} stopOpacity={0.45} /><stop offset="100%" stopColor={C.line} stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke={C.grid} /><XAxis dataKey="day" tick={{ fontSize: 10, fill: C.axis }} tickLine={false} axisLine={false} interval={1} />
                <YAxis domain={['dataMin - 1', 'dataMax + 1']} tickFormatter={(v) => `${Math.round(v)}h`} tick={{ fontSize: 10, fill: C.axis }} tickLine={false} axisLine={false} width={32} />
                <Tooltip contentStyle={tip} formatter={(v) => [hoursToClock(v), 'Time in']} />
                <Area type="monotone" dataKey="arrival" connectNulls stroke={C.line} strokeWidth={2.5} fill="url(#g)" />
              </AreaChart></ResponsiveContainer></div>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Clock3, LogIn, LogOut, RefreshCw, Timer } from 'lucide-react';
import { useInfiniteList } from '../../lib/hooks.js';
import { dayKey, dayStats, fmtTime, groupByDay } from '../../lib/api.js';
import { Chips, Empty, ListFooter, ListSkeleton, Page } from '../../components/ui.jsx';
import { ClearFilters, DateFilter, dateParams } from '../../components/Filters.jsx';

const Chip = ({ icon: I, label, value }) => (
  <div className="flex items-center gap-2 rounded-xl bg-soft px-3 py-2"><I size={15} className="text-faint" /><div className="leading-tight"><p className="text-[10px] font-semibold uppercase tracking-wide text-faint">{label}</p><p className="text-sm font-bold tabular-nums text-head">{value}</p></div></div>
);

export default function MyAttendance() {
  const [type, setType] = useState(''), [mode, setMode] = useState('all'), [d1, setD1] = useState(''), [d2, setD2] = useState('');
  const params = { type, ...dateParams(mode, d1, d2) };
  // 10 records per load, cached for 5 minutes. Refetches only when stale, on refresh, or when filters change.
  const { items, isLoading, isFetching, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel, total, refetch, dataUpdatedAt } = useInfiniteList(['mine', 'list'], '/attendance/mine', params, 10);
  const groups = useMemo(() => [...groupByDay(items).entries()].reverse(), [items]);
  const clear = () => { setType(''); setMode('all'); setD1(''); setD2(''); };
  const today = dayKey(new Date());

  return (
    <Page title="Attendance" action={
      <button onClick={() => refetch()} className="btn btn-ghost border border-sage/60" title={dataUpdatedAt ? `Updated ${fmtTime(dataUpdatedAt)}` : ''}>
        <RefreshCw size={16} className={isFetching && !isFetchingNextPage ? 'animate-spin' : ''} /> Refresh</button>}>
      <div className="mb-6 space-y-3 rounded-3xl border border-sage/40 bg-card p-4 sm:p-5">
        <Chips value={type} onChange={setType} options={[['', 'All taps'], ['in', 'Time in'], ['out', 'Time out']]} />
        <DateFilter mode={mode} setMode={setMode} d1={d1} setD1={setD1} d2={d2} setD2={setD2} />
        <div className="flex items-center gap-3"><span className="text-sm text-faint">{total} {total === 1 ? 'record' : 'records'}</span><ClearFilters show={type || mode !== 'all'} onClick={clear} /></div>
      </div>

      {isLoading && <ListSkeleton rows={3} h="h-40" />}
      {!isLoading && items.length === 0 && <Empty>{type || mode !== 'all' ? 'No records match these filters.' : 'No records yet. Tap your ID at the station to log your first time in.'}</Empty>}

      <div className="space-y-4">
        {groups.map(([day, recs], gi) => {
          const st = dayStats(recs), d = new Date(day + 'T00:00'), isToday = day === today;
          const firstIn = recs.find((r) => r.type === 'in'), lastOut = [...recs].reverse().find((r) => r.type === 'out');
          return (
            <motion.section key={day} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(gi, 6) * 0.04 }} className="overflow-hidden rounded-3xl border border-sage/40 bg-card sm:grid sm:grid-cols-[8rem_1fr]">
              <div className={`flex items-center gap-3 p-4 sm:flex-col sm:justify-center sm:gap-0 sm:p-5 sm:text-center ${isToday ? 'bg-leaf text-ink' : 'bg-forest text-mist'}`}>
                <p className="font-display text-5xl font-bold leading-none">{d.getDate()}</p>
                <div><p className="text-sm font-bold uppercase tracking-wider sm:mt-2">{d.toLocaleDateString([], { weekday: 'short' })}</p><p className={`text-xs ${isToday ? 'text-ink/70' : 'text-sage'}`}>{isToday ? 'Today' : d.toLocaleDateString([], { month: 'short', year: 'numeric' })}</p></div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap gap-2">
                  <Chip icon={LogIn} label="First in" value={firstIn ? fmtTime(firstIn.timestamp) : '--'} />
                  <Chip icon={LogOut} label="Last out" value={lastOut ? fmtTime(lastOut.timestamp) : '--'} />
                  <Chip icon={Timer} label="On campus" value={st.hours ? `${st.hours.toFixed(1)} h` : '--'} />
                  <Chip icon={Clock3} label="Taps" value={recs.length} />
                </div>
                <ol className="relative ml-2 space-y-3 border-l-2 border-sage/50 pl-5">
                  {recs.map((r) => (
                    <li key={r._id} className="relative flex items-center justify-between gap-3">
                      <span className={`absolute -left-[1.65rem] grid size-5 place-items-center rounded-full ring-4 ring-card ${r.type === 'in' ? 'bg-leaf text-ink' : 'bg-forest text-mist'}`}>{r.type === 'in' ? <LogIn size={10} strokeWidth={3} /> : <LogOut size={10} strokeWidth={3} />}</span>
                      <span className="text-sm font-semibold">Time {r.type}</span>
                      <span className="text-base font-bold tabular-nums text-sub">{fmtTime(r.timestamp)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </motion.section>
          );
        })}
      </div>
      <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
    </Page>
  );
}

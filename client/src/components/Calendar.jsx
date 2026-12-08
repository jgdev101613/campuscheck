import { ChevronLeft, ChevronRight, LogIn } from 'lucide-react';
import { dayKey } from '../lib/api.js';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function Calendar({ cursor, onMonth, days, selected, onSelect, actions }) {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const blanks = new Date(y, m, 1).getDay(), count = new Date(y, m + 1, 0).getDate();
  const today = dayKey(new Date());
  return (
    <div className="rounded-3xl border border-sage/40 bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select aria-label="Month" className="input !w-auto !py-1.5 !pl-3 !pr-9 !text-sm font-semibold" value={m} onChange={(e) => onMonth(new Date(y, +e.target.value, 1))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{new Date(2000, i, 1).toLocaleDateString([], { month: 'long' })}</option>)}
          </select>
          <select aria-label="Year" className="input !w-auto !py-1.5 !pl-3 !pr-9 !text-sm font-semibold" value={y} onChange={(e) => onMonth(new Date(+e.target.value, m, 1))}>
            {Array.from({ length: 9 }, (_, i) => new Date().getFullYear() - 6 + i).map((yy) => <option key={yy}>{yy}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-1">
          {actions}
          <button aria-label="Previous month" onClick={() => onMonth(new Date(y, m - 1, 1))} className="rounded-full p-2 text-sub hover:bg-soft"><ChevronLeft size={18} /></button>
          <button aria-label="Next month" onClick={() => onMonth(new Date(y, m + 1, 1))} className="rounded-full p-2 text-sub hover:bg-soft"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {DOW.map((d, i) => <span key={i} className="pb-1 text-xs font-semibold text-faint">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={'b' + i} />)}
        {Array.from({ length: count }, (_, i) => {
          const key = dayKey(new Date(y, m, i + 1)), has = days.has(key), on = key === selected;
          return (
            <button key={key} onClick={() => onSelect(key)} aria-label={key} aria-pressed={on}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-2xl text-sm font-semibold transition
                ${on ? 'bg-forest text-mist' : 'text-body hover:bg-soft'} ${key === today && !on ? 'ring-2 ring-fern/60' : ''}`}>
              {i + 1}
              {has && <LogIn size={12} strokeWidth={3} className={`mt-0.5 ${on ? 'text-leaf' : 'text-faint'}`} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

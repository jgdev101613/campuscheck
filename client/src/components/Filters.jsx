import { FilterX } from 'lucide-react';
import { Chips } from './ui.jsx';

export const dateParams = (mode, d1, d2) => {
  if (mode === 'day' && d1) return { from: new Date(d1 + 'T00:00').toISOString(), to: new Date(d1 + 'T23:59:59.999').toISOString() };
  if (mode === 'range' && (d1 || d2)) return { from: d1 && new Date(d1 + 'T00:00').toISOString(), to: d2 && new Date(d2 + 'T23:59:59.999').toISOString() };
  return {};
};

export function DateFilter({ mode, setMode, d1, setD1, d2, setD2 }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Chips value={mode} onChange={setMode} options={[['all', 'Any date'], ['day', 'Single date'], ['range', 'Date range']]} />
      {mode !== 'all' && <input type="date" aria-label={mode === 'day' ? 'Date' : 'From'} className="input !w-auto" value={d1} max={mode === 'range' && d2 ? d2 : undefined} onChange={(e) => setD1(e.target.value)} />}
      {mode === 'range' && <><span className="text-sm text-faint">to</span><input type="date" aria-label="To" className="input !w-auto" value={d2} min={d1 || undefined} onChange={(e) => setD2(e.target.value)} /></>}
    </div>
  );
}

export const ClearFilters = ({ show, onClick }) => show ? (
  <button onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50"><FilterX size={15} /> Clear filters</button>
) : null;

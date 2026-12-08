import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { EyeOff, Info } from 'lucide-react';
import { api, useMe } from './api.js';
import { Modal } from '../components/ui.jsx';

export const WIDGETS = {
  days: { title: 'Days present', info: 'How many different days this month you tapped in at least once. It follows the month shown on the calendar, so use the arrows to look at other months.' },
  hours: { title: 'Hours on campus', info: 'Your total time on campus this month. Each time in is paired with the next time out. A time in with no time out is not counted until you tap out.' },
  avg: { title: 'Average time in', info: 'The average of your first time in on each day this month. It shows how early or late you usually arrive.' },
  status: { title: 'Right now', info: 'Your latest tap. On campus means your last tap was a time in. Signed out means it was a time out.' },
  calendar: { title: 'Attendance calendar', info: 'Every day you tapped in is marked with a small icon. Select a date to see all your taps for that day beside or below the calendar. Use the arrows to change month.' },
  hoursChart: { title: 'Hours on campus chart', info: 'One bar per day for the last 14 days showing how long you stayed. Hover or tap a bar for the exact hours. Days with no bar had no completed time in and time out.' },
  arrivalChart: { title: 'Arrival time chart', info: 'The time of your first time in each day over the last 14 days. A flat line means a steady routine. Gaps are days you did not tap in.' },
};

export function useWidgets() {
  const { data: me } = useMe(), qc = useQueryClient();
  const m = useMutation({
    mutationFn: (widgets) => api('/auth/preferences', { method: 'PATCH', body: { widgets } }),
    onMutate: (w) => qc.setQueryData(['me'], (o) => o && { ...o, preferences: { ...o.preferences, widgets: { ...o.preferences?.widgets, ...w } } }),
    onError: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
  const on = (id) => me?.preferences?.widgets?.[id] !== false;
  return {
    on, set: (id, v) => m.mutate({ [id]: v }),
    setAll: (v) => m.mutate(Object.fromEntries(Object.keys(WIDGETS).map((k) => [k, v]))),
    hidden: Object.keys(WIDGETS).filter((k) => !on(k)).length,
  };
}

// Info + hide buttons that sit on a card or chart
export function WidgetActions({ id, dark, className = '' }) {
  const { set } = useWidgets();
  const [open, setOpen] = useState(false);
  const w = WIDGETS[id];
  const c = `rounded-full p-1.5 transition ${dark ? 'text-sage hover:bg-white/10 hover:text-mist' : 'text-faint hover:bg-soft'}`;
  return (
    <>
      <div className={`flex gap-0.5 ${className}`}>
        <button className={c} title="What is this?" aria-label={`About ${w.title}`} onClick={() => setOpen(true)}><Info size={16} /></button>
        <button className={c} title="Hide" aria-label={`Hide ${w.title}`} onClick={() => set(id, false)}><EyeOff size={16} /></button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={w.title}>
        <p className="leading-relaxed text-sub">{w.info}</p>
        <p className="mt-4 text-xs text-faint">You can hide or show cards anytime in Settings, under Preferences.</p>
      </Modal>
    </>
  );
}

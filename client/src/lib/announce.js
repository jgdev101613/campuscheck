import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, isAdmin } from './api.js';

export const useUnread = () => useQuery({ queryKey: ['ann', 'count'], queryFn: () => api('/announcements/unread-count'), select: (d) => d.count }).data ?? 0;

// Live updates over Server-Sent Events. Shows a toast for new announcements and refreshes lists instantly.
export function useRealtime(me) {
  const qc = useQueryClient(), nav = useNavigate();
  const ref = useRef(me); ref.current = me;
  useEffect(() => {
    const es = new EventSource('/api/announcements/stream');
    const refresh = () => qc.invalidateQueries({ queryKey: ['ann'] });
    es.addEventListener('new', (e) => {
      const d = JSON.parse(e.data); refresh();
      const m = ref.current;
      if (d.by !== String(m._id) && m.preferences?.notify?.app !== false)
        toast('New announcement', { description: d.title, duration: 8000, action: { label: 'View', onClick: () => nav(`${isAdmin(m) ? '/admin' : '/app'}/announcements`) } });
    });
    ['update', 'delete', 'react'].forEach((t) => es.addEventListener(t, refresh));
    return () => es.close();
  }, [me._id]); // eslint-disable-line
}

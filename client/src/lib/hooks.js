import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api, qs, CARD_LEN } from './api.js';

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

// Infinite scroll: loads 20 rows at a time as the sentinel scrolls into view
export function useInfiniteList(key, path, params = {}, pageSize = 20) {
  const q = useInfiniteQuery({
    queryKey: [...key, params],
    queryFn: ({ pageParam }) => api(`${path}?${qs({ ...params, page: pageParam, limit: pageSize })}`),
    placeholderData: keepPreviousData,
    initialPageParam: 1,
    getNextPageParam: (l) => (l.hasMore ? l.page + 1 : undefined),
  });
  const sentinel = useRef(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage(); }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [], total: q.data?.pages[0]?.total ?? 0, sentinel };
}

// Invisible RFID reader: listens for the fast keystrokes the USB reader sends. No input field, so the ID never shows.
export function useReader(onScan, enabled = true) {
  const cb = useRef(onScan); cb.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    let buf = '', timer;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') { if (buf.length >= 4) cb.current(buf); buf = ''; return; }
      if (e.key.length !== 1) return;
      buf += e.key;
      clearTimeout(timer); timer = setTimeout(() => (buf = ''), 1000);
      if (buf.length >= CARD_LEN) { cb.current(buf.slice(0, CARD_LEN)); buf = ''; }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(timer); };
  }, [enabled]);
}

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api('/settings'), staleTime: 60_000 });

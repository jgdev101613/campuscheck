import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCheck, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, fmt, isAdmin, useMe } from '../lib/api.js';
import { useInfiniteList } from '../lib/hooks.js';
import { useConfirm } from '../components/Confirm.jsx';
import { REACTIONS, ReactionBar, Summary } from '../components/Reactions.jsx';
import { Chips, Empty, Field, IconBtn, ListFooter, ListSkeleton, Modal, Msg, Page } from '../components/ui.jsx';

export default function Announcements() {
  const { data: me } = useMe(), admin = isAdmin(me), qc = useQueryClient(), ask = useConfirm();
  const [tab, setTab] = useState('0'); // 0 = unread (default), 1 = read
  const [edit, setEdit] = useState(null), [open, setOpen] = useState(null);
  const { items, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['ann', 'list'], '/announcements', { read: tab }, 10);
  const { data: count } = useQuery({ queryKey: ['ann', 'count'], queryFn: () => api('/announcements/unread-count'), select: (d) => d.count });
  const refresh = () => qc.invalidateQueries({ queryKey: ['ann'] });

  const read = useMutation({ meta: { silent: true }, mutationFn: (id) => api(`/announcements/${id}/read`, { method: 'POST' }), onSuccess: (a) => { setOpen((o) => (o?._id === a._id ? a : o)); refresh(); } });
  const react = useMutation({ meta: { silent: true }, mutationFn: ({ id, type }) => api(`/announcements/${id}/react`, { method: 'POST', body: { type } }), onSuccess: (a) => { setOpen((o) => (o?._id === a._id ? a : o)); refresh(); } });
  const del = useMutation({ meta: { silent: true }, mutationFn: (id) => api('/announcements/' + id, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Announcement deleted'); } });

  const show = (a) => { setOpen(a); if (!a.read) read.mutate(a._id); };
  const live = open && (items.find((x) => x._id === open._id) || open); // keeps reactions live while the big view is open
  const onReact = (a) => (type) => react.mutate({ id: a._id, type });

  return (
    <Page title="Announcements" action={admin && <button className="btn btn-primary" onClick={() => setEdit({ title: '', body: '' })}><Plus size={16} /> New announcement</button>}>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Chips value={tab} onChange={setTab} options={[['0', `Unread${count ? ` (${count})` : ''}`], ['1', 'Read']]} />
        <span className="flex items-center gap-1.5 text-xs text-faint"><span className="size-2 animate-pulse rounded-full bg-leaf" /> Live</span>
      </div>
      {isLoading && <ListSkeleton rows={3} h="h-36" />}
      {!isLoading && items.length === 0 && <Empty>{tab === '0' ? <span className="inline-flex items-center gap-2"><CheckCheck size={18} /> You're all caught up.</span> : 'Nothing has been read yet.'}</Empty>}
      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {items.map((a) => (
            <motion.article key={a._id} layout exit={{ opacity: 0, x: 60, height: 0, marginTop: 0 }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
              onClick={() => show(a)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && show(a)}
              className="cursor-pointer overflow-hidden rounded-3xl border border-sage/40 bg-card p-4 transition hover:border-fern hover:shadow-md sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-forest text-leaf"><Megaphone size={20} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="break-words font-display text-2xl font-bold leading-tight text-head">{a.title}</h2>{!a.read && <span className="rounded-full bg-leaf px-2 py-0.5 text-[10px] font-bold text-ink">NEW</span>}</div>
                  <p className="text-xs text-faint">{a.author} · {fmt(a.createdAt)}</p>
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-relaxed">{a.body}</p>
                </div>
                {admin && <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}><IconBtn t="Edit" onClick={() => setEdit(a)}><Pencil size={17} /></IconBtn>
                  <IconBtn t="Delete" danger onClick={async () => (await ask({ title: 'Delete announcement?', message: `"${a.title}" will disappear for everyone.`, confirmText: 'Delete', danger: true })) && del.mutate(a._id)}><Trash2 size={17} /></IconBtn></div>}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><ReactionBar a={a} onReact={onReact(a)} /><Summary a={a} /></div>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
      <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />

      <Modal open={!!open} onClose={() => setOpen(null)} title={live?.title} wide>
        {live && (<>
          <p className="text-xs text-faint">{live.author} · {fmt(live.createdAt)}</p>
          <p className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{live.body}</p>
          <div className="mt-6 border-t border-sage/30 pt-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {live.total === 0 ? <span className="text-sm text-faint">No reactions yet.</span> : REACTIONS.filter(([k]) => live.counts[k] > 0).map(([k, e]) => <motion.span key={k + live.counts[k]} initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="rounded-full bg-soft px-3 py-1 text-sm font-semibold">{e} {live.counts[k]}</motion.span>)}
            </div>
            <ReactionBar a={live} onReact={onReact(live)} />
          </div>
        </>)}
      </Modal>
      <Form rec={edit} onClose={() => setEdit(null)} onSaved={refresh} />
    </Page>
  );
}

function Form({ rec, onClose, onSaved }) {
  const isNew = rec && !rec._id;
  const [f, setF] = useState({ title: '', body: '' });
  useEffect(() => { if (rec) setF({ title: rec.title, body: rec.body }); }, [rec]);
  const m = useMutation({
    meta: { silent: true },
    mutationFn: () => (isNew ? api('/announcements', { method: 'POST', body: f }) : api('/announcements/' + rec._id, { method: 'PATCH', body: f })),
    onSuccess: () => { onSaved(); onClose(); toast.success(isNew ? 'Announcement sent to everyone' : 'Announcement updated'); },
  });
  return (
    <Modal open={!!rec} onClose={onClose} title={isNew ? 'New announcement' : 'Edit announcement'} wide>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label="Title"><input className="input" required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Message" hint="Everyone sees it instantly, and gets a phone notification if they turned that on."><textarea className="input min-h-36" required maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <Msg>{m.error?.message}</Msg>
        <button className="btn btn-primary w-full" disabled={m.isPending}>{isNew ? 'Send to everyone' : 'Save changes'}</button>
      </form>
    </Modal>
  );
}

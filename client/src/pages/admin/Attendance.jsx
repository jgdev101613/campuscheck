import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, fmt, toLocalInput } from '../../lib/api.js';
import { useDebounced, useInfiniteList } from '../../lib/hooks.js';
import { Chips, Empty, Field, IconBtn, ListFooter, Modal, Msg, Page } from '../../components/ui.jsx';
import { toast } from 'sonner';
import { useConfirm } from '../../components/Confirm.jsx';
import { ClearFilters, DateFilter, dateParams } from '../../components/Filters.jsx';

export default function AdminAttendance() {
  const qc = useQueryClient(), ask = useConfirm();
  const [type, setType] = useState(''), [q, setQ] = useState(''), [mode, setMode] = useState('all'), [d1, setD1] = useState(''), [d2, setD2] = useState('');
  const [edit, setEdit] = useState(null);
  const params = { type, q: useDebounced(q), ...dateParams(mode, d1, d2) };
  const { items, total, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['att', 'list'], '/attendance', params, 15);
  const refresh = () => qc.invalidateQueries({ queryKey: ['att'] });
  const del = useMutation({ mutationFn: (id) => api('/attendance/' + id, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Record deleted'); }, onError: (e) => toast.error(e.message) });
  const clear = () => { setType(''); setQ(''); setMode('all'); setD1(''); setD2(''); };

  return (
    <Page title="Attendance" action={<button className="btn btn-primary" onClick={() => setEdit({ type: 'in', timestamp: new Date() })}><Plus size={16} /> Add record</button>}>
      <div className="mb-4 space-y-3">
        <Chips value={type} onChange={setType} options={[['', 'All'], ['in', 'Time in'], ['out', 'Time out']]} />
        <div className="relative max-w-md"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input !pl-10" placeholder="Search name or school ID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <DateFilter mode={mode} setMode={setMode} d1={d1} setD1={setD1} d2={d2} setD2={setD2} />
        <div className="flex items-center gap-3"><span className="text-xs text-faint">{total} records</span><ClearFilters show={type || q || mode !== 'all'} onClick={clear} /></div>
      </div>
      <div className="space-y-2">
        {!isLoading && items.length === 0 && <Empty>No records match these filters.</Empty>}
        {items.map((l) => (
          <div key={l._id} className="flex items-center gap-4 rounded-2xl border border-sage/40 bg-card px-4 py-3">
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{l.user?.fullName || 'Deleted user'}</p><p className="truncate text-xs text-faint">{l.user?.schoolId}{l.user?.rfid && <span className="font-mono"> · Card {l.user.rfid}</span>}</p></div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${l.type === 'in' ? 'bg-leaf/60 text-ink' : 'bg-forest text-mist'}`}>Time {l.type}</span>
            <span className="hidden text-sm tabular-nums text-sub sm:block">{fmt(l.timestamp)}</span>
            <IconBtn t="Edit" onClick={() => setEdit(l)}><Pencil size={17} /></IconBtn>
            <IconBtn t="Delete" danger onClick={async () => (await ask({ title: 'Delete record?', message: `${l.user?.fullName || 'This'} time ${l.type} on ${fmt(l.timestamp)} will be removed.`, confirmText: 'Delete', danger: true })) && del.mutate(l._id)}><Trash2 size={17} /></IconBtn>
          </div>
        ))}
      </div>
      <ListFooter loading={isLoading || isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
      <AttForm rec={edit} onClose={() => setEdit(null)} onSaved={refresh} />
    </Page>
  );
}

function AttForm({ rec, onClose, onSaved }) {
  const isNew = rec && !rec._id;
  const [f, setF] = useState({});
  useEffect(() => { if (rec) setF({ schoolId: '', type: rec.type, timestamp: toLocalInput(rec.timestamp) }); }, [rec]);
  const m = useMutation({
    mutationFn: () => {
      const body = { type: f.type, timestamp: new Date(f.timestamp).toISOString() };
      return isNew ? api('/attendance', { method: 'POST', body: { ...body, schoolId: f.schoolId } }) : api('/attendance/' + rec._id, { method: 'PATCH', body });
    },
    onSuccess: () => { onSaved(); onClose(); toast.success(isNew ? 'Record added' : 'Record updated'); },
  });
  return (
    <Modal open={!!rec} onClose={onClose} title={isNew ? 'Add record' : 'Edit record'}>
      <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="space-y-4">
        {isNew && <Field label="School ID"><input className="input" required value={f.schoolId || ''} onChange={(e) => setF({ ...f, schoolId: e.target.value })} /></Field>}
        <Field label="Type"><select className="input" value={f.type || 'in'} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="in">Time in</option><option value="out">Time out</option></select></Field>
        <Field label="Date and time"><input className="input" type="datetime-local" required value={f.timestamp || ''} onChange={(e) => setF({ ...f, timestamp: e.target.value })} /></Field>
        <Msg>{m.error?.message}</Msg>
        <button className="btn btn-primary w-full" disabled={m.isPending}>Save changes</button>
      </form>
    </Modal>
  );
}

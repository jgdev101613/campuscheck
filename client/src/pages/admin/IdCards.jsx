import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { BadgeCheck, CreditCard, RefreshCw, ScanSearch, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, useMe } from '../../lib/api.js';
import { useDebounced, useInfiniteList, useSettings } from '../../lib/hooks.js';
import { currentOf, isStale, systemName, systemOf } from '../../lib/academic.js';
import { Avatar, Chips, Empty, ListFooter, ListSkeleton, Modal, Msg, Page } from '../../components/ui.jsx';
import { ClearFilters } from '../../components/Filters.jsx';
import Scanner from '../../components/Scanner.jsx';
import UserFields, { cleanUser } from '../../components/UserFields.jsx';
import { badge } from './Users.jsx';
import { useQueryClient } from '@tanstack/react-query';

const Row = ({ k, v, mono }) => <div className="min-w-0"><dt className="text-xs font-semibold text-faint">{k}</dt><dd className={`mt-0.5 break-words text-sm font-medium ${mono ? 'font-mono' : ''}`}>{v || <span className="font-normal text-sage">Not set</span>}</dd></div>;

export default function IdCards() {
  const { data: me } = useMe(), { data: s } = useSettings(), qc = useQueryClient();
  const sup = me.role === 'superadmin';
  const [mode, setMode] = useState('register');
  const [picked, setPicked] = useState(null);   // step 1: person chosen
  const [scan, setScan] = useState(null);       // step 2 result: { rfid, user }
  const [found, setFound] = useState(null);     // lookup result
  const stage = scan ? 'form' : picked ? 'tap' : null;
  const reset = () => { setPicked(null); setScan(null); };
  const done = () => { reset(); qc.invalidateQueries({ queryKey: ['users'] }); };

  const lookup = async (rfid) => { try { setFound(await api('/users/by-card/' + encodeURIComponent(rfid))); } catch (e) { toast.error(e.message); } };

  return (
    <Page title="ID Cards">
      <Chips value={mode} onChange={(m) => { setMode(m); reset(); }} options={[['register', 'Register ID'], ['renew', 'Renew ID'], ['lookup', 'Whose ID is this?']]} />
      {mode === 'lookup' ? (
        <section className="mt-6 flex flex-col items-center rounded-3xl bg-forest p-6 text-center text-mist sm:p-10">
          <motion.div className="grid size-28 place-items-center rounded-full bg-leaf text-ink" animate={{ boxShadow: ['0 0 0 0 #b6e36b66', '0 0 0 26px #b6e36b00'] }} transition={{ repeat: Infinity, duration: 1.8 }}><ScanSearch size={44} /></motion.div>
          <p className="mt-5 font-display text-3xl font-bold">Tap any ID to see who it belongs to</p>
          <p className="mt-1 max-w-md text-sm text-sage">All of the person's information appears right after the tap.</p>
          <div className="mt-5 w-full"><Scanner dark enabled={!found} onScan={lookup} /></div>
        </section>
      ) : <Picker mode={mode} sup={sup} onPick={setPicked} />}

      <TapModal open={stage === 'tap'} mode={mode} user={picked} onClose={reset} onScanned={(rfid, user) => setScan({ rfid, user })} />
      <CardModal key={scan?.rfid} open={stage === 'form'} mode={mode} data={scan} sys={s} onClose={reset} onDone={done} />
      <Modal open={!!found} onClose={() => setFound(null)} title="This ID belongs to" wide>{found && <Lookup u={found} s={s} />}</Modal>
    </Page>
  );
}

/* Step 1: choose the person, with search and filters */
function Picker({ mode, sup, onPick }) {
  const { data: s } = useSettings();
  const [q, setQ] = useState(''), [role, setRole] = useState(''), [level, setLevel] = useState(''), [card, setCard] = useState(mode === 'renew' ? 'has' : ''), [sem, setSem] = useState('');
  const params = { status: 'verified', role, level, card, sem, notAdmin: sup ? '' : '1', q: useDebounced(q) };
  const { items, total, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinel } = useInfiniteList(['users', 'pick'], '/users', params, 12);
  const clear = () => { setQ(''); setRole(''); setLevel(''); setCard(mode === 'renew' ? 'has' : ''); setSem(''); };
  return (
    <section className="mt-6 rounded-3xl border border-sage/40 bg-card p-4 sm:p-6">
      <h2 className="font-display text-3xl font-bold text-head">Pick the person</h2>
      <p className="mb-4 text-sm text-faint">{mode === 'register' ? 'Choose who the card is for. You will tap the card next.' : 'Choose who is renewing. You will tap their card next.'}</p>
      <div className="space-y-3">
        <Chips value={role} onChange={setRole} options={[['', 'All'], ['student', 'Students'], ['employee', 'Employees'], ...(sup ? [['admin', 'Admins']] : [])]} />
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-52 flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-10" placeholder="Search name or school ID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input !w-auto" aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">Any level</option>{(s?.levels ?? []).map((l) => <option key={l}>{l}</option>)}</select>
          <select className="input !w-auto" aria-label="Card" value={card} onChange={(e) => setCard(e.target.value)}><option value="">Any card</option><option value="has">Has card</option><option value="none">No card</option></select>
          <select className="input !w-auto" aria-label="Term" value={sem} onChange={(e) => setSem(e.target.value)}><option value="">Any term</option><option value="current">Current term</option><option value="expired">Needs renewal</option></select>
        </div>
        <div className="flex items-center gap-3"><span className="text-xs text-faint">{total} {total === 1 ? 'person' : 'people'}</span><ClearFilters show={q || role || level || sem || card !== (mode === 'renew' ? 'has' : '')} onClick={clear} /></div>
      </div>
      {isLoading && <div className="mt-4"><ListSkeleton rows={4} h="h-16" /></div>}
      {!isLoading && items.length === 0 && <div className="mt-4"><Empty>No verified users match these filters.</Empty></div>}
      <ul className="mt-4 space-y-2">
        {items.map((u) => (
          <li key={u._id}><button onClick={() => onPick(u)} className="flex w-full items-center gap-3 rounded-2xl border border-sage/40 p-3 text-left transition hover:border-fern hover:bg-soft">
            <Avatar src={u.image} size={44} />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{u.fullName}</span><span className="block truncate text-xs capitalize text-faint">{u.role} · {u.schoolId}{u.level && ` · ${u.level}`}</span>{u.rfid && <span className="block truncate font-mono text-[11px] text-sub">Card {u.rfid}</span>}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.rfid ? 'bg-soft text-sub' : 'bg-amber-100 text-amber-800'}`}>{u.rfid ? 'Has card' : 'No card'}</span>
          </button></li>
        ))}
      </ul>
      <ListFooter loading={isFetchingNextPage} hasNext={hasNextPage} onMore={fetchNextPage} sentinel={sentinel} count={items.length} />
    </section>
  );
}

/* Step 2: tap the card */
function TapModal({ open, mode, user, onClose, onScanned }) {
  const [err, setErr] = useState('');
  useEffect(() => { setErr(''); }, [user]);
  const onScan = async (rfid) => {
    setErr('');
    const owner = await api('/users/by-card/' + encodeURIComponent(rfid)).catch(() => null);
    if (mode === 'renew' && !owner) return setErr('This card is not registered to anyone.');
    if (mode === 'renew' && owner._id !== user._id) return setErr(`This card belongs to ${owner.fullName}, not ${user.fullName}.`);
    if (mode === 'register' && owner && owner._id !== user._id) return setErr(`This card already belongs to ${owner.fullName}.`);
    onScanned(rfid, owner && owner._id === user._id ? owner : user);
  };
  return (
    <Modal open={open} onClose={onClose} title={mode === 'renew' ? 'Tap the ID to renew' : 'Tap the ID to register'}>
      {user && (
        <div className="text-center">
          <div className="mx-auto w-fit"><Avatar src={user.image} size={72} /></div>
          <p className="mt-3 break-words font-semibold">{user.fullName}</p><p className="text-xs text-faint">{user.schoolId}</p>
          <motion.div className="mx-auto my-6 grid size-24 place-items-center rounded-full bg-soft text-head" animate={{ boxShadow: ['0 0 0 0 #3f8a6455', '0 0 0 24px #3f8a6400'] }} transition={{ repeat: Infinity, duration: 1.6 }}>{mode === 'renew' ? <RefreshCw size={38} /> : <CreditCard size={40} />}</motion.div>
          <p className="text-sm font-semibold text-sub">Waiting for the card…</p>
          <div className="mt-3"><Msg>{err}</Msg></div>
          <div className="mt-3"><Scanner enabled={open} onScan={onScan} /></div>
        </div>
      )}
    </Modal>
  );
}

/* Step 3: the information, editable, then confirm */
function CardModal({ open, mode, data, sys, onClose, onDone }) {
  const [f, setF] = useState({});
  useEffect(() => { if (data) setF({ ...data.user, password: '', birthdate: data.user.birthdate?.slice(0, 10) || '' }); }, [data]);
  const user = data?.user, renew = mode === 'renew';
  const cur = user && sys ? currentOf(user, sys) : '', already = renew && user && !!cur && user.semester === cur;
  const m = useMutation({
    mutationFn: async () => {
      const body = cleanUser(f); delete body.password;
      await api('/users/' + user._id, { method: 'PATCH', body });
      return api(`/users/${user._id}/${renew ? 'renew' : 'rfid'}`, { method: 'POST', body: { rfid: data.rfid } });
    },
    onSuccess: (r) => { toast.success(renew ? (r.already ? 'Already renewed. Changes saved.' : 'ID renewed') : 'ID registered'); onDone(); },
  });
  return (
    <Modal open={open} onClose={onClose} title={renew ? 'Renew ID' : 'Register ID'} wide>
      {user && (
        <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="max-h-[75dvh] space-y-4 overflow-y-auto pr-1">
          <p className="flex flex-wrap items-center gap-x-3 rounded-2xl bg-soft p-3 text-sm font-semibold text-sub"><CreditCard size={16} /> Card ID <span className="font-mono text-head">{data.rfid}</span></p>
          {renew && (already
            ? <p className="flex items-center gap-2 rounded-2xl bg-amber-100 p-4 text-sm font-semibold text-amber-900"><BadgeCheck size={18} /> Already renewed for {cur}.</p>
            : <p className="rounded-2xl bg-soft p-4 text-sm font-semibold text-sub">{cur ? `Will be renewed for ${cur}.` : 'No current term is set for this academic system. Set it in Settings first.'}</p>)}
          {!renew && <p className="rounded-2xl bg-soft p-4 text-sm font-semibold text-sub">This card will be linked to {user.fullName}{cur ? ` for ${cur}` : ''}. You can update their details first.</p>}
          <UserFields f={f} setF={setF} withPassword={false} />
          <Msg>{m.error?.message}</Msg>
          <button className="btn btn-primary w-full" disabled={m.isPending || (renew && !cur && user.role !== 'admin')}>{renew ? (already ? 'Save changes' : 'Renew ID') : 'Register ID'}</button>
        </form>
      )}
    </Modal>
  );
}

/* Lookup: everything about the owner of a card (read only) */
function Lookup({ u, s }) {
  const sys = s && systemOf(u, s), cur = s && currentOf(u, s), stale = s && isStale(u, s);
  return (
    <div className="max-h-[75dvh] overflow-y-auto pr-1">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-forest p-4 text-mist">
        <Avatar src={u.image} name={u.fullName} size={80} />
        <div className="min-w-0 flex-1"><p className="break-words font-display text-3xl font-bold leading-tight">{u.fullName}</p>
          <div className="mt-2 flex flex-wrap gap-2"><span className="rounded-full bg-white/10 px-3 py-0.5 text-xs font-semibold capitalize">{u.role}</span><span className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${badge[u.status]}`}>{u.status}</span>{stale && <span className="rounded-full bg-red-100 px-3 py-0.5 text-xs font-semibold text-red-800">Needs renewal</span>}</div></div>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Row k="Card ID" v={u.rfid} mono /><Row k="School ID" v={u.schoolId} />
        <Row k="Education level" v={u.level} /><Row k="Department / Section" v={u.department} />
        {sys && <Row k={`${systemName(sys)} term`} v={u.semester} />}{sys && <Row k="Current term" v={cur} />}
        <Row k="Email" v={u.email} /><Row k="Phone" v={u.phone} />
        <Row k="Birthdate" v={u.birthdate && new Date(u.birthdate).toLocaleDateString([], { dateStyle: 'long' })} /><Row k="Address" v={u.address} />
        <Row k="Guardian" v={u.guardianName} /><Row k="Guardian phone" v={u.guardianPhone} /><Row k="Mother" v={u.motherName} /><Row k="Father" v={u.fatherName} />
      </dl>
      <Link to={`/admin/people/${u._id}`} className="btn btn-primary mt-5 w-full">Open full profile</Link>
    </div>
  );
}

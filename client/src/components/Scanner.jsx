import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { CARD_LEN } from '../lib/api.js';
import { useReader, useSettings } from '../lib/hooks.js';

// Invisible by default (the card ID is never shown). In testing mode (set by the superadmin) a typing field appears instead.
export default function Scanner({ onScan, enabled = true, dark = false }) {
  const { data: s } = useSettings();
  const test = !!s?.testMode;
  useReader(onScan, enabled && !test);
  const [v, setV] = useState('');
  if (!test) return null;
  const submit = (val) => { if (val.trim()) { onScan(val.trim()); setV(''); } };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(v); }} className={`mx-auto w-full max-w-sm rounded-2xl p-3 text-left ${dark ? 'border border-white/25 bg-ink/80 text-white backdrop-blur' : 'bg-soft'}`}>
      <span className={`mb-1.5 flex items-center gap-1.5 text-xs font-semibold ${dark ? 'text-leaf' : 'text-sub'}`}><FlaskConical size={14} /> Testing mode: type the card ID</span>
      <input autoFocus className="input !bg-card font-mono tracking-widest" value={v} placeholder="Card ID, then Enter" onChange={(e) => (e.target.value.length >= CARD_LEN ? submit(e.target.value.slice(0, CARD_LEN)) : setV(e.target.value))} />
    </form>
  );
}

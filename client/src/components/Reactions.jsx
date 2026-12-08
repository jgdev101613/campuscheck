import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ThumbsUp } from 'lucide-react';

export const REACTIONS = [['like', '👍', 'Like'], ['love', '❤️', 'Love'], ['haha', '😂', 'Haha'], ['wow', '😮', 'Wow'], ['sad', '😢', 'Sad'], ['angry', '😡', 'Angry']];
const emoji = (k) => REACTIONS.find((r) => r[0] === k)?.[1];

export const Summary = ({ a }) => {
  const top = REACTIONS.filter(([k]) => a.counts[k] > 0).sort((x, y) => a.counts[y[0]] - a.counts[x[0]]).slice(0, 3);
  if (!a.total) return <span className="text-xs text-faint">Be the first to react</span>;
  return <span className="flex items-center gap-1.5 text-xs font-semibold text-sub"><span className="flex -space-x-1">{top.map(([k, e]) => <span key={k} className="grid size-5 place-items-center rounded-full bg-card text-xs ring-2 ring-card">{e}</span>)}</span>{a.total}</span>;
};

// Facebook-style reactions: tap to like, hover (mouse) or long-press (touch) for the emoji picker
export function ReactionBar({ a, onReact }) {
  const [open, setOpen] = useState(false), [burst, setBurst] = useState(null);
  const t = useRef(), long = useRef(false);
  const mine = a.mine, cur = REACTIONS.find((r) => r[0] === mine);
  const choose = (k) => { setOpen(false); const next = mine === k ? null : k; onReact(next); if (next) setBurst({ k, id: Math.random() }); };
  const later = (fn, ms) => { clearTimeout(t.current); t.current = setTimeout(fn, ms); };
  return (
    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}
      onPointerEnter={(e) => e.pointerType === 'mouse' && later(() => setOpen(true), 250)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && later(() => setOpen(false), 350)}>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 10, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.9 }}
            className="absolute bottom-full left-0 z-30 mb-2 flex gap-0.5 rounded-full bg-card p-1.5 shadow-2xl ring-1 ring-sage/50"
            onPointerEnter={() => clearTimeout(t.current)}>
            {REACTIONS.map(([k, e, l], i) => (
              <motion.button key={k} title={l} aria-label={l} onClick={() => choose(k)}
                initial={{ opacity: 0, y: 16, scale: 0.4 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: i * 0.04, type: 'spring', stiffness: 520, damping: 18 }}
                whileHover={{ scale: 1.5, y: -10 }} whileTap={{ scale: 0.9 }} className="p-1 text-2xl leading-none sm:text-[1.7rem]">{e}</motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {burst && <motion.span key={burst.id} className="pointer-events-none absolute -top-2 left-3 text-3xl" initial={{ opacity: 1, y: 0, scale: 0.6 }} animate={{ opacity: 0, y: -70, scale: 1.7, rotate: [0, -12, 12, 0] }} transition={{ duration: 0.9, ease: 'easeOut' }} onAnimationComplete={() => setBurst(null)}>{emoji(burst.k)}</motion.span>}
      </AnimatePresence>
      <button
        onPointerDown={(e) => { long.current = false; if (e.pointerType !== 'mouse') later(() => { long.current = true; setOpen(true); }, 420); }}
        onPointerUp={() => clearTimeout(t.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => { if (long.current) { long.current = false; return; } choose(mine || 'like'); }}
        className={`flex select-none items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition active:scale-95 ${mine ? 'bg-leaf/70 text-ink' : 'bg-soft text-sub hover:bg-sage/30'}`}>
        {cur ? <motion.span key={mine} initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }} className="text-lg leading-none">{cur[1]}</motion.span> : <ThumbsUp size={16} />}
        {cur ? cur[2] : 'React'}
      </button>
    </div>
  );
}

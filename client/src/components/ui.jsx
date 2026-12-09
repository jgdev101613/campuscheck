import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { ChevronDown, Eye, EyeOff, Leaf, X, User, Loader2 } from "lucide-react";

export const Logo = ({ light, small, className = "" }) => (
  <div className={`flex items-center gap-2.5 ${className}`}>
    <img
      className={`grid ${small ? "size-8" : "size-9"} shrink-0 place-items-center rounded-xl`}
      src={light ? "/icons/icon-192.png" : "/icons/icon-192.png"}
      alt="CampusCheck logo"
    ></img>
    <span
      className={`font-display text-2xl font-bold tracking-wide ${light ? "text-mist" : "text-head"}`}
    >
      CampusCheck
    </span>
  </div>
);

export const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-xs font-semibold text-sub">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
  </label>
);

export const Avatar = ({ src, name = "", size = 40 }) =>
  src ? (
    <img
      src={src}
      alt={name}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center rounded-full bg-soft text-sub"
    >
      <User size={size * 0.5} />
    </span>
  );

export const Msg = ({ children, ok }) =>
  children ? (
    <p
      className={`rounded-xl px-4 py-2.5 text-sm ${ok ? "bg-soft text-sub" : "bg-red-50 text-red-800"}`}
    >
      {children}
    </p>
  ) : null;

export const IconBtn = ({ t, danger, ...p }) => (
  <button
    title={t}
    aria-label={t}
    className={`rounded-lg p-2 transition ${danger ? "text-red-700 hover:bg-red-50" : "text-sub hover:bg-soft"}`}
    {...p}
  />
);

export const Empty = ({ children }) => (
  <p className="rounded-2xl bg-soft p-8 text-center text-sm text-sub">
    {children}
  </p>
);
export const Page = ({ title, action, children }) => (
  <div className="mx-auto max-w-5xl">
    {(title || action) && (
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="min-w-0 break-words font-display text-4xl font-bold text-head sm:text-5xl">
          {title}
        </h1>
        {action}
      </div>
    )}
    {children}
  </div>
);
export const Loader = ({ show }) =>
  show ? (
    <div className="flex justify-center py-6 text-faint">
      <Loader2 className="animate-spin" />
    </div>
  ) : null;

export const Chips = ({ value, onChange, options }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map(([v, l]) => (
      <button
        key={v}
        onClick={() => onChange(v)}
        className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${value === v ? "bg-forest text-mist" : "bg-card text-sub ring-1 ring-sage/60 hover:bg-soft"}`}
      >
        {l}
      </button>
    ))}
  </div>
);

export function Modal({ open, onClose, title, children, wide }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-ink/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <div className="flex min-h-full items-center justify-center p-3 sm:p-4">
            <motion.div
              onMouseDown={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className={`w-full min-w-0 ${wide ? "max-w-2xl" : "max-w-md"} rounded-3xl bg-page p-4 shadow-2xl sm:p-6`}
            >
              <div className="mb-4 flex items-start justify-between gap-3 sm:mb-5">
                <h2 className="min-w-0 break-words font-display text-2xl font-bold leading-tight text-head sm:text-3xl">
                  {title}
                </h2>
                <button
                  onClick={onClose}
                  className="shrink-0 rounded-full p-2 text-sub hover:bg-soft"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              {children}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Collapsible settings section, minimized by default
export function Section({
  icon: I,
  title,
  subtitle,
  children,
  defaultOpen = false,
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-3xl border border-sage/40 bg-card">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-5 text-left"
      >
        {I && (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-soft text-sub">
            <I size={20} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-display text-2xl font-bold text-head">
            {title}
          </span>
          {subtitle && (
            <span className="block text-xs text-faint">{subtitle}</span>
          )}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          className="text-faint"
        >
          <ChevronDown size={20} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="border-t border-sage/30 p-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

// Infinite-scroll footer: loads on scroll, with a button as a fallback
export function ListFooter({ loading, hasNext, onMore, sentinel, count }) {
  return (
    <>
      <Loader show={loading} />
      {hasNext && !loading && (
        <div className="flex justify-center py-4">
          <button
            className="btn btn-ghost border border-sage/60"
            onClick={onMore}
          >
            Load more
          </button>
        </div>
      )}
      {!hasNext && count > 0 && !loading && (
        <p className="py-4 text-center text-xs text-faint">
          You've reached the end
        </p>
      )}
      <div ref={sentinel} className="h-4" />
    </>
  );
}

export const Skeleton = ({ className = "" }) => (
  <div className={`animate-pulse rounded-xl bg-soft ${className}`} />
);
export const ListSkeleton = ({ rows = 4, h = "h-20" }) => (
  <div className="space-y-2">
    {Array.from({ length: rows }, (_, i) => (
      <Skeleton key={i} className={`${h} !rounded-2xl`} />
    ))}
  </div>
);

// Thin loading bar at the very top, shown while anything is loading or saving
export function TopBar() {
  const busy =
    useIsFetching({ predicate: (q) => q.state.data === undefined }) +
      useIsMutating({ predicate: (m) => !m.options.meta?.silent }) >
    0;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (busy) {
      setShow(true);
      return;
    }
    const t = setTimeout(() => setShow(false), 350);
    return () => clearTimeout(t);
  }, [busy]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="h-full w-1/3 rounded-full bg-leaf shadow-[0_0_10px_#b6e36b]"
            animate={{ x: ["-100%", "300%"] }}
            transition={{ repeat: Infinity, duration: 1.1, ease: "easeInOut" }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={show ? "text" : "password"}
        className={`input !pr-12 ${props.className || ""}`}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-faint hover:bg-soft"
      >
        <>{show ? <EyeOff size={18} /> : <Eye size={18} />}</>
      </button>
    </div>
  );
}

// Background picture/video from /public/media/<name>.jpg|mp4. Missing files fall back to a green gradient.
export const MediaBg = ({ name, className = "" }) => (
  <div className={`absolute overflow-hidden ${className}`}>
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,#1f5e45,#06130e_75%)]" />
    <img
      src={`/media/${name}.jpg`}
      alt=""
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
      className="absolute inset-0 size-full object-cover"
    />
    <video
      src={`/media/${name}.mp4`}
      autoPlay
      muted
      loop
      playsInline
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
      className="absolute inset-0 size-full object-cover"
    />
  </div>
);

export const Switch = ({ on, onChange, label, disabled }) => (
  <button
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={() => !disabled && onChange(!on)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-fern" : "bg-sage/60"} ${disabled ? "opacity-50" : ""}`}
  >
    <span
      className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`}
    />
  </button>
);

// Shows /media/<name>.png (or jpg/webp). Until the file exists, a placeholder box is shown.
export function MediaImage({ name, alt, className = "" }) {
  const exts = ["png", "jpg", "jpeg", "webp"],
    [i, setI] = useState(0);
  if (i >= exts.length)
    return (
      <div
        className={`grid place-items-center rounded-2xl border-2 border-dashed border-sage bg-soft p-3 text-center text-xs font-semibold text-faint ${className}`}
      >
        <span>
          Screenshot goes here
          <br />
          <span className="font-normal">client/public/media/{name}.png</span>
        </span>
      </div>
    );
  return (
    <img
      src={`/media/${name}.${exts[i]}`}
      alt={alt}
      onError={() => setI(i + 1)}
      className={`rounded-2xl border border-sage/40 object-cover ${className}`}
    />
  );
}

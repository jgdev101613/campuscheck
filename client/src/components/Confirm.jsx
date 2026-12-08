import { createContext, useCallback, useContext, useState } from 'react';
import { Modal } from './ui.jsx';

const Ctx = createContext(() => Promise.resolve(false));
export const useConfirm = () => useContext(Ctx);

// Replaces window.confirm: await ask({ title, message, confirmText, danger })
export function ConfirmProvider({ children }) {
  const [s, setS] = useState({ open: false });
  const ask = useCallback((o) => new Promise((resolve) => setS({ ...o, resolve, open: true })), []);
  const close = (v) => { s.resolve?.(v); setS((x) => ({ ...x, open: false })); };
  return (
    <Ctx.Provider value={ask}>
      {children}
      <Modal open={s.open} onClose={() => close(false)} title={s.title || 'Are you sure?'}>
        <p className="leading-relaxed text-sub">{s.message}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button className="btn border border-sage/60 text-sub hover:bg-soft" onClick={() => close(false)}>Cancel</button>
          <button className={`btn ${s.danger ? 'bg-red-700 text-white hover:bg-red-800' : 'btn-primary'}`} onClick={() => close(true)}>{s.confirmText || 'Confirm'}</button>
        </div>
      </Modal>
    </Ctx.Provider>
  );
}

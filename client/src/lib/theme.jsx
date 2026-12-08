import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { api } from './api.js';

const KEY = 'sacli-theme';
export const applyTheme = (t) => {
  document.documentElement.classList.toggle('dark', t === 'dark');
  localStorage.setItem(KEY, t);
  window.dispatchEvent(new Event('sacli-theme'));
};
export const initTheme = () => applyTheme(localStorage.getItem(KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
const current = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export function useTheme() {
  const [theme, set] = useState(current);
  useEffect(() => { const h = () => set(current()); window.addEventListener('sacli-theme', h); return () => window.removeEventListener('sacli-theme', h); }, []);
  // Saved to the account too, so it follows the user to other devices
  const setTheme = (t) => { applyTheme(t); api('/auth/preferences', { method: 'PATCH', body: { theme: t } }).catch(() => {}); };
  return { theme, dark: theme === 'dark', setTheme };
}

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="inline-flex rounded-full bg-soft p-1" role="radiogroup" aria-label="Theme">
      {[['light', Sun, 'Light'], ['dark', Moon, 'Dark']].map(([v, I, l]) => (
        <button key={v} role="radio" aria-checked={theme === v} onClick={() => setTheme(v)}
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${theme === v ? 'bg-forest text-mist shadow dark:bg-leaf dark:text-ink' : 'text-sub'}`}><I size={16} /> {l}</button>
      ))}
    </div>
  );
}

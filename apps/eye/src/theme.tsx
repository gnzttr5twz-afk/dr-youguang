import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadStore, updateStore } from './storage';
import type { Store } from './types';

type ThemeName = Store['theme'];

const ThemeContext = createContext<{ theme: ThemeName; cycle: () => void }>({
  theme: 'auto',
  cycle: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeName>(() => loadStore().theme);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark =
        theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#10141a' : '#f3efe6');
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const cycle = () => {
    const next: ThemeName = theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto';
    setTheme(next);
    updateStore({ theme: next });
  };

  return <ThemeContext.Provider value={{ theme, cycle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeButton() {
  const { theme, cycle } = useTheme();
  const label = theme === 'dark' ? '深色' : theme === 'light' ? '淺色' : '自動';
  return (
    <button type="button" className="icon-btn" onClick={cycle} aria-label={`外觀${label}，點一下切換`}>
      {label}
    </button>
  );
}

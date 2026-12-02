'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';

const ThemeContext = createContext({ dark: false, toggle: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const preferred = localStorage.getItem('otzo-theme');
    const next = preferred ? preferred === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = next ? 'dark' : 'light';
    setDark(next);
  }, []);

  function toggle() {
    const next = !dark;
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    localStorage.setItem('otzo-theme', next ? 'dark' : 'light');
    setDark(next);
  }

  return <ThemeContext.Provider value={{ dark, toggle }}>
    {children}
    <div className="theme-fallback"><ThemeToggle /></div>
  </ThemeContext.Provider>;
}

export function ThemeToggle() {
  const { dark, toggle } = useContext(ThemeContext);
  return <button type="button" className="icon-button" onClick={toggle}
    aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} title={dark ? 'Modo claro' : 'Modo oscuro'}>
    {dark ? <Sun size={18} /> : <Moon size={18} />}
  </button>;
}

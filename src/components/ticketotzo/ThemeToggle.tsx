'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle() {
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

  return <button type="button" className="icon-button theme-toggle" onClick={toggle}
    aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} title={dark ? 'Modo claro' : 'Modo oscuro'}>
    {dark ? <Sun size={18} /> : <Moon size={18} />}
  </button>;
}

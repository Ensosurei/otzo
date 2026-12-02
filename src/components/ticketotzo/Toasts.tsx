'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';

type Tone = 'success' | 'error';
const ToastContext = createContext<(tone: Tone, message: string) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<{ id: number; tone: Tone; message: string }[]>([]);
  const next = useRef(0);
  const timers = useRef(new Map<number, number>());
  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setNotifications(current => current.filter(item => item.id !== id));
  }, []);
  const notify = useCallback((tone: Tone, message: string) => {
    const id = next.current++;
    setNotifications(current => [...current.slice(-2), { id, tone, message }]);
    timers.current.set(id, window.setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 5500));
  }, [dismiss]);
  useEffect(() => {
    const active = timers.current;
    return () => active.forEach(timer => window.clearTimeout(timer));
  }, []);

  return <ToastContext.Provider value={notify}>
    {children}
    <div className="toast-stack" aria-label="Notificaciones">
      {notifications.map(({ id, tone, message }) => {
        const Icon = tone === 'success' ? CircleCheck : CircleAlert;
        return <div className={`toast-card toast-${tone}`} key={id}>
          <Icon size={20} aria-hidden />
          <p role={tone === 'error' ? 'alert' : 'status'}>{message}</p>
          <button type="button" aria-label="Cerrar aviso" onClick={() => dismiss(id)}><X size={16} /></button>
        </div>;
      })}
    </div>
  </ToastContext.Provider>;
}

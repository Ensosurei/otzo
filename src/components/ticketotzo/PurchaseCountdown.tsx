'use client';

import { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';

export function useCountdown(deadline: number | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

export function PurchaseCountdown({ seconds, label }: { seconds: number; label: string }) {
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return <div className="ticket-card purchase-countdown mb-4 flex items-center gap-3 px-4 py-2" data-urgent={seconds <= 60}>
    <Clock3 size={21} aria-hidden className="shrink-0" />
    <span className="flex-1 text-sm font-bold">{seconds ? label : 'El tiempo ha terminado.'}</span>
    <span className="purchase-time" role="timer" aria-label={`${Math.floor(seconds / 60)} minutos y ${seconds % 60} segundos restantes`}>{time}</span>
  </div>;
}

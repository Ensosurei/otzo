'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { getEvents, money } from '@/lib/ticket-data';
import type { TicketOrder } from '@/lib/purchase-data';

export default function BoletosPage() {
  const [orders, setOrders] = useState<TicketOrder[] | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('Cargando tus entradas…');
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/purchase', { cache: 'no-store', signal: ctrl.signal }).then(async response => {
      if (response.status === 401) { setMessage('Inicia sesión para ver tus entradas.'); return; }
      if (!response.ok) throw new Error();
      setOrders(await response.json());
      setFailed(false);
    }).catch(() => {
      if (!ctrl.signal.aborted) { setFailed(true); setMessage('Por ahora no podemos consultar tus entradas.'); }
    });
    void getEvents().then(events => {
      if (!ctrl.signal.aborted) setTitles(Object.fromEntries(events.map(event => [event.id, event.title])));
    }).catch(() => {});
    return () => ctrl.abort();
  }, [retry]);

  return <TicketFrame>
    <h1 className="ticket-title mb-5">Mis entradas</h1>
    {orders === null ? <div className="ticket-card p-5">
      <p className="ticket-subtitle" role="status">{message}</p>
      {failed && <button type="button" className="ticket-button secondary mt-3" onClick={() => setRetry(value => value + 1)}>Volver a consultar</button>}
    </div> : !orders.length ? <div className="ticket-card p-5">
      <p className="ticket-subtitle">Aún no tienes entradas.</p>
      <Link className="ticket-button mt-4" href="/inicio">Explorar eventos</Link>
    </div> : <div className="grid gap-4">{orders.map(order => <article className="ticket-card p-5" key={order.code}>
      <h2 className="text-lg font-extrabold">{titles[order.eventId] ?? 'Entrada de concierto'}</h2>
      <p className="text-sm text-slate-500">{order.seats.map(seat => `${seat.zone} · ${seat.label}`).join(', ')}</p>
      <p className="mt-2 break-all text-xs text-slate-500">Folio {order.code}</p>
      <p className="mt-3 font-bold">{money(order.total)} MXN</p>
      <p className="mt-2 text-sm">{order.ticketsReady ? 'Compra de prueba confirmada' : 'Tu boleto digital se está sincronizando.'}</p>
      {!order.ticketsReady && <Link className="ticket-button secondary mt-3" href={`/checkout?orden=${encodeURIComponent(order.code)}`}>Ver estado</Link>}
    </article>)}</div>}
  </TicketFrame>;
}

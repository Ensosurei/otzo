'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronDown, MapPin, Ticket } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { money } from '@/lib/ticket-data';
import { ticketDateTime, type TicketOrder } from '@/lib/purchase-data';

export default function BoletosPage() {
  const [orders, setOrders] = useState<TicketOrder[] | null>(null);
  const [expanded, setExpanded] = useState('');
  const [message, setMessage] = useState('Cargando tus entradas…');
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setExpanded(new URLSearchParams(window.location.search).get('orden') ?? '');
  }, []);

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
    </div> : <div className="grid gap-4">
      {orders.map(order => {
        const event = order.event;
        const open = order.code === expanded;
        const detailId = `entrada-${order.code}`;
        return <article className="ticket-card receipt-card purchase-enter overflow-hidden" key={order.code}>
          <div className="receipt-summary">
          <div className="receipt-cover">
            {event?.image ? <img src={event.image} alt="" /> : <Ticket size={36} aria-hidden />}
          </div>
          <div className="p-5">
            <p className="ticket-eyebrow">{order.seats.length} {order.seats.length === 1 ? 'entrada' : 'entradas'}</p>
            <h2 className="my-1 text-lg font-extrabold">{event?.title || 'Entrada de concierto'}</h2>
            {event?.startsAt != null && <p className="my-2 flex items-center gap-2 text-sm text-slate-600">
              <CalendarDays size={16} aria-hidden /> {ticketDateTime(event.startsAt)}
            </p>}
            {event?.venue && <p className="my-2 flex items-center gap-2 text-sm text-slate-600">
              <MapPin size={16} aria-hidden /> {event.venue}{event.city && ` · ${event.city}`}
            </p>}
            <button type="button" className="ticket-button secondary mt-3" aria-expanded={open} aria-controls={detailId}
              onClick={() => setExpanded(open ? '' : order.code)}>
              {open ? 'Ocultar detalles' : 'Ver detalles'} <ChevronDown size={16} aria-hidden />
            </button>
            {!order.ticketsReady && <p className="mt-3 text-sm">Tu boleto digital se está sincronizando.</p>}
          </div>
          </div>
          <div id={detailId} hidden={!open} className="receipt-details border-t border-slate-100 p-5">
            {open && <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="font-bold">Compra realizada</dt><dd>{order.purchasedAt ? ticketDateTime(order.purchasedAt) : 'Fecha no disponible'}</dd></div>
              <div><dt className="font-bold">Asientos</dt><dd>{order.seats.map(seat => `${seat.zone} · ${seat.label}`).join(', ')}</dd></div>
              <div><dt className="font-bold">Folio</dt><dd className="break-all">{order.code}</dd></div>
              <div><dt className="font-bold">Total</dt><dd>{money(order.total)} MXN</dd></div>
            </dl>}
          </div>
        </article>;
      })}
    </div>}
  </TicketFrame>;
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { money, readSeats, type EventSeat } from '@/lib/ticket-data';

export default function AsientosPage() {
  const [event, setEvent] = useState('');
  const [zone, setZone] = useState('');
  const [seats, setSeats] = useState<EventSeat[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState('Consultando inventario…');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('evento') ?? '';
    const zoneName = params.get('zona') ?? '';
    setEvent(eventId);
    setZone(zoneName);
    const signal = new AbortController();
    readSeats(eventId, zoneName, signal.signal).then(items => {
      setSeats(items);
      setMessage(items.some(item => item.available) ? '' : 'No hay asientos disponibles en esta zona.');
    }).catch(() => {
      if (!signal.signal.aborted) setMessage('No pudimos consultar el inventario. Inténtalo de nuevo.');
    });
    return () => signal.abort();
  }, []);

  const total = seats.filter(seat => selected.includes(seat.id)).reduce((sum, seat) => sum + seat.amount, 0);
  return <TicketFrame>
    <Link href={event ? `/eventos/${encodeURIComponent(event)}` : '/inicio'} className="text-sm font-semibold text-[#75439a]">Volver al evento</Link>
    <h1 className="ticket-title mt-3">Elige tus asientos</h1>
    <p className="ticket-subtitle mb-6">{zone} · Selecciona hasta cuatro asientos para la simulación.</p>
    <div className="admin-grid">
      <section className="ticket-card p-5"><StadiumMap selected={zone} /></section>
      <section className="ticket-card self-start p-5">
        <h2 className="font-extrabold">Asientos de la zona</h2>
        {message && <p role="status" className="mt-3 text-sm text-slate-600">{message}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {seats.map(seat => <button type="button" key={seat.id} aria-pressed={selected.includes(seat.id)} disabled={!seat.available || (selected.length === 4 && !selected.includes(seat.id))}
            onClick={() => setSelected(current => current.includes(seat.id) ? current.filter(id => id !== seat.id) : [...current, seat.id])}
            className="rounded-lg border border-[#d4c6dc] px-4 py-2 text-sm font-semibold aria-pressed:bg-[#75439a] aria-pressed:text-white disabled:opacity-40">
            {seat.label} · {money(seat.amount)}
          </button>)}
        </div>
        {selected.length > 0 && <>
          <p className="mt-5 text-sm font-semibold">{selected.length} seleccionado(s) · {money(total)} MXN</p>
          <Link className="ticket-button mt-3" href={`/checkout?${new URLSearchParams({ evento: event, zona: zone, asientos: selected.join(',') })}`}>Continuar</Link>
        </>}
        <p className="mt-4 text-xs text-slate-500">La selección es de práctica. El inventario se consulta en TiDB.</p>
      </section>
    </div>
  </TicketFrame>;
}

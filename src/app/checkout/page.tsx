'use client';

import { type FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { getEvent, money, readSeats, type EventSeat, type TicketEvent } from '@/lib/ticket-data';

export default function CheckoutPage() {
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [zone, setZone] = useState('');
  const [seats, setSeats] = useState<EventSeat[]>([]);
  const [message, setMessage] = useState('Consultando selección…');
  const [finished, setFinished] = useState(false);
  const [seconds, setSeconds] = useState(300);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get('evento') ?? '';
    const zoneName = query.get('zona') ?? '';
    const ids = [...new Set((query.get('asientos') ?? '').split(',').filter(Boolean))];
    if (!id || !zoneName || !ids.length || ids.length > 4) {
      setMessage('Selecciona tus asientos para continuar.');
      return;
    }
    const controller = new AbortController();
    let timer: number | undefined;
    Promise.all([getEvent(id), readSeats(id, zoneName, controller.signal)]).then(([match, inventory]) => {
      if (controller.signal.aborted) return;
      const selected = inventory.filter(seat => seat.available && ids.includes(seat.id));
      if (match.id !== id || selected.length !== ids.length) {
        setMessage('Algunos asientos ya no están disponibles. Elige otros.');
        return;
      }
      setEvent(match);
      setZone(zoneName);
      setSeats(selected);
      setMessage('');
      const expiresAt = Date.now() + 300_000;
      timer = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))), 1000);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage('No pudimos verificar tu selección. Inténtalo de nuevo.');
    });
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);

  const total = seats.reduce((sum, seat) => sum + seat.amount, 0);

  function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (!event || seconds === 0) return;
    const saved = JSON.parse(localStorage.getItem('otzo_boletos') || '[]');
    saved.unshift({
      id: `OT-${crypto.randomUUID().slice(0, 8)}`, eventId: event.id, title: event.title,
      artist: event.artist, date: event.date, venue: event.venue, zone, quantity: seats.length,
      seats: seats.map(seat => seat.label), total, status: 'Simulación',
    });
    localStorage.setItem('otzo_boletos', JSON.stringify(saved));
    setFinished(true);
  }

  if (finished) return <TicketFrame>
    <section className="ticket-card mx-auto max-w-xl p-6">
      <h1 className="ticket-title">Compra de prueba registrada</h1>
      <p className="ticket-subtitle mt-2">El comprobante de simulación se guardó en este navegador.</p>
      <Link href="/boletos" className="ticket-button mt-5">Ver mis entradas</Link>
    </section>
  </TicketFrame>;

  if (!event) return <TicketFrame>
    <p role="status" className="mt-8 text-slate-600">{message}</p>
    <Link href="/inicio" className="mt-4 inline-block text-sm font-semibold text-[#75439a]">Volver al catálogo</Link>
  </TicketFrame>;

  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return <TicketFrame>
    <h1 className="ticket-title">Resumen de compra</h1>
    <p className="ticket-subtitle mb-6">Simulación de Ticket OTZO</p>
    <form onSubmit={submit} className="ticket-card max-w-xl p-6">
      <h2 className="text-lg font-extrabold">{event.title}</h2>
      <p className="mt-1 text-sm text-slate-600">{event.venue} · {zone}</p>
      <dl className="mt-5 space-y-2 border-y border-slate-100 py-4">
        {seats.map(seat => <div key={seat.id} className="flex justify-between text-sm">
          <dt>Asiento {seat.label}</dt><dd>{money(seat.amount)} MXN</dd>
        </div>)}
      </dl>
      <p className="mt-4 flex justify-between font-extrabold"><span>Total</span><span>{money(total)} MXN</span></p>
      <p className="mt-4 text-sm text-[#533073]">{seconds ? `Tiempo de la simulación · ${time}` : 'La simulación expiró.'}</p>
      <button className="ticket-button mt-5" type="submit" disabled={seconds === 0}>Confirmar compra de prueba</button>
      <p className="mt-3 text-xs text-slate-500">Esta prueba no genera un cargo ni un apartado en TiDB.</p>
    </form>
  </TicketFrame>;
}

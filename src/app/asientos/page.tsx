'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { invalidateCatalog, money, readSeats, type EventSeat } from '@/lib/ticket-data';
import { useToast } from '@/components/ticketotzo/Toasts';

export default function AsientosPage() {
  const router = useRouter();
  const notify = useToast();
  const [event, setEvent] = useState('');
  const [zone, setZone] = useState('');
  const [seats, setSeats] = useState<EventSeat[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState('Consultando inventario…');
  const [retry, setRetry] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [checkingReservation, setCheckingReservation] = useState(false);
  const request = useRef<{ selection: string; id: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('evento') ?? '';
    const zoneName = params.get('zona') ?? '';
    setEvent(eventId);
    setZone(zoneName);
    const signal = new AbortController();
    readSeats(eventId, zoneName, signal.signal).then(items => {
      setSeats(items);
      setSelected(current => current.filter(id => items.some(seat => seat.id === id && seat.available)));
      setUnavailable(false);
      setMessage(items.some(item => item.available) ? '' : 'No hay asientos disponibles en esta zona.');
    }).catch(() => {
      if (!signal.signal.aborted) {
        setUnavailable(true);
        setMessage('La selección de asientos no está disponible en este momento.');
      }
    });
    return () => signal.abort();
  }, [retry]);

  async function reserve() {
    if (!selected.length || (unavailable && !checkingReservation) || busy) return;
    setBusy(true);
    const selection = selected.join(',');
    if (request.current?.selection !== selection) request.current = { selection, id: crypto.randomUUID() };
    try {
      const response = await fetch('/api/purchase', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reserve', eventId: event, zone, ids: selected, requestId: request.current.id }),
      });
      const result = await response.json();
      if (response.status === 401) {
        setNeedsLogin(true);
        notify('error', 'Inicia sesión para apartar tus asientos.');
        return;
      }
      if (response.status === 409) {
        setCheckingReservation(false);
        notify('error', 'Los asientos elegidos ya no están disponibles.');
        setRetry(value => value + 1);
        return;
      }
      if (!response.ok) throw new Error(result.error);
      if (result.rejected.length) notify('error', 'Algunos asientos se ocuparon. Conservamos el resto de tu selección.');
      invalidateCatalog();
      router.push(`/checkout?orden=${encodeURIComponent(result.code)}`);
    } catch {
      notify('error', 'No pudimos apartar tus asientos. Intenta de nuevo.');
      setCheckingReservation(true);
      setUnavailable(true);
      setMessage('La selección de asientos no está disponible en este momento.');
    } finally {
      setBusy(false);
    }
  }

  const total = seats.filter(seat => selected.includes(seat.id)).reduce((sum, seat) => sum + seat.amount, 0);
  return <TicketFrame>
    <Link href={event ? `/eventos/${encodeURIComponent(event)}` : '/inicio'} className="text-sm font-semibold text-[#75439a]">Volver al evento</Link>
    <h1 className="ticket-title mt-3">Elige tus asientos</h1>
    <p className="ticket-subtitle mb-6">{zone} · Selecciona hasta cuatro asientos.</p>
    <div className="admin-grid">
      <section className="ticket-card p-5"><StadiumMap selected={zone} /></section>
      <section className="ticket-card self-start p-5">
        <h2 className="font-extrabold">Asientos de la zona</h2>
        {message && <p role="status" className="mt-3 text-sm text-slate-600">{message}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {seats.map(seat => <button type="button" key={seat.id} aria-pressed={selected.includes(seat.id)} disabled={busy || unavailable || !seat.available || (selected.length === 4 && !selected.includes(seat.id))}
            onClick={() => setSelected(current => current.includes(seat.id) ? current.filter(id => id !== seat.id) : [...current, seat.id])}
            className="rounded-lg border border-[#d4c6dc] px-4 py-2 text-sm font-semibold aria-pressed:bg-[#75439a] aria-pressed:text-white disabled:opacity-40">
            {seat.label} · {money(seat.amount)}
          </button>)}
        </div>
        {selected.length > 0 && <>
          <p className="mt-5 text-sm font-semibold">{selected.length} seleccionado(s) · {money(total)} MXN</p>
          <button className="ticket-button mt-3" type="button" disabled={busy || (unavailable && !checkingReservation)} onClick={() => void reserve()}>
            {busy ? 'Apartando…' : checkingReservation ? 'Volver a consultar el apartado' : 'Apartar y continuar'}
          </button>
        </>}
        {unavailable && !checkingReservation && <button className="ticket-button secondary mt-3" type="button" onClick={() => setRetry(value => value + 1)}>Volver a consultar</button>}
        {needsLogin && <Link className="ticket-button secondary mt-3" href={`/?${new URLSearchParams({ continuar: `/asientos?${new URLSearchParams({ evento: event, zona: zone })}` })}`}>Iniciar sesión</Link>}
      </section>
    </div>
  </TicketFrame>;
}

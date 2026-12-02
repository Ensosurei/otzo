'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Activity, UsersRound } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { getEvent, zoneAvailability, type TicketEvent, type ZonePrice } from '@/lib/ticket-data';

const length = 10;

export default function FilaPage() {
  const router = useRouter();
  const [ahead, setAhead] = useState(length);
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [id, setId] = useState('');
  const [prices, setPrices] = useState<ZonePrice[]>([]);
  const [inspection, setInspection] = useState('');
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const eventId = new URLSearchParams(window.location.search).get('evento');
    if (!eventId) return;
    const inventoryUrl = `/api/events/availability?evento=${encodeURIComponent(eventId)}`;
    setId(eventId);
    const controller = new AbortController();
    const key = `otzo-queue:${eventId}`;
    const now = Date.now();
    const saved = Number(sessionStorage.getItem(key));
    const start = saved > 0 && saved <= now && now - saved < 600_000 ? saved : now;
    sessionStorage.setItem(key, String(start));
    const update = () => setAhead(Math.max(0, length - Math.floor((Date.now() - start) / 2000)));
    update();
    const clock = window.setInterval(update, 250);
    void getEvent(eventId).then(result => {
      if (!controller.signal.aborted) setEvent(result);
    }).catch(() => {});

    let next: number | undefined;
    async function poll() {
      try {
        const response = await fetch(inventoryUrl, {
          cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const zones = await response.json();
        if (!controller.signal.aborted) { setPrices(zones); setStale(false); }
      } catch {
        if (!controller.signal.aborted) setStale(true);
      } finally {
        if (!controller.signal.aborted) next = window.setTimeout(poll, 2000);
      }
    }
    void poll();
    return () => { controller.abort(); window.clearInterval(clock); window.clearTimeout(next); };
  }, []);

  const hasSeats = prices.some(item => (item.available ?? 0) > 0);
  useEffect(() => {
    if (ahead !== 0 || stale || !hasSeats || !id) return;
    const transition = window.setTimeout(() => router.replace(`/checkout?evento=${encodeURIComponent(id)}`), 550);
    return () => window.clearTimeout(transition);
  }, [ahead, stale, hasSeats, id, router]);

  const viewed = prices.find(item => item.zone === inspection);
  return <TicketFrame>
    <div className="purchase-enter">
      <h1 className="ticket-title">Fila virtual</h1>
      <p className="ticket-subtitle mb-6">{event?.title || 'Tu próximo evento'}</p>
      <div className="admin-grid">
        <section className="ticket-card self-start overflow-hidden p-6">
          {event?.image && <img src={event.image} alt="" className="mb-5 aspect-[3/1] w-full rounded-xl object-cover" />}
          <div className="flex items-center gap-2 text-sm text-slate-500"><UsersRound size={17} aria-hidden /> Tu turno</div>
          <p className="my-3 text-3xl font-extrabold tabular-nums" aria-live="polite">
            {ahead ? `${ahead} ${ahead === 1 ? 'persona' : 'personas'} delante` : 'Es tu turno'}
          </p>
          <div className="queue-meter" role="progressbar" aria-valuemin={0} aria-valuemax={10} aria-valuenow={10 - ahead} aria-label="Avance de la fila">
            <span style={{ width: `${(10 - ahead) * 10}%` }} />
          </div>
          <p className="mt-3 text-sm" role="status">{stale ? 'Conservas tu lugar mientras actualizamos la disponibilidad.'
            : ahead === 0 ? (hasSeats ? 'Abriendo tu selección de asientos…' : prices.length ? 'Por ahora no hay lugares disponibles.' : 'Consultando disponibilidad…')
              : 'Irás a la compra automáticamente cuando llegue tu turno.'}</p>
          <Link href="/inicio" className="mt-5 inline-block text-sm font-semibold text-[#75439a]">Volver a eventos</Link>
        </section>
        <section className="ticket-card p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><Activity size={17} aria-hidden /> Disponibilidad en vivo</h2>
          <p className="ticket-subtitle mt-1">Toca una zona para conocer su disponibilidad.</p>
          <StadiumMap prices={prices} selected={inspection} onSelect={setInspection} live />
          {viewed && <p className="rounded-xl border border-slate-200 px-3 py-2 text-sm" role="status">
            <strong>{viewed.zone}</strong> · {zoneAvailability(viewed)} · {viewed.available} de {viewed.capacity} asientos
          </p>}
        </section>
      </div>
    </div>
  </TicketFrame>;
}

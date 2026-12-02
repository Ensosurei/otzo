'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { getEvents, type TicketEvent } from '@/lib/ticket-data';

const queueSize = 10;
const advanceMs = 2000;

export default function FilaPage() {
  const [ahead, setAhead] = useState(queueSize);
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [zone, setZone] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('evento');
    const requestedZone = params.get('zona');
    let active = true;
    getEvents().then(events => {
      if (!active) return;
      const match = events.find(item => item.id === eventId);
      setEvent(match ?? null);
      setZone(match?.prices.find(item => item.zone === requestedZone)?.zone ?? match?.prices[0]?.zone ?? '');
    }).catch(() => { if (active) setEvent(null); }).finally(() => { if (active) setLoading(false); });

    const key = `otzo-queue:${eventId}:${requestedZone}`;
    const saved = Number(sessionStorage.getItem(key));
    const now = Date.now();
    const start = saved > 0 && now - saved < 10 * 60_000 ? saved : now;
    sessionStorage.setItem(key, String(start));
    const update = () => setAhead(Math.max(0, queueSize - Math.floor((Date.now() - start) / advanceMs)));
    update();
    const timer = window.setInterval(update, 500);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const progress = (queueSize - ahead) * 10;
  return <TicketFrame>
    <h1 className="ticket-title">Fila virtual</h1>
    <p className="ticket-subtitle mb-6">{event?.title ?? (loading ? 'Cargando evento…' : 'Evento no disponible')}</p>
    <div className="admin-grid">
      <section className="ticket-card self-start p-6">
        <p className="text-sm text-slate-600">Simulación de la fila</p>
        <p className="my-4 text-3xl font-extrabold tabular-nums" aria-live="polite">{ahead ? `${ahead} ${ahead === 1 ? 'persona' : 'personas'} delante` : 'Es tu turno'}</p>
        <label className="block text-sm font-semibold" htmlFor="queue-progress">Avance de la fila · {progress}%</label>
        <progress className="mt-2 h-3 w-full accent-[#75439a]" id="queue-progress" value={progress} max={100} />
        {ahead === 0 && event && zone && (event.prices.find(item => item.zone === zone)?.available ?? 0) > 0 && <Link className="ticket-button mt-5" href={`/asientos?${new URLSearchParams({ evento: event.id, zona: zone })}`}>Elegir asientos</Link>}
        <Link href="/inicio" className="mt-5 block text-sm font-semibold text-[#75439a]">Volver al catálogo</Link>
      </section>
      <section className="ticket-card p-6">
        <h2 className="font-extrabold">Disponibilidad por zona</h2>
        <StadiumMap selected={zone || undefined} />
        <ul className="mt-4 space-y-2 text-sm">
          {event?.prices.map(item => <li className="flex justify-between border-t border-slate-100 pt-2" key={item.zone}>
            <span>{item.zone}</span>
            <strong>{item.capacity ? `${Math.round(100 * (item.available ?? 0) / item.capacity)}% libre` : 'Sin dato de ocupación'}</strong>
          </li>)}
        </ul>
      </section>
    </div>
  </TicketFrame>;
}

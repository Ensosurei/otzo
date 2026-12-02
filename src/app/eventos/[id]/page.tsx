'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, MapPin, Ticket } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { ZonePicker } from '@/components/ticketotzo/ZonePicker';
import { getEvents, groupByConcert, preferredZone, TicketEvent } from '@/lib/ticket-data';
import { maxTicketsPerEvent, ticketDateTime } from '@/lib/purchase-data';

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [dates, setDates] = useState<TicketEvent[]>([]);
  const [functionId, setFunctionId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [zone, setZone] = useState('');
  const event = dates.find(item => item.id === functionId);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setDates([]);
    getEvents().then(catalog => {
      if (!active) return;
      const direct = catalog.find(item => item.id === params.id);
      const functions = groupByConcert(catalog).get(direct?.seriesId ?? params.id) ?? [];
      const value = direct ?? functions.find(item => item.available > 0) ?? functions[0];
      setDates(functions);
      setFunctionId(value?.id ?? '');
      setZone(preferredZone(value?.prices ?? []));
    }).catch(() => {}).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [params.id]);

  if (!event) return <TicketFrame>
    <p className="py-10 text-center text-sm text-slate-500">{loaded ? 'Evento no disponible.' : 'Cargando evento…'}</p>
    {loaded && <Link className="ticket-button secondary" href="/inicio">Volver al catálogo</Link>}
  </TicketFrame>;

  return <TicketFrame>
    <Link href="/inicio" className="mb-5 inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-[#75439a]"><ArrowLeft size={15} /> Volver a eventos</Link>
    <h1 className="ticket-title mb-5">Detalles del evento</h1>

    <article className="ticket-card overflow-hidden">
      <div className={event.catalogLimited ? '' : 'grid md:grid-cols-[300px_1fr]'}>
        {!event.catalogLimited && <img className="h-full min-h-[220px] w-full object-cover" src={event.image} alt={event.title} />}
        <div className="p-6 sm:p-8">
          <p className="ticket-eyebrow">{event.category}{event.isDemo ? ' · Concierto demo' : ''}</p>
          <h2 className="mt-2 text-2xl font-extrabold">{event.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{event.artist}</p>
          <div className="mt-6 flex flex-wrap gap-5 text-xs text-slate-600"><span className="inline-flex items-center gap-2"><CalendarDays size={16} />{event.startsAt ? ticketDateTime(event.startsAt) : event.date}</span><span className="inline-flex items-center gap-2"><MapPin size={16} />{event.venue} · {event.city}</span></div>
        </div>
      </div>
    </article>

    <div className="admin-grid mt-5">
      <section className="ticket-card p-5 sm:p-6">
        <h3 className="font-extrabold">Políticas del evento</h3>
        <div className="mt-4 grid gap-4 text-xs leading-relaxed text-slate-500">
          <p><strong className="block text-slate-700">Tiempo de compra</strong>Tienes cinco minutos desde que abres la selección de asientos. Si pasas al pago a tiempo, cuentas con dos minutos adicionales.</p>
          <p><strong className="block text-slate-700">Cancelaciones y cambios</strong>Puedes cancelar antes de pagar. Una vez confirmado el pago, no se admiten cambios ni devoluciones.</p>
          <p><strong className="block text-slate-700">Límite de boletos</strong>Puedes comprar hasta {maxTicketsPerEvent} boletos por cuenta para esta función.</p>
          <p><strong className="block text-slate-700">Cancelación del evento</strong>Si el evento se cancela, se procederá al reembolso del costo nominal del boleto.</p>
        </div>
      </section>

      <section className="ticket-card p-5 sm:p-6">
        {dates.length > 1 && <label className="mb-4 block">
          <span className="ticket-label" id="event-function-label">Fecha y hora</span>
          <select className="ticket-select" aria-labelledby="event-function-label" value={event.id} onChange={change => {
            const selected = dates.find(item => item.id === change.target.value);
            if (!selected) return;
            setFunctionId(selected.id);
            setZone(preferredZone(selected.prices, zone));
          }}>
            {dates.map(date => <option key={date.id} value={date.id}>
              {date.startsAt ? ticketDateTime(date.startsAt) : date.date}{date.venue ? ` · ${date.venue}` : ''}
              {!date.inventoryUnavailable && date.available === 0 ? ' · Agotada' : ''}
            </option>)}
          </select>
        </label>}
        <div className="flex items-center justify-between"><h3 className="font-extrabold">Precios por zona</h3><span className="text-[10px] text-slate-500">MXN por boleto</span></div>
        <ZonePicker prices={event.prices} selected={zone} onSelect={setZone} />
        {event.inventoryUnavailable && <p className="mt-3 text-sm" role="status">No podemos consultar los asientos ahora. Intenta de nuevo en unos minutos.</p>}
        {!event.inventoryUnavailable && event.available === 0 && <p className="mt-3 text-sm" role="status">Esta función está agotada.</p>}
        <button className="ticket-button mt-4 w-full" disabled={event.inventoryUnavailable || event.available < 1} onClick={() => {
          router.push(`/${event.catalogLimited ? 'checkout' : 'fila'}?${new URLSearchParams({ evento: event.id })}`);
        }}>{event.catalogLimited ? 'Elegir asientos' : 'Entrar a la fila'} <Ticket size={15} /></button>
      </section>
    </div>
  </TicketFrame>;
}

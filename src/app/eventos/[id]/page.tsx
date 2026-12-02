'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, MapPin, Ticket } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { ZonePicker } from '@/components/ticketotzo/ZonePicker';
import { getEvent, preferredZone, TicketEvent } from '@/lib/ticket-data';
import { maxTicketsPerEvent } from '@/lib/purchase-data';

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [zone, setZone] = useState('');

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setEvent(null);
    getEvent(params.id).then(value => {
      if (!active) return;
      setEvent(value);
      setZone(preferredZone(value?.prices ?? []));
    }).catch(() => {
      if (active) setEvent(null);
    }).finally(() => { if (active) setLoaded(true); });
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
          <div className="mt-6 flex flex-wrap gap-5 text-xs text-slate-600"><span className="inline-flex items-center gap-2"><CalendarDays size={16} />{event.date}</span><span className="inline-flex items-center gap-2"><MapPin size={16} />{event.venue} · {event.city}</span></div>
        </div>
      </div>
    </article>

    <div className="admin-grid mt-5">
      <section className="ticket-card p-5 sm:p-6">
        <h3 className="font-extrabold">Políticas del evento</h3>
        <div className="mt-4 grid gap-4 text-xs leading-relaxed text-slate-500">
          <p><strong className="block text-slate-700">Tiempo de compra</strong>Tienes cinco minutos desde que abres la selección de asientos. Si pasas al pago a tiempo, cuentas con dos minutos adicionales.</p>
          <p><strong className="block text-slate-700">Cancelaciones y cambios</strong>Puedes cancelar antes de pagar. Una vez confirmado el pago, no se admiten cambios ni devoluciones.</p>
          <p><strong className="block text-slate-700">Límite de boletos</strong>Puedes comprar hasta {maxTicketsPerEvent} boletos por cuenta para este concierto.</p>
          <p><strong className="block text-slate-700">Cancelación del evento</strong>Si el evento se cancela, se procederá al reembolso del costo nominal del boleto.</p>
        </div>
      </section>

      <section className="ticket-card p-5 sm:p-6">
        <div className="flex items-center justify-between"><h3 className="font-extrabold">Precios por zona</h3><span className="text-[10px] text-slate-500">MXN por boleto</span></div>
        <ZonePicker prices={event.prices} selected={zone} onSelect={setZone} />
        {event.inventoryUnavailable && <p className="mt-3 text-sm" role="status">No podemos consultar los asientos ahora. Intenta de nuevo en unos minutos.</p>}
        <button className="ticket-button mt-4 w-full" disabled={event.inventoryUnavailable || event.available < 1} onClick={() => {
          router.push(`/${event.catalogLimited ? 'checkout' : 'fila'}?${new URLSearchParams({ evento: event.id })}`);
        }}>{event.catalogLimited ? 'Elegir asientos' : 'Entrar a la fila'} <Ticket size={15} /></button>
      </section>
    </div>
  </TicketFrame>;
}

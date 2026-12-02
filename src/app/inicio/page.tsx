'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, MapPin, Search, Ticket } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { getEvents, groupByConcert, money, TicketEvent } from '@/lib/ticket-data';

const categories = ['Todos', 'Música', 'Teatro', 'Cultura'] as const;

export default function InicioPage() {
  const [events, setEvents] = useState<TicketEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('Todos');
  const [city, setCity] = useState('Todas las ciudades');
  const [date, setDate] = useState('Cualquier fecha');

  useEffect(() => {
    getEvents().then(setEvents).catch(() => setFailed(true)).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => events.filter((event) => {
    const searchMatch = `${event.title} ${event.artist} ${event.city}`.toLowerCase().includes(query.toLowerCase().trim());
    return searchMatch && (category === 'Todos' || event.category === category) && (city === 'Todas las ciudades' || event.city === city) && (date === 'Cualquier fecha' || event.date === date);
  }), [events, query, category, city, date]);
  const concerts = groupByConcert(filtered);
  const allDates = groupByConcert(events);

  const cities = Array.from(new Set(events.map((event) => event.city)));
  const dates = Array.from(new Set(events.map((event) => event.date)));

  return (
    <TicketFrame>
      <section className="mb-7">
        <span className="ticket-eyebrow">Tu próxima experiencia</span>
        <h1 className="ticket-title">Tu próxima aventura<br />empieza aquí.</h1>
        <p className="ticket-subtitle">Encuentra conciertos, teatro y eventos que quieras recordar.</p>
      </section>

      <section className="mb-7 grid gap-3">
        <label className="relative block">
          <Search size={17} aria-hidden className="control-icon" />
          <input className="ticket-input control-with-icon" aria-label="Buscar eventos" placeholder="Busca por artista o ciudad" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="category-tabs" role="group" aria-label="Categoría de evento">
            {categories.map((item) => <button key={item} className={`category-tab ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative">
              <MapPin size={15} aria-hidden className="control-icon" />
              <select className="ticket-select control-with-icon min-w-44" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Ciudad">
                <option>Todas las ciudades</option>{cities.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="relative">
              <CalendarDays size={15} aria-hidden className="control-icon" />
              <select className="ticket-select control-with-icon min-w-36" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Fecha">
                <option>Cualquier fecha</option>{dates.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Eventos destacados</h2>
          <span className="text-xs text-slate-500">{concerts.size} {concerts.size === 1 ? 'evento' : 'eventos'}</span>
        </div>
        {loading ? <div className="ticket-card p-10 text-center text-sm text-slate-500">Cargando eventos…</div> : filtered.length ? <div className="concert-grid">
          {[...concerts].map(([id, dates]) => {
            const event = dates[0];
            const count = allDates.get(id)?.length ?? 1;
            const bookable = dates.flatMap(date => date.prices.filter(price => (price.available ?? 0) > 0));
            const startingAt = bookable.length ? Math.min(...bookable.map(price => price.amount)) : null;
            return <article className="ticket-card flex flex-col overflow-hidden" key={id}>
              {!event.catalogLimited && <img className="aspect-[16/9] w-full object-cover" src={event.image} alt="" />}
              <div className="flex flex-1 flex-col p-5">
                <span className="ticket-eyebrow">{event.isDemo ? 'Concierto demo' : event.category}</span>
                <h3 className="mt-1 text-lg font-extrabold">{event.title}</h3>
                <p className="text-sm text-slate-600">{event.artist}</p>
                <div className="my-4 grid gap-2 text-xs text-slate-500">
                  <span className="flex items-center gap-2"><MapPin size={14} />{event.venue} · {event.city}</span>
                  <span className="flex items-center gap-2"><CalendarDays size={14} />{dates.length > 1 ? `${dates.length} funciones` : event.date}</span>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="text-xs font-semibold">{event.inventoryUnavailable ? 'Disponibilidad por confirmar' : startingAt === null ? 'Sin disponibilidad' : `Desde ${money(startingAt)} MXN`}</span>
                  {count === 1 && event.catalogLimited && !event.inventoryUnavailable && startingAt !== null
                    ? <Link className="ticket-button" prefetch={false} href={`/checkout?${new URLSearchParams({ evento: event.id })}`}>Elegir asientos <Ticket size={15} /></Link>
                    : <Link className="ticket-button" href={`/eventos/${event.id}`}>Ver evento <Ticket size={15} /></Link>}
                </div>
              </div>
            </article>;
          })}
        </div> : <div className="ticket-card p-10 text-center text-sm text-slate-500">{failed ? 'El catálogo no está disponible en este momento.' : 'No encontramos eventos con esos filtros.'}</div>}
      </section>

    </TicketFrame>
  );
}

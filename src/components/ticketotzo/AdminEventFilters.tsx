'use client';

import { useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import type { AdminEvent } from '@/lib/admin-event';

type SearchableEvent = Pick<AdminEvent, 'id' | 'title' | 'artist' | 'venue' | 'city'> & { category?: AdminEvent['category'] };

const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-MX');
const categories = ['Música', 'Teatro', 'Cultura'] as const;

export function AdminEventFilters<T extends SearchableEvent>({ events, children }: {
  events: T[]; children: (filtered: T[]) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const find = normalized(query.trim());
  const filtered = events.filter(event => (!category || event.category === category)
    && normalized([event.title, event.artist, event.venue, event.city, event.id].join(' ')).includes(find));

  return <>
    <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
      <label className="relative block">
        <Search size={16} className="control-icon" aria-hidden />
        <input type="search" className="ticket-input control-with-icon" aria-label="Buscar eventos"
          placeholder="Busca por evento, artista o recinto" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <select className="ticket-select" aria-label="Tipo de evento" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">Todos los tipos</option>
        {categories.map(item => <option key={item}>{item}</option>)}
      </select>
    </div>
    {filtered.length ? children(filtered) : <p className="ticket-subtitle">{events.length ? 'No hay eventos con esos filtros.' : 'Aún no hay eventos registrados.'}</p>}
  </>;
}

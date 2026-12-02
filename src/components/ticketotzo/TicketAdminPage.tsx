'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { AdminEventFilters } from '@/components/ticketotzo/AdminEventFilters';
import { AdminPagination } from '@/components/ticketotzo/AdminPagination';
import { money } from '@/lib/ticket-data';
import { ticketDateTime } from '@/lib/purchase-data';
import { usePermisos } from '@/lib/permisos';
import { adminPageSize, pageWindow } from '@/lib/pagination';
import type { AdminEvent } from '@/lib/admin-event';
import sections from '@/lib/stadium-sections.json';

type Count = number | string;
type View = 'monitor' | 'orders' | 'inventory';
interface Stock { capacity: Count; available: Count; held: Count; sold: Count }
interface ZoneRow extends Stock { zone: string; sectionId: string | null }
interface Order { code: string; total: Count; status: keyof typeof statusLabels; createdAt: string; isDemo: 0 | 1; eventIds?: string | null }
interface Hold { id: string; zone: string; label: string; expiresAt: string }
interface Tally { eventId: string; total: Count }
interface Operations {
  inventory?: (Stock & { eventId: string })[];
  orders?: Order[];
  holds?: Hold[];
  orderCounts?: Tally[];
  holdCounts?: Tally[];
  pagination?: ReturnType<typeof pageWindow>;
}
type EventSummary = Pick<AdminEvent, 'id' | 'title' | 'artist' | 'venue' | 'city' | 'image' | 'archived'>
  & Partial<Pick<AdminEvent, 'category' | 'startsAt'>>;

const statusLabels = {
  RESERVED: 'Apartada', PAYMENT_RETRY: 'Pago pendiente', PAID: 'Pagada', CANCELLED: 'Cancelada', EXPIRED: 'Expirada',
};
const sectionLabels: Record<string, string> = {
  general: 'General', grada: 'Gradas', cabecera: 'Cabecera', vista: 'Vista', pista: 'Pista', platea: 'Platea', palco: 'Palcos', other: 'Otras secciones',
};
const sectionsById = new Map(sections.map(section => [section.id, section]));
const sectionsByName = new Map(sections.map(section => [section.name, section]));
const date = (timestamp: string) => new Date(Number(timestamp) * 1000).toLocaleString('es-MX', { timeZone: 'America/Mazatlan' });
const emptyStock: Stock = { capacity: 0, available: 0, held: 0, sold: 0 };

function StockMetrics({ stock }: { stock: Stock }) {
  return <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-4">
    {([['Disponibles', stock.available], ['Apartados', stock.held], ['Vendidos', stock.sold]] as const).map(([label, value]) => (
      <article key={label} className="ticket-card metric-card"><span>{label}</span><strong>{value}</strong></article>
    ))}
  </div>;
}

function summarize(rows: Stock[]) {
  return rows.reduce((total, item) => ({
    capacity: Number(total.capacity) + Number(item.capacity),
    available: Number(total.available) + Number(item.available),
    held: Number(total.held) + Number(item.held),
    sold: Number(total.sold) + Number(item.sold),
  }), emptyStock);
}

function EventCards({ events, stock, orders, holds, section }: {
  events: EventSummary[]; stock: Map<string, Stock>; orders: Map<string, Count>; holds: Map<string, Count>; section: 'monitor' | 'orders';
}) {
  return <AdminEventFilters events={events}>{filtered => <div className="concert-grid">
    {filtered.map(event => {
      const numbers = stock.get(event.id) ?? emptyStock;
      const target = section === 'monitor' ? '/admin/monitoreo/inventario' : '/admin/ordenes';
      const counts = section === 'monitor'
        ? [['Disponibles', numbers.available], ['Apartados', numbers.held], ['Vendidos', numbers.sold]]
        : [['Órdenes', orders.get(event.id) ?? 0], ['Asientos apartados', holds.get(event.id) ?? 0]];
      return <article className="ticket-card flex flex-col overflow-hidden" key={event.id}>
        {event.image && <img className="aspect-[2/1] w-full object-cover" src={event.image} alt="" loading="lazy" />}
        <div className="flex flex-1 flex-col gap-3 p-4">
          <div>
            {event.category && <p className="ticket-eyebrow">{event.category}</p>}
            <h3 className="text-lg font-extrabold">{event.title}</h3>
            {event.artist && <p className="ticket-subtitle">{event.artist}</p>}
            {event.startsAt && <p className="ticket-subtitle">{ticketDateTime(Date.parse(event.startsAt))}</p>}
          </div>
          <dl className="flex flex-wrap gap-x-5 gap-y-2 border-y border-slate-100 py-3">
            {counts.map(([label, value]) => <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt><dd className="font-extrabold">{value}</dd>
            </div>)}
          </dl>
          <Link className="ticket-button secondary mt-auto self-start" aria-label={`${section === 'monitor' ? 'Ver inventario de' : 'Ver órdenes de'} ${event.title}`}
            href={`${target}/${encodeURIComponent(event.id)}`}>
            {section === 'monitor' ? 'Ver inventario' : 'Ver órdenes'} <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </article>;
    })}
  </div>}</AdminEventFilters>;
}

function OrdersTable({ orders, names }: { orders: Order[]; names?: Map<string, string> }) {
  if (!orders.length) return <p className="ticket-subtitle">Aún no hay órdenes registradas.</p>;
  return <div className="overflow-x-auto">
    <table className="ticket-table">
      <thead><tr>{names && <th>Evento</th>}<th>Folio</th><th>Fecha</th><th>Importe</th><th>Estado</th></tr></thead>
      <tbody>{orders.map(item => <tr key={item.code}>
        {names && <td>{item.eventIds?.split(',').map(id => names.get(id) ?? id).join(', ') || '—'}</td>}
        <td>{item.code}</td><td>{date(item.createdAt)}</td><td>{money(Number(item.total))}</td>
        <td>{statusLabels[item.status] || item.status}{item.isDemo ? ' · Demo' : ''}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function InventoryDetail({ rows }: { rows: ZoneRow[] }) {
  const [group, setGroup] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  function sectionOf(row: ZoneRow) {
    return (row.sectionId ? sectionsById.get(row.sectionId) : undefined) ?? sectionsByName.get(row.zone);
  }
  const groups = [...new Set(rows.map(row => sectionOf(row)?.group ?? 'other'))];
  const term = search.trim().toLowerCase();
  const matches = rows.filter(row => {
    const section = sectionOf(row);
    return (!group || (section?.group ?? 'other') === group)
      && `${row.zone} ${section?.label ?? ''}`.toLowerCase().includes(term);
  });
  const window = pageWindow(matches.length, page, 10);
  return <>
    <StockMetrics stock={summarize(rows)} />
    <section className="ticket-card p-5">
      <h2 className="mb-3 font-extrabold">Disponibilidad por sección</h2>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <input type="search" value={search} className="ticket-input" aria-label="Buscar zona" placeholder="Busca por nombre o clave de zona"
          onChange={event => { setSearch(event.target.value); setPage(1); }} />
        <select className="ticket-select" aria-label="Sección" value={group} onChange={event => { setGroup(event.target.value); setPage(1); }}>
          <option value="">Todas las secciones</option>
          {groups.map(key => <option value={key} key={key}>{sectionLabels[key] ?? key}</option>)}
        </select>
      </div>
      {matches.length ? <div className="overflow-x-auto">
        <table className="ticket-table">
          <thead><tr><th>Zona</th><th>Aforo</th><th>Disponibles</th><th>Apartados</th><th>Vendidos</th></tr></thead>
          <tbody>{matches.slice(window.offset, window.offset + 10).map(row => <tr key={row.zone}>
            <td>{row.zone}</td><td>{row.capacity}</td><td>{row.available}</td><td>{row.held}</td><td>{row.sold}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="ticket-subtitle">{rows.length ? 'No hay zonas con esos filtros.' : 'Aún no hay asientos asignados.'}</p>}
      <AdminPagination label="Páginas del inventario" page={window.page} pages={window.pages} onPage={setPage} />
    </section>
  </>;
}

export default function TicketAdminPage({ section, eventId }: { section: View; eventId?: string }) {
  const { rol, cargado, servicioNoDisponible } = usePermisos();
  const allowed = rol === 'Administrador' || rol === 'Auditor';
  const [data, setData] = useState<Operations | null>(null);
  const [zones, setZones] = useState<ZoneRow[] | null>(null);
  const [catalog, setCatalog] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [recentPage, setRecentPage] = useState(1);

  const refresh = useCallback(async (page = 1) => {
    setLoading(true);
    setError(false);
    const vista = section === 'orders' ? 'ordenes' : section === 'inventory' ? 'inventario' : 'monitor';
    const params = new URLSearchParams({ vista, pagina: String(page) });
    if (eventId) params.set('evento', eventId);
    try {
      const response = await fetch(`/api/admin/operations?${params}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (section === 'inventory') setZones(result.inventory);
      else setData(result);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [section, eventId]);

  useEffect(() => {
    if (!cargado || !allowed) return;
    const controller = new AbortController();
    void refresh();
    fetch('/api/admin/events?resumen=1', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (response.ok && !controller.signal.aborted) setCatalog(await response.json());
    }).catch(() => {});
    return () => controller.abort();
  }, [allowed, cargado, refresh]);

  const names = new Map(catalog.map(event => [
    event.id, event.startsAt ? `${event.title} · ${ticketDateTime(Date.parse(event.startsAt))}` : event.title,
  ]));
  const stock = new Map((data?.inventory ?? []).map(item => [item.eventId, item]));
  const orderCounts = new Map((data?.orderCounts ?? []).map(item => [item.eventId, item.total]));
  const holdCounts = new Map((data?.holdCounts ?? []).map(item => [item.eventId, item.total]));
  const archived = new Set(catalog.filter(event => event.archived).map(event => event.id));
  const events = catalog.filter(event => !event.archived || (section === 'orders' && Number(orderCounts.get(event.id) ?? 0) > 0));
  const known = new Set(catalog.map(event => event.id));
  for (const id of new Set([...stock.keys(), ...orderCounts.keys(), ...holdCounts.keys()])) {
    if (!known.has(id)) events.push({ id, title: id, artist: '', venue: '', city: '', image: '' });
  }
  const recent = data?.orders ?? [];
  const recentWindow = pageWindow(recent.length, recentPage);
  const title = section === 'monitor' ? 'Monitoreo en vivo' : section === 'inventory' ? 'Inventario de asientos' : 'Órdenes y bloqueos';
  return <TicketFrame admin>
    {eventId && <Link className="ticket-button secondary mb-4" href={section === 'inventory' ? '/admin/monitoreo' : '/admin/ordenes'}>
      <ArrowLeft size={15} aria-hidden /> {section === 'inventory' ? 'Volver a monitoreo' : 'Volver a órdenes'}
    </Link>}
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="ticket-title">{title}</h1>{eventId && <p className="ticket-subtitle">{names.get(eventId) ?? eventId}</p>}</div>
      {allowed && <button type="button" className="ticket-button secondary" onClick={() => void refresh(data?.pagination?.page)} disabled={loading}>
        <RefreshCw size={15} aria-hidden /> Actualizar
      </button>}
    </div>
    {!cargado ? <p className="ticket-subtitle">Verificando acceso…</p> : servicioNoDisponible ? (
      <p className="ticket-subtitle" role="status">No pudimos verificar el acceso. Intenta de nuevo en unos minutos.</p>
    ) : !allowed ? (
      <p className="ticket-subtitle">Necesitas iniciar sesión con una cuenta autorizada.</p>
    ) : <>
      {error && <p className="ticket-subtitle mb-4" role="status">No pudimos actualizar los datos.</p>}
      {loading && !data && !zones && <p className="ticket-subtitle">Cargando datos…</p>}
      {section === 'inventory' && zones && <InventoryDetail rows={zones} />}
      {data && section === 'monitor' && <>
        <StockMetrics stock={summarize((data.inventory ?? []).filter(item => !archived.has(item.eventId)))} />
        <section className="mb-5">
          <h2 className="mb-3 font-extrabold">Inventario de asientos</h2>
          <EventCards events={events} stock={stock} orders={orderCounts} holds={holdCounts} section="monitor" />
        </section>
        <section className="ticket-card p-5">
          <h2 className="mb-3 font-extrabold">Órdenes recientes</h2>
          <OrdersTable names={names} orders={recent.slice(recentWindow.offset, recentWindow.offset + adminPageSize)} />
          <AdminPagination label="Páginas de órdenes recientes" page={recentWindow.page} pages={recentWindow.pages} onPage={setRecentPage} />
        </section>
      </>}
      {data && section === 'orders' && !eventId && <section>
        <h2 className="mb-3 font-extrabold">Órdenes por evento</h2>
        <EventCards events={events} stock={stock} orders={orderCounts} holds={holdCounts} section="orders" />
      </section>}
      {data && section === 'orders' && eventId && <>
        <section className="ticket-card p-5">
          <h2 className="mb-3 font-extrabold">Órdenes del evento</h2>
          <OrdersTable orders={data.orders ?? []} />
          {data.pagination && <AdminPagination label="Páginas de órdenes del evento" page={data.pagination.page}
            pages={data.pagination.pages} onPage={page => void refresh(page)} busy={loading} />}
        </section>
        <section className="ticket-card mt-4 overflow-x-auto p-5">
          <h2 className="mb-3 font-extrabold">Apartados activos</h2>
          {data.holds?.length ? <table className="ticket-table">
            <thead><tr><th>Zona</th><th>Asiento</th><th>Vence</th></tr></thead>
            <tbody>{data.holds.map(item => <tr key={item.id}><td>{item.zone}</td><td>{item.label}</td><td>{date(item.expiresAt)}</td></tr>)}</tbody>
          </table> : <p className="ticket-subtitle">Aún no hay apartados activos.</p>}
        </section>
      </>}
    </>}
  </TicketFrame>;
}

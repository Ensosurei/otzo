'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { getEvents, money } from '@/lib/ticket-data';
import { usePermisos } from '@/lib/permisos';

interface Operations {
  inventory: { eventId: string; zone: string; capacity: string; available: string; held: string; sold: string }[];
  orders: { code: string; total: string; status: keyof typeof statusLabels; createdAt: string; isDemo: 0 | 1 }[];
  holds: { eventId: string; zone: string; label: string; expiresAt: string }[];
}

const statusLabels = {
  RESERVED: 'Apartada', PAYMENT_RETRY: 'Pago pendiente', PAID: 'Pagada', CANCELLED: 'Cancelada', EXPIRED: 'Expirada',
};

const date = (timestamp: string) => new Date(Number(timestamp) * 1000).toLocaleString('es-MX');

export default function TicketAdminPage({ section }: { section: 'monitor' | 'orders' }) {
  const { rol, cargado, servicioNoDisponible } = usePermisos();
  const allowed = rol === 'Administrador' || rol === 'Auditor';
  const [data, setData] = useState<Operations | null>(null);
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch('/api/admin/operations', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      setData(await response.json());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!cargado || !allowed) return;
    void refresh();
    void getEvents().then(events => setTitles(new Map(events.map(event => [event.id, event.title])))).catch(() => {});
  }, [allowed, cargado, refresh]);

  const metrics = data ? [
    ['Disponibles', data.inventory.reduce((total, item) => total + Number(item.available), 0)],
    ['Apartados', data.inventory.reduce((total, item) => total + Number(item.held), 0)],
    ['Vendidos', data.inventory.reduce((total, item) => total + Number(item.sold), 0)],
  ] as const : [];
  const title = section === 'monitor' ? 'Monitoreo en vivo' : 'Órdenes y bloqueos';
  return <TicketFrame admin>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="ticket-title">{title}</h1>
      {allowed && <button type="button" className="ticket-button secondary" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15} /> Actualizar</button>}
    </div>
    {!cargado ? <p className="ticket-subtitle">Verificando acceso…</p> : servicioNoDisponible ? (
      <p className="ticket-subtitle" role="status">No pudimos verificar el acceso. Intenta de nuevo en unos minutos.</p>
    ) : !allowed ? (
      <p className="ticket-subtitle">Necesitas iniciar sesión con una cuenta autorizada.</p>
    ) : <>
      {error && <p className="ticket-subtitle mb-4" role="status">No pudimos actualizar los datos.</p>}
      {loading && !data && <p className="ticket-subtitle">Cargando datos…</p>}
      {data && section === 'monitor' && <>
        <div className="mb-4 grid gap-4 sm:grid-cols-3">{metrics.map(([label, number]) => (
          <article key={label} className="ticket-card metric-card"><span>{label}</span><strong>{number}</strong></article>
        ))}</div>
        <section className="ticket-card overflow-x-auto p-5">
          <h2 className="mb-3 font-extrabold">Inventario de asientos</h2>
          {!data.inventory.length ? <p className="ticket-subtitle">Aún no hay asientos asignados.</p> : <table className="ticket-table">
            <thead><tr><th>Evento</th><th>Zona</th><th>Aforo</th><th>Disponibles</th><th>Apartados</th><th>Vendidos</th></tr></thead>
            <tbody>{data.inventory.map(item => <tr key={`${item.eventId}:${item.zone}`}><td>{titles.get(item.eventId) || item.eventId}</td>
              <td>{item.zone}</td><td>{item.capacity}</td><td>{item.available}</td><td>{item.held}</td><td>{item.sold}</td></tr>)}</tbody>
          </table>}
        </section>
      </>}
      {data && <section className="ticket-card mt-4 overflow-x-auto p-5">
        <h2 className="mb-3 font-extrabold">Órdenes recientes</h2>
        {!data.orders.length ? <p className="ticket-subtitle">Aún no hay órdenes registradas.</p> : <table className="ticket-table">
          <thead><tr><th>Folio</th><th>Fecha</th><th>Importe</th><th>Estado</th></tr></thead>
          <tbody>{data.orders.map(item => <tr key={item.code}><td>{item.code}</td><td>{date(item.createdAt)}</td>
            <td>{money(Number(item.total))}</td><td>{statusLabels[item.status] || item.status}{item.isDemo ? ' · Demo' : ''}</td></tr>)}</tbody>
        </table>}
      </section>}
      {data && section === 'orders' && <section className="ticket-card mt-4 overflow-x-auto p-5">
        <h2 className="mb-3 font-extrabold">Apartados activos</h2>
        {!data.holds.length ? <p className="ticket-subtitle">Aún no hay apartados activos.</p> : <table className="ticket-table">
          <thead><tr><th>Evento</th><th>Zona</th><th>Asiento</th><th>Vence</th></tr></thead>
          <tbody>{data.holds.map(item => <tr key={`${item.eventId}:${item.zone}:${item.label}`}>
            <td>{titles.get(item.eventId) || item.eventId}</td><td>{item.zone}</td><td>{item.label}</td><td>{date(item.expiresAt)}</td>
          </tr>)}</tbody>
        </table>}
      </section>}
    </>}
  </TicketFrame>;
}

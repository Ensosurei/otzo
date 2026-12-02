'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { usePermisos } from '@/lib/permisos';
import { useToast } from '@/components/ticketotzo/Toasts';
import { AdminPagination } from '@/components/ticketotzo/AdminPagination';
import type { pageWindow } from '@/lib/pagination';

const sources = { inventory: 'Inventario y órdenes', catalog: 'Catálogo y boletos', complete: 'Respaldo completo' } as const;
const formats = { inventory: 'SQL comprimido', catalog: 'JSON comprimido', complete: 'Inventario y catálogo en un ZIP' } as const;
type Source = keyof typeof sources;
interface BackupInfo {
  services: { inventory: boolean; catalog: boolean };
  history: { id: string; source: Source; fileName: string; bytes: number; createdAt: string }[] | null;
  pagination: ReturnType<typeof pageWindow> | null;
}

export default function AdminBackups() {
  const notify = useToast();
  const { cargado, puedeVerRespaldos, esAdmin, servicioNoDisponible } = usePermisos();
  const [data, setData] = useState<BackupInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<Source | null>(null);

  const refresh = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/backup?pagina=${page}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      setData(await response.json());
    } catch {
      setData(null);
      notify('error', 'No pudimos consultar los respaldos. Intenta actualizar.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (cargado && puedeVerRespaldos) void refresh();
  }, [cargado, puedeVerRespaldos, refresh]);

  async function create(source: Source) {
    setWorking(source);
    try {
      const response = await fetch('/api/backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }),
      });
      const result = await response.json();
      if (!response.ok) {
        notify('error', result.error || 'No pudimos generar el respaldo.');
        return;
      }
      notify('success', 'Respaldo generado y guardado en el historial.');
      await refresh();
    } catch {
      notify('error', 'No pudimos generar el respaldo. Intenta de nuevo.');
    } finally {
      setWorking(null);
    }
  }

  function enabled(source: Source) {
    if (!data?.history) return false;
    return source === 'complete' ? data.services.inventory && data.services.catalog : data.services[source];
  }

  async function download(item: NonNullable<BackupInfo['history']>[number]) {
    try {
      const response = await fetch(`/api/backup?id=${item.id}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = item.fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('success', 'Descarga iniciada.');
    } catch {
      notify('error', 'No se pudo descargar el archivo. Intenta de nuevo.');
    }
  }

  return <TicketFrame admin>
    <h1 className="ticket-title">Respaldos y servicios</h1>
    {!cargado ? <p className="ticket-subtitle">Verificando acceso…</p> : servicioNoDisponible ? (
      <p className="ticket-subtitle" role="status">El centro de respaldos está temporalmente no disponible. Intenta de nuevo en unos minutos.</p>
    ) : !puedeVerRespaldos ? (
      <p className="ticket-subtitle">Necesitas iniciar sesión con una cuenta autorizada.</p>
    ) : <>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <p className="ticket-subtitle">Genera y descarga copias de los datos del proyecto.</p>
        <button type="button" className="ticket-button secondary" disabled={loading || !!working}
          onClick={() => void refresh(data?.pagination?.page)}><RefreshCw size={15} /> Actualizar</button>
      </div>
      <div className="concert-grid">
        {(Object.keys(sources) as Source[]).map(source => <section className="ticket-card p-5" key={source}>
          <h2 className="font-extrabold">{sources[source]}</h2>
          <p className="mt-2 text-sm text-slate-500">{formats[source]}</p>
          <p className="mt-2 text-sm">{loading ? 'Consultando estado…' : enabled(source) ? 'Disponible' : 'Temporalmente no disponible'}</p>
          {esAdmin && <button type="button" className="ticket-button mt-4" disabled={loading || !!working || !enabled(source)}
            onClick={() => void create(source)}>{working === source ? 'Generando…' : 'Generar respaldo'}</button>}
        </section>)}
      </div>
      <section className="ticket-card mt-5 overflow-x-auto p-5">
        <h2 className="mb-3 font-extrabold">Historial de respaldos</h2>
        {data?.history?.length ? <table className="ticket-table">
          <thead><tr><th>Contenido</th><th>Fecha</th><th>Tamaño</th>{esAdmin && <th>Archivo</th>}</tr></thead>
          <tbody>{data.history.map(item => <tr key={item.id}>
            <td>{sources[item.source]}</td>
            <td><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('es-MX')}</time></td>
            <td>{(item.bytes / 1024).toFixed(1)} KB</td>
            {esAdmin && <td><button type="button" className="ticket-button secondary" onClick={() => void download(item)}><Download size={14} /> Descargar</button></td>}
          </tr>)}</tbody>
        </table> : <p className="text-sm text-slate-500">{loading ? 'Cargando historial…' : data?.history ? 'Aún no hay respaldos guardados.' : 'No pudimos consultar el historial.'}</p>}
        {data?.pagination && <AdminPagination label="Páginas del historial de respaldos" page={data.pagination.page}
          pages={data.pagination.pages} onPage={page => void refresh(page)} busy={loading || !!working} />}
      </section>
    </>}
  </TicketFrame>;
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { usePermisos } from '@/lib/permisos';

const sources = { inventory: 'Inventario y órdenes', catalog: 'Catálogo y boletos' } as const;
type Source = keyof typeof sources;
interface BackupInfo {
  services: Record<Source, boolean>;
  history: { id: string; source: Source; fileName: string; bytes: number; createdAt: string }[] | null;
}

export default function AdminBackups() {
  const { cargado, puedeVerRespaldos, esAdmin } = usePermisos();
  const [data, setData] = useState<BackupInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<Source | null>(null);
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/backup', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      setData(await response.json());
    } catch {
      setData(null);
      setNotice('No pudimos consultar los respaldos. Intenta actualizar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cargado && puedeVerRespaldos) void refresh();
  }, [cargado, puedeVerRespaldos, refresh]);

  async function create(source: Source) {
    setWorking(source);
    setNotice('');
    try {
      const response = await fetch('/api/backup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error || 'No pudimos generar el respaldo.');
        return;
      }
      setNotice('Respaldo generado. El archivo quedó en el historial.');
      await refresh();
    } catch {
      setNotice('No pudimos generar el respaldo. Intenta de nuevo.');
    } finally {
      setWorking(null);
    }
  }

  return <TicketFrame admin>
    <h1 className="ticket-title">Respaldos y servicios</h1>
    {!cargado ? <p className="ticket-subtitle">Verificando acceso…</p> : !puedeVerRespaldos ? (
      <p className="ticket-subtitle">Necesitas iniciar sesión con una cuenta autorizada.</p>
    ) : <>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <p className="ticket-subtitle">Genera y descarga copias de los datos del proyecto.</p>
        <button type="button" className="ticket-button secondary" disabled={loading || !!working}
          onClick={() => { setNotice(''); void refresh(); }}><RefreshCw size={15} /> Actualizar</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(sources) as Source[]).map(source => <section className="ticket-card p-5" key={source}>
          <h2 className="font-extrabold">{sources[source]}</h2>
          <p className="mt-2 text-sm text-slate-500">{loading ? 'Consultando estado…' : data?.services[source] ? 'Disponible' : 'Sin conexión'}</p>
          {esAdmin && <button type="button" className="ticket-button mt-4" disabled={loading || !!working || !data?.services[source]}
            onClick={() => void create(source)}>{working === source ? 'Generando…' : 'Generar respaldo'}</button>}
        </section>)}
      </div>
      {notice && <p className="my-4 text-sm" role="status">{notice}</p>}
      <section className="ticket-card mt-5 overflow-x-auto p-5">
        <h2 className="mb-3 font-extrabold">Historial de respaldos</h2>
        {data?.history?.length ? <table className="ticket-table">
          <thead><tr><th>Contenido</th><th>Fecha</th><th>Tamaño</th>{esAdmin && <th>Archivo</th>}</tr></thead>
          <tbody>{data.history.map(item => <tr key={item.id}>
            <td>{sources[item.source]}</td>
            <td><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('es-MX')}</time></td>
            <td>{(item.bytes / 1024).toFixed(1)} KB</td>
            {esAdmin && <td><a className="ticket-button secondary" href={`/api/backup?id=${item.id}`} download={item.fileName}><Download size={14} /> Descargar</a></td>}
          </tr>)}</tbody>
        </table> : <p className="text-sm text-slate-500">{loading ? 'Cargando historial…' : data?.history ? 'Aún no hay respaldos guardados.' : 'No pudimos consultar el historial.'}</p>}
      </section>
    </>}
  </TicketFrame>;
}

'use client';

import { FormEvent, useMemo, useState } from 'react';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, ArrowDownToLine, CheckCircle2, Database, Download, ImagePlus, RefreshCw, Save, Search, ShieldCheck, UploadCloud } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { money, sampleEvents } from '@/lib/ticket-data';
import { usePermisos } from '@/lib/permisos';

type AdminSection = 'monitor' | 'events' | 'orders' | 'backups';
const orders = [
  { id: 'OT-0842', email: 'ana.lopez@correo.mx', time: '10:32:08', quantity: 2, total: 4800, zone: 'General A', status: 'Confirmada' },
  { id: 'OT-0841', email: 'luis.reyes@correo.mx', time: '10:32:05', quantity: 1, total: 1500, zone: 'General B', status: 'Confirmada' },
  { id: 'OT-0840', email: 'maria.cruz@correo.mx', time: '10:32:01', quantity: 3, total: 5400, zone: 'Grada preferente', status: 'Confirmada' },
  { id: 'OT-0839', email: 'jose.garcia@correo.mx', time: '10:31:58', quantity: 2, total: 2200, zone: 'Grada general', status: 'Confirmada' },
];
const holds = [
  { id: 'RES-01481', zone: 'Grada preferente', seat: 'A-021', start: '10:30:24', end: '10:35:24', left: '03:14', reason: 'Reserva · 5 min' },
  { id: 'RES-01482', zone: 'General A', seat: 'A-022', start: '10:30:02', end: '10:35:02', left: '03:52', reason: 'Reserva · 5 min' },
  { id: 'RES-01483', zone: 'General B', seat: 'B-114', start: '10:29:50', end: '10:34:50', left: '01:00', reason: 'Carrito de pago' },
];

export default function TicketAdminPage({ section }: { section: AdminSection }) {
  const router = useRouter();
  const { rol, cargado } = usePermisos();
  const autorizado = rol === 'Administrador' || rol === 'Auditor';
  const [search, setSearch] = useState('');
  const [eventTab, setEventTab] = useState('Eventos');
  const [eventIndex, setEventIndex] = useState(0);
  const [saved, setSaved] = useState(false);
  const [eventName, setEventName] = useState(sampleEvents[0].title);
  const [artist, setArtist] = useState(sampleEvents[0].artist);
  const [description, setDescription] = useState(sampleEvents[0].description);
  const [backupReady, setBackupReady] = useState(false);

  useEffect(() => {
    if (cargado && !autorizado) router.replace('/');
  }, [autorizado, cargado, router]);

  const filteredOrders = useMemo(() => orders.filter((order) => `${order.id} ${order.email} ${order.zone}`.toLowerCase().includes(search.toLowerCase())), [search]);

  function chooseEvent(index: number) {
    setEventIndex(index);
    setEventName(sampleEvents[index]?.title || '');
    setArtist(sampleEvents[index]?.artist || '');
    setDescription(sampleEvents[index]?.description || '');
    setSaved(false);
  }

  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const edits = JSON.parse(localStorage.getItem('ticket_otso_event_edits') || '{}');
    edits[sampleEvents[eventIndex].id] = { title: eventName, artist, description };
    localStorage.setItem('ticket_otso_event_edits', JSON.stringify(edits));
    setSaved(true);
  }

  function exportCsv() {
    const rows = [['Folio', 'Correo', 'Hora', 'Boletos', 'Zona', 'Total MXN', 'Estado'], ...filteredOrders.map((order) => [order.id, order.email, order.time, String(order.quantity), order.zone, String(order.total), order.status])];
    const blob = new Blob([rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'ordenes-ticket-otso.csv'; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportBackup() {
    const rows = [['Tipo de dato', 'Evento', 'Disponibles'], ...sampleEvents.map((event) => ['Catálogo de eventos', event.title, String(event.available)])];
    const blob = new Blob([rows.map((row) => row.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'ticket-otso-respaldo-demo.csv'; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupReady(true);
  }

  const title = { monitor: 'Monitoreo en vivo', events: 'Gestión de eventos', orders: 'Órdenes y bloqueos', backups: 'Respaldos y servicios' }[section];

  if (!cargado || !autorizado) return <div className="min-h-screen grid place-items-center bg-[#f7f8fa] text-sm text-slate-500">Verificando acceso…</div>;

  return <TicketFrame admin>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><span className="ticket-eyebrow">Operación / preventa</span><h1 className="ticket-title">{title}</h1><p className="ticket-subtitle">“LONG LIVE” THE BLACK PARADE · My Chemical Romance · Estadio GNP Seguros</p></div>
      <span className="rounded-full bg-[#f3eafb] px-3 py-1.5 text-[10px] font-bold text-[#75439a]">Administrador</span>
    </div>

    {section === 'monitor' && <>
      <div className="ticket-card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div><span className="text-[10px] font-extrabold uppercase text-[#75439a]">PreventA activa</span><p className="mt-1 text-sm font-bold">“LONG LIVE” THE BLACK PARADE</p></div><span className="ticket-status">En línea · actualizado ahora</span></div>
      <div className="dashboard-grid">
        {[['Disponibles', '11,520', '48% del aforo'], ['Apartados', '480', 'Reserva temporal · 5 min'], ['Vendidos', '12,000', '50% del aforo'], ['Órdenes confirmadas', '6,240', '+124 en los últimos 5 min']].map(([label, value, note]) => <article className="ticket-card metric-card" key={label}><span>{label}</span><strong>{value}</strong><small className="text-[10px] text-slate-400">{note}</small></article>)}
      </div>
      <div className="admin-grid mt-4">
        <section className="ticket-card p-5"><h2 className="font-extrabold">Inventario de asientos</h2><p className="mt-1 text-[10px] text-slate-400">24,000 asientos totales</p><div className="mt-4 flex h-2 overflow-hidden rounded-full bg-slate-100"><i className="w-1/4 bg-[#75439a]"/><i className="w-1/4 bg-[#d1b0e5]"/><i className="w-1/4 bg-[#5eaa86]"/><i className="w-1/4 bg-[#e2a653]"/></div><div className="mt-4 overflow-x-auto"><table className="ticket-table"><thead><tr><th>Zona</th><th>Aforo</th><th>Disponible</th><th>Apartado</th><th>Vendido</th></tr></thead><tbody>{[['General A','6,000','2,280','120','3,600'],['General B','8,000','3,440','160','4,400'],['Grada preferente','6,000','3,080','120','2,800'],['Grada general','4,000','2,720','80','1,200']].map((row) => <tr key={row[0]}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>)}</tbody></table></div></section>
        <section className="ticket-card p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Ritmo de confirmaciones</h2><Activity size={16} className="text-[#75439a]" /></div><p className="mt-1 text-[10px] text-slate-400">Órdenes por minuto · últimos 15 min</p><div className="mt-8 flex h-32 items-end gap-2">{[34,45,38,52,42,62,51,76,64,92,72,84].map((height, index) => <div className="flex-1 rounded-t bg-[#d7c0e7]" style={{ height: `${height}%`, background: index > 8 ? '#75439a' : undefined }} key={index} />)}</div><div className="mt-3 flex justify-between text-[10px] text-slate-400"><span>10:17</span><span>10:24</span><span>10:31</span></div><p className="mt-3 text-sm font-bold text-[#75439a]">124 <span className="font-normal text-slate-500">en los últimos 5 minutos</span></p></section>
      </div>
      <div className="admin-grid mt-4">
        <section className="ticket-card overflow-hidden"><h2 className="px-5 pt-5 font-extrabold">Últimas órdenes confirmadas</h2><table className="ticket-table"><thead><tr><th>Orden</th><th>Hora</th><th>Boletos</th><th>Importe</th><th>Estado</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td>{order.id}</td><td>{order.time}</td><td>{order.quantity}</td><td>{money(order.total)}</td><td><span className="ticket-status">{order.status}</span></td></tr>)}</tbody></table></section>
        <section className="ticket-card p-5"><h2 className="font-extrabold">Publicación y caché</h2><div className="mt-3 grid gap-3 text-xs">{[['Catálogo e imágenes','10:37:42'],['Mapa y tarifas','10:31:40'],['Boletos digitales','10:32:08']].map(([key, value]) => <div className="flex justify-between border-b border-slate-100 pb-2" key={key}><span>{key}</span><span className="text-slate-400">{value}</span></div>)}</div><p className="mt-4 rounded-lg bg-emerald-50 p-3 text-[10px] text-emerald-700">Próxima revisión en 15 min · sin pendientes</p></section>
      </div>
    </>}

    {section === 'events' && <>
      <div className="ticket-card mb-4 flex flex-wrap items-center justify-between gap-3 p-4"><div className="category-tabs">{['Eventos', 'Recintos', 'Tarifas'].map((tab) => <button className={`category-tab ${eventTab === tab ? 'active' : ''}`} key={tab} onClick={() => setEventTab(tab)}>{tab}</button>)}</div><button className="ticket-button" onClick={() => { chooseEvent(0); setEventName(''); setArtist(''); setDescription(''); }}>Nuevo evento</button></div>
      <div className="admin-grid">
        <form className="ticket-card p-5 sm:p-6" onSubmit={saveEvent}>
          <div className="mb-4 flex items-center justify-between"><h2 className="font-extrabold">{eventTab === 'Eventos' ? 'Información del evento' : eventTab === 'Recintos' ? 'Recinto y calendario' : 'Tarifas por zona'}</h2><select className="ticket-select w-auto" value={eventIndex} onChange={(e) => chooseEvent(Number(e.target.value))}>{sampleEvents.map((item,index) => <option value={index} key={item.id}>{item.title}</option>)}</select></div>
          {eventTab === 'Eventos' ? <div className="grid gap-3"><label><span className="ticket-label">Nombre del evento</span><input className="ticket-input" value={eventName} onChange={(e) => setEventName(e.target.value)} required /></label><div className="grid gap-3 sm:grid-cols-2"><label><span className="ticket-label">Artista</span><input className="ticket-input" value={artist} onChange={(e) => setArtist(e.target.value)} /></label><label><span className="ticket-label">Categoría</span><select className="ticket-select"><option>Concierto</option><option>Teatro</option><option>Cultura</option></select></label></div><label><span className="ticket-label">Descripción</span><textarea className="ticket-input min-h-24" value={description} onChange={(e) => setDescription(e.target.value)} /></label><div className="grid gap-3 sm:grid-cols-2"><label><span className="ticket-label">Recinto</span><select className="ticket-select"><option>Estadio GNP Seguros</option><option>Teatro de la Ciudad</option></select></label><label><span className="ticket-label">Ciudad</span><input className="ticket-input" defaultValue="Ciudad de México, México" /></label></div><div className="grid gap-3 sm:grid-cols-3"><label><span className="ticket-label">Fecha</span><input className="ticket-input" defaultValue="13 FEB" /></label><label><span className="ticket-label">Hora del concierto</span><input className="ticket-input" defaultValue="20:00 h" /></label><label><span className="ticket-label">Zona horaria</span><select className="ticket-select"><option>Ciudad de México</option></select></label></div></div> : eventTab === 'Recintos' ? <div className="grid gap-3"><label><span className="ticket-label">Recinto</span><input className="ticket-input" defaultValue="Estadio GNP Seguros" /></label><label><span className="ticket-label">Ubicación</span><input className="ticket-input" defaultValue="Ciudad de México, México" /></label><div className="seat-map"><div className="seat-stage">ESCENARIO</div><div className="seat-tier tier-one">GENERAL A</div><div className="seat-tier tier-two">GENERAL B</div><div className="seat-tier tier-three">GRADA PREFERENTE</div></div><button type="button" className="ticket-button secondary"><ImagePlus size={15}/> Cambiar mapa</button></div> : <div className="grid gap-3">{sampleEvents[0].prices.map((price) => <label key={price.zone}><span className="ticket-label">{price.zone} · capacidad 6,000</span><div className="flex gap-2"><input className="ticket-input" type="number" defaultValue={price.amount} /><select className="ticket-select w-28"><option>MXN</option></select></div></label>)}<label><span className="ticket-label">Límite por compra</span><input className="ticket-input" type="number" defaultValue="4" /></label></div>}
          <div className="mt-5 border-t border-slate-100 pt-4"><p className="mb-3 rounded-lg bg-[#f7f1fb] p-3 text-[10px] leading-relaxed text-[#654383]">Los cambios se muestran en esta vista previa. El backend TiDB del proyecto aún no tiene rutas de catálogo de eventos.</p>{saved && <p className="mb-3 text-xs font-bold text-emerald-700"><CheckCircle2 size={14} className="mr-1 inline" />Cambios guardados en la vista actual.</p>}<button className="ticket-button w-full" type="submit"><Save size={15} />Guardar y publicar</button></div>
        </form>
        <div className="grid content-start gap-4"><section className="ticket-card p-5"><h2 className="font-extrabold">Imagen del evento</h2><img className="mt-3 h-40 w-full rounded-lg object-cover" src={sampleEvents[eventIndex]?.image} alt="Portada del evento" /><button className="ticket-button secondary mt-3 w-full" type="button"><UploadCloud size={15} /> Cambiar imagen</button><p className="mt-2 text-[10px] text-slate-400">JPG o PNG · hasta 5 MB</p></section><section className="ticket-card p-5"><h2 className="font-extrabold">Publicación e inventario</h2><p className="mt-2 text-xs text-slate-500">Los cambios se publicarán al guardar esta vista previa.</p><div className="mt-4 flex justify-between text-xs"><span>Disponibles</span><strong>11,520</strong></div><div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-full w-1/2 rounded-full bg-[#75439a]" /></div></section></div>
      </div>
    </>}

    {section === 'orders' && <>
      <div className="ticket-card mb-4 flex flex-wrap items-center gap-3 p-4"><div className="relative min-w-56 flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input className="ticket-input pl-9" placeholder="Buscar orden o correo" value={search} onChange={(e) => setSearch(e.target.value)} /></div><select className="ticket-select w-auto"><option>“The Black Parade”</option><option>Todos los eventos</option></select><select className="ticket-select w-auto"><option>Hoy · 10:00–10:32</option><option>Últimos 7 días</option></select><button className="ticket-button" onClick={exportCsv}><ArrowDownToLine size={15}/>Exportar historial</button></div>
      <div className="dashboard-grid mb-4">{[['Órdenes confirmadas','6,240','12,000 boletos emitidos'],['Asientos bloqueados','480','462 reservas · 18 en gracia'],['Ventas duplicadas','0','Orden de legado verificado']].map(([label,value,note]) => <article className="ticket-card metric-card" key={label}><span>{label}</span><strong>{value}</strong><small className="text-[10px] text-slate-400">{note}</small></article>)}</div>
      <section className="ticket-card mb-4 overflow-x-auto"><div className="flex items-center justify-between px-5 py-4"><h2 className="font-extrabold">Órdenes confirmadas</h2><span className="text-[10px] text-slate-400">Total: 8,240 órdenes</span></div><table className="ticket-table min-w-[700px]"><thead><tr><th>Orden</th><th>Comprador</th><th>Confirmación</th><th>Boletos</th><th>Total MXN</th><th>Pago</th><th>Acción</th></tr></thead><tbody>{filteredOrders.map((order) => <tr key={order.id}><td>{order.id}</td><td>{order.email}</td><td>{order.time}</td><td>{order.quantity}</td><td>{money(order.total)}</td><td><span className="ticket-status">Confirmado</span></td><td><button className="text-xs font-bold text-[#75439a]">Ver boletos →</button></td></tr>)}</tbody></table>{filteredOrders.length === 0 && <p className="p-5 text-xs text-slate-500">Sin coincidencias.</p>}</section>
      <section className="ticket-card overflow-x-auto"><div className="flex items-center justify-between px-5 py-4"><h2 className="font-extrabold">Bloqueos activos</h2><span className="rounded-full bg-[#f3eafb] px-3 py-1 text-[10px] font-bold text-[#75439a]">Por orden de llegada</span></div><p className="px-5 text-[10px] text-slate-400">Cada asiento pertenece a una sola reserva. Al vencer el plazo, vuelve a estar disponible.</p><table className="ticket-table min-w-[750px]"><thead><tr><th>Reserva / orden</th><th>Asiento</th><th>Inicio</th><th>Vencimiento</th><th>Tiempo restante</th><th>Motivo</th></tr></thead><tbody>{holds.map((hold) => <tr key={hold.id}><td>{hold.id}</td><td>{hold.zone} · {hold.seat}</td><td>{hold.start}</td><td>{hold.end}</td><td className="font-bold text-amber-700">{hold.left}</td><td>{hold.reason}</td></tr>)}</tbody></table><p className="m-4 rounded-lg bg-emerald-50 p-3 text-[10px] text-emerald-700">Sin conflictos de asiento · liberación automática a la hora de Ciudad de México</p></section>
    </>}

    {section === 'backups' && <>
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"><ShieldCheck size={17}/><span><strong>Tus datos están protegidos</strong><br/>Respaldos automáticos al día · Registro continuo activo · Sin incidencias detectadas</span></div>
      <div className="admin-grid"><section className="ticket-card p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Ventas e inventario</h2><span className="ticket-status">En línea</span></div><div className="mt-4 grid gap-3 text-xs">{[['Última instantánea automática','Hoy, 03:00:00'],['Registro de seguridad','Activo'],['Ventana de recuperación','Últimos 7 días'],['Latencia de conexión','24 ms']].map(([a,b])=><div className="flex justify-between border-b border-slate-100 pb-2" key={a}><span className="text-slate-500">{a}</span><strong>{b}</strong></div>)}</div></section><section className="ticket-card p-5"><div className="flex items-center justify-between"><h2 className="font-extrabold">Catálogo y boletos</h2><span className="ticket-status">En línea</span></div><div className="mt-4 grid gap-3 text-xs">{[['Última instantánea automática','Hoy, 03:05:00'],['Registro continuo de cambios','Activo'],['Ventana de recuperación','Últimos 30 días'],['Latencia de conexión','32 ms']].map(([a,b])=><div className="flex justify-between border-b border-slate-100 pb-2" key={a}><span className="text-slate-500">{a}</span><strong>{b}</strong></div>)}</div></section></div>
      <section className="ticket-card mt-4 p-5"><h2 className="font-extrabold">Generar respaldo manual</h2><p className="mt-1 text-[11px] text-slate-500">Elige qué información quieres preparar para exportar.</p><div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]"><label><span className="ticket-label">Datos a exportar</span><select className="ticket-select"><option>Asientos y órdenes</option><option>Catálogo y boletos</option><option>Ventas e inventario</option></select></label><label><span className="ticket-label">Formato</span><select className="ticket-select"><option>CSV</option><option>JSON</option><option>PDF</option></select></label><label><span className="ticket-label">Momento del corte</span><select className="ticket-select"><option>Después de la preventa</option><option>Ahora</option></select></label><button className="ticket-button self-end" onClick={exportBackup}><Database size={15}/>Generar respaldo</button></div>{backupReady && <p className="mt-3 text-xs font-bold text-emerald-700">Respaldo de demostración descargado.</p>}<p className="mt-3 text-[10px] text-slate-400">Este CSV contiene datos de muestra. La conexión actual de TiDB se conserva; el backend todavía no incluye respaldos de eventos y boletos.</p></section>
      <section className="ticket-card mt-4 overflow-x-auto"><div className="flex items-center justify-between px-5 py-4"><h2 className="font-extrabold">Historial de respaldos</h2><button className="text-xs font-bold text-[#75439a]" onClick={() => window.location.reload()}><RefreshCw size={13} className="mr-1 inline"/>Actualizar</button></div><table className="ticket-table"><thead><tr><th>Respaldo</th><th>Creado</th><th>Tipo</th><th>Formato</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{[['Corte financiero · Preventa','Hoy, 10:15','Manual','CSV'],['Catálogo y boletos','Hoy, 08:45','Manual','JSON'],['Ventas e inventario','Hoy, 03:00','Automático','Instantánea']].map((row) => <tr key={row[0]}>{row.map((cell) => <td key={cell}>{cell}</td>)}<td><span className="ticket-status">Completado</span></td><td><button className="text-xs font-bold text-[#75439a]" onClick={exportCsv}><Download size={13} className="mr-1 inline"/>Descargar</button></td></tr>)}</tbody></table></section>
    </>}
  </TicketFrame>;
}

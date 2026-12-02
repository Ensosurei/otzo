'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { maxSeatPrice, maxZoneCapacity, type AdminEvent } from '@/lib/admin-event';
import { fallbackEventImage, groupByConcert, invalidateCatalog } from '@/lib/ticket-data';
import { ticketDateTime } from '@/lib/purchase-data';
import { usePermisos } from '@/lib/permisos';
import { parseCoverLink } from '@/lib/cover-link';
import { useToast } from '@/components/ticketotzo/Toasts';
import { AdminEventFilters } from '@/components/ticketotzo/AdminEventFilters';
import sections from '@/lib/stadium-sections.json';

const tabs = ['Eventos', 'Recintos', 'Tarifas'] as const;
type Tab = typeof tabs[number];
const mapZones = sections.map(section => section.name).sort((a, b) => a.localeCompare(b, 'es-MX'));

const blankEvent: AdminEvent = {
  id: '', title: '', artist: '', category: 'Música', description: '', startsAt: '', venue: '', city: '', image: '', prices: [],
};

function localTime(value: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function eventDraft(event: AdminEvent) {
  return { ...event, startsAt: localTime(event.startsAt) };
}

function loadsAsImage(url: string) {
  return new Promise<void>((resolve, reject) => {
    const image = new window.Image();
    const message = 'La imagen no cargó. Prueba con un enlace directo a la imagen.';
    const timer = window.setTimeout(() => finish(false), 8000);
    function finish(loaded: boolean) {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      if (loaded) resolve();
      else reject(new Error(message));
    }
    image.referrerPolicy = 'no-referrer';
    image.onload = () => finish(image.naturalWidth > 0);
    image.onerror = () => finish(false);
    image.src = url;
  });
}

export default function AdminEvents() {
  const notify = useToast();
  const { cargado, rol, esAdmin, servicioNoDisponible } = usePermisos();
  const allowed = esAdmin || rol === 'Auditor';
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [draft, setDraft] = useState<AdminEvent>(blankEvent);
  const [tab, setTab] = useState<Tab>('Eventos');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [priceZone, setPriceZone] = useState('');
  const [initialZone, setInitialZone] = useState('General B');
  const [initialCapacity, setInitialCapacity] = useState('');
  const [initialAmount, setInitialAmount] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newFunction, setNewFunction] = useState(false);
  const [checkingCover, setCheckingCover] = useState(false);
  const [verifiedCover, setVerifiedCover] = useState<{ input: string; url: string } | null>(null);
  const [brokenCover, setBrokenCover] = useState('');
  const savedImage = events.find(event => event.id === draft.id)?.image ?? '';
  const savedLink = savedImage ? parseCoverLink(savedImage) : null;
  const currentCover = verifiedCover?.input === draft.image ? verifiedCover.url : savedLink?.kind === 'image' ? savedLink.url : '';
  const selectedZone = priceZone || draft.prices?.[0]?.zone || 'General B';
  const selectedPrice = draft.prices?.find(item => item.zone === selectedZone);
  const zoneOptions = [...new Set([...(draft.prices ?? []).map(item => item.zone), ...(esAdmin ? mapZones : [])])];
  const concerts = groupByConcert(events);
  const selectedConcert = draft.seriesId ?? draft.id;
  const functions = concerts.get(selectedConcert) ?? [];

  const refresh = useCallback(async (selectId?: string) => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const response = await fetch('/api/admin/events', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const result: AdminEvent[] = await response.json();
      const selected = result.find(event => event.id === selectId) ?? result[0] ?? blankEvent;
      setEvents(result);
      setDraft(eventDraft(selected));
    } catch {
      setLoadFailed(true);
      notify('error', 'No pudimos cargar los eventos. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (cargado && allowed) void refresh();
  }, [cargado, allowed, refresh]);

  useEffect(() => {
    if (editorOpen && !loading) document.getElementById('event-editor-toolbar')?.scrollIntoView({ block: 'start' });
  }, [editorOpen, draft.id, loading]);

  function update<K extends keyof AdminEvent>(key: K, value: AdminEvent[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  function edit(event: AdminEvent, section: Tab = 'Eventos') {
    setDraft(eventDraft(event));
    setTab(section);
    setPriceZone('');
    setInitialZone('General B');
    setInitialCapacity('');
    setInitialAmount('');
    setConfirmDelete(false);
    setNewFunction(false);
    setEditorOpen(true);
    setVerifiedCover(null);
  }

  async function save(data: Record<string, unknown>) {
    setSaving(true);
    try {
      const response = await fetch('/api/admin/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) {
        notify('error', result.error || 'No pudimos guardar los cambios.');
        if (((data.action === 'event' && !data.id) || data.action === 'function') && result.id) {
          setNewFunction(false);
          setPriceZone(initialZone);
          setTab('Tarifas');
          await refresh(result.id);
        }
        return;
      }
      if (data.action === 'function') {
        setNewFunction(false);
        setTab('Tarifas');
        setPriceZone('');
      }
      notify('success', data.action === 'function' ? 'Función publicada.'
        : data.action === 'inventory' ? 'Aforo y tarifa actualizados.' : data.id ? 'Cambios guardados.' : 'Evento publicado.');
      invalidateCatalog();
      await refresh(result.id);
    } catch {
      notify('error', 'No pudimos guardar los cambios.');
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent() {
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/events?${new URLSearchParams({ evento: draft.id })}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No pudimos eliminar el evento.');
      setConfirmDelete(false);
      setEditorOpen(false);
      invalidateCatalog();
      await refresh();
      notify('success', functions.length > 1 ? 'Función eliminada del catálogo.' : 'Evento eliminado del catálogo.');
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'No pudimos eliminar el evento.');
    } finally {
      setSaving(false);
    }
  }

  async function checkCover(input: string): Promise<string> {
    if (verifiedCover?.input === input) return verifiedCover.url;
    setCheckingCover(true);
    try {
      const link = parseCoverLink(input.trim());
      if (!link) throw new Error('El enlace de la imagen no es válido.');
      let url: string;
      if (link.kind === 'album') {
        const response = await fetch('/api/admin/events', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'cover', image: input }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'No pudimos obtener la portada.');
        url = result.url;
      } else {
        url = link.url;
      }
      await loadsAsImage(url);
      setBrokenCover('');
      setVerifiedCover({ input, url });
      return url;
    } finally {
      setCheckingCover(false);
    }
  }

  function showCoverError(error: unknown) {
    notify('error', error instanceof Error ? error.message : 'No pudimos cargar la imagen.');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.artist.trim() || !draft.venue.trim() || !draft.city.trim() || !draft.startsAt) {
      notify('error', 'Completa el nombre, artista, recinto, ciudad y fecha antes de guardar.');
      return;
    }
    try {
      const input = draft.image.trim();
      const image = input && (input !== savedImage || savedLink?.kind === 'album') ? await checkCover(draft.image) : input;
      const inventory = draft.id ? {} : { initialZone, capacity: Number(initialCapacity), amount: Number(initialAmount) };
      await save({ ...draft, ...inventory, image, startsAt: new Date(draft.startsAt).toISOString(), action: 'event' });
    } catch (error) {
      showCoverError(error);
    }
  }

  return <TicketFrame admin>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="ticket-title">Gestión de eventos</h1>
      {esAdmin && <button className="ticket-button" type="button" disabled={loading || saving || checkingCover || loadFailed}
        onClick={() => edit(blankEvent)}><Plus size={16} /> Nuevo evento</button>}
    </div>
    {!cargado ? <p className="ticket-subtitle">Verificando acceso…</p> : servicioNoDisponible ? (
      <p className="ticket-subtitle" role="status">No pudimos verificar el acceso. Intenta de nuevo en unos minutos.</p>
    ) : !allowed ? (
      <p className="ticket-subtitle">Necesitas iniciar sesión con una cuenta autorizada.</p>
    ) : <>
      {!loading && !loadFailed && <section className="mt-6" aria-labelledby="admin-catalog">
        <h2 className="mb-3 font-extrabold" id="admin-catalog">Eventos del catálogo</h2>
        <AdminEventFilters events={[...concerts.values()].map(dates => dates[0])}>{filtered =>
          <div className="concert-grid">
            {filtered.map(event => <article className="ticket-card flex flex-col overflow-hidden" key={event.id}>
              <img className="aspect-[16/9] w-full object-cover" src={event.image || fallbackEventImage} alt="" />
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-extrabold">{event.title}</h3>
                <p className="text-sm text-slate-600">{event.artist}</p>
                <p className="mb-4 mt-2 text-xs text-slate-500">{event.venue} · {event.city}
                  {(concerts.get(event.seriesId ?? event.id)?.length ?? 0) > 1 && ` · ${concerts.get(event.seriesId ?? event.id)?.length} funciones`}</p>
                <button className="ticket-button secondary mt-auto self-start" type="button" disabled={saving || checkingCover}
                  aria-label={`${esAdmin ? 'Editar' : 'Ver'} ${event.title}`} onClick={() => edit(event)}>
                  {esAdmin ? 'Editar evento' : 'Ver detalles'}
                </button>
              </div>
            </article>)}
          </div>}
        </AdminEventFilters>
      </section>}
      {editorOpen && <div id="event-editor-toolbar" className="ticket-card my-5 flex scroll-mt-5 flex-wrap items-center justify-between gap-3 p-4">
        <nav aria-label="Secciones del evento" className="category-tabs">
          {tabs.filter(item => draft.id || item !== 'Tarifas').map(item => <button key={item} type="button" className={`category-tab ${item === tab ? 'active' : ''}`}
            aria-pressed={item === tab} onClick={() => setTab(item)}>{item}</button>)}
        </nav>
        <button className="ticket-button secondary ml-auto" type="button" disabled={saving || checkingCover}
          onClick={() => { setEditorOpen(false); setDraft(blankEvent); setVerifiedCover(null); document.getElementById('admin-catalog')?.scrollIntoView({ block: 'start' }); }}>
          <X size={15} /> {esAdmin ? 'Cancelar' : 'Cerrar'}
        </button>
      </div>}
      {loadFailed ? <button className="ticket-button secondary" type="button" onClick={() => void refresh()}>Reintentar</button>
        : loading ? <p className="ticket-subtitle">Cargando eventos…</p>
        : editorOpen && <div className="admin-grid">
          <section id="event-editor" className="ticket-card scroll-mt-5 p-5">
            <label><span className="ticket-label" id="admin-concert-label">Selecciona un evento</span>
              <select className="ticket-select mb-5" aria-labelledby="admin-concert-label" value={selectedConcert} disabled={saving || checkingCover} onChange={event => {
                const item = concerts.get(event.target.value)?.[0];
                edit(item ?? blankEvent);
              }}>
                {!draft.id && <option value="">{esAdmin ? 'Nuevo evento' : 'Sin eventos'}</option>}
                {[...concerts].map(([id, dates]) => <option value={id} key={id}>{dates[0].title}</option>)}
              </select>
            </label>
            {functions.length > 1 && <label>
              <span className="ticket-label" id="admin-function-label">Función</span>
              <select className="ticket-select mb-5" aria-labelledby="admin-function-label" value={draft.id} disabled={saving || checkingCover} onChange={event => {
                const item = functions.find(value => value.id === event.target.value);
                if (item) edit(item, tab);
              }}>
                {functions.map(item => <option key={item.id} value={item.id}>
                  {item.startsAt ? ticketDateTime(Date.parse(item.startsAt)) : 'Fecha por confirmar'}{item.published ? '' : ' · Sin publicar'}
                </option>)}
              </select>
            </label>}
            {tab === 'Tarifas' ? (
              <div className="grid gap-4">
                <h2 className="font-extrabold">Aforo y tarifa por zona</h2>
                {draft.prices === null ? <p className="text-sm">No se pudo consultar el inventario.</p> :
                  !zoneOptions.length ? <p className="text-sm">Este evento aún no tiene asientos asignados.</p> : <>
                    <label><span className="ticket-label">Zona</span>
                      <select className="ticket-select" value={selectedZone} disabled={saving} onChange={event => setPriceZone(event.target.value)}>
                        {zoneOptions.map(zone => <option value={zone} key={zone}>{zone}</option>)}
                      </select>
                    </label>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <StadiumMap prices={draft.prices} selected={selectedZone} includeEmpty={esAdmin} onSelect={saving ? undefined : setPriceZone} />
                    </div>
                    <form key={`${draft.id}:${selectedZone}:${selectedPrice?.capacity}:${selectedPrice?.amount}`} className="grid gap-3 sm:grid-cols-2" onSubmit={event => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      void save({ action: 'inventory', id: draft.id, zone: selectedZone, capacity: Number(form.get('capacity')), amount: Number(form.get('amount')) });
                    }}>
                      <label><span className="ticket-label">Aforo de la zona</span>
                        <input name="capacity" className="ticket-input" type="number" min={0} max={maxZoneCapacity}
                          defaultValue={selectedPrice?.capacity ?? 0} required readOnly={!esAdmin} disabled={saving} /></label>
                      <label><span className="ticket-label">Tarifa por asiento (MXN)</span>
                        <input name="amount" className="ticket-input" type="number" min={0} max={maxSeatPrice} step="0.01"
                          defaultValue={selectedPrice?.amount ?? 700} required readOnly={!esAdmin} disabled={saving} /></label>
                      {esAdmin && <button type="submit" className="ticket-button sm:col-span-2" disabled={saving}>Guardar aforo y tarifa</button>}
                    </form>
                  </>}
              </div>
            ) : <form className="grid gap-4" onSubmit={submit}>
              <fieldset className="grid gap-4" disabled={!esAdmin || saving || checkingCover}>
                {tab === 'Eventos' ? <>
                  {functions.length > 1 && <p className="ticket-subtitle">El nombre, artista, categoría, descripción e imagen se comparten entre las funciones.</p>}
                  <label><span className="ticket-label">Nombre del evento</span><input className="ticket-input" value={draft.title} onChange={event => update('title', event.target.value)} maxLength={160} required /></label>
                  <label><span className="ticket-label">Artista</span><input className="ticket-input" value={draft.artist} onChange={event => update('artist', event.target.value)} maxLength={160} required /></label>
                  <label><span className="ticket-label">Categoría</span><select className="ticket-select" value={draft.category} onChange={event => update('category', event.target.value as AdminEvent['category'])}>
                    <option>Música</option><option>Teatro</option><option>Cultura</option>
                  </select></label>
                  <label><span className="ticket-label">Descripción</span><textarea className="ticket-input min-h-24" value={draft.description} onChange={event => update('description', event.target.value)} maxLength={3000} /></label>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="min-w-48 flex-1"><span className="ticket-label">URL de la imagen</span><input type="url" className="ticket-input" value={draft.image} onChange={event => update('image', event.target.value)} maxLength={900} aria-describedby="cover-help" /></label>
                    {esAdmin && <button type="button" className="ticket-button secondary" disabled={!draft.image.trim()}
                      onClick={() => void checkCover(draft.image).then(() => notify('success', 'Imagen lista para guardar.')).catch(showCoverError)}>
                      Probar imagen
                    </button>}
                  </div>
                  <p className="text-xs text-slate-500" id="cover-help">Pega el enlace de la imagen que quieres usar.</p>
                </> : <div className="rounded-xl bg-slate-50 p-4">
                  <h2 className="font-extrabold">Plano del recinto</h2>
                  <StadiumMap prices={draft.prices ?? undefined} selected={draft.id ? undefined : initialZone}
                    includeEmpty={esAdmin && !draft.id} onSelect={esAdmin && !draft.id && !saving ? setInitialZone : undefined} />
                </div>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label><span className="ticket-label">Recinto</span><input className="ticket-input" value={draft.venue} onChange={event => update('venue', event.target.value)} maxLength={160} required /></label>
                  <label><span className="ticket-label">Ciudad</span><input className="ticket-input" value={draft.city} onChange={event => update('city', event.target.value)} maxLength={100} required /></label>
                </div>
                <label><span className="ticket-label">Fecha y hora local</span><input type="datetime-local" className="ticket-input" value={draft.startsAt} onChange={event => update('startsAt', event.target.value)} required /></label>
                {!draft.id && <div className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
                  <label className="sm:col-span-2"><span className="ticket-label">Zona inicial</span>
                    <select className="ticket-select" value={initialZone} onChange={event => setInitialZone(event.target.value)}>
                      {mapZones.map(zone => <option value={zone} key={zone}>{zone}</option>)}
                    </select>
                  </label>
                  <label><span className="ticket-label">Aforo de la zona</span>
                    <input className="ticket-input" type="number" min={1} max={maxZoneCapacity} value={initialCapacity}
                      onChange={event => setInitialCapacity(event.target.value)} required />
                  </label>
                  <label><span className="ticket-label">Tarifa por asiento (MXN)</span>
                    <input className="ticket-input" type="number" min={0} max={maxSeatPrice} step="0.01" value={initialAmount}
                      onChange={event => setInitialAmount(event.target.value)} required />
                  </label>
                </div>}
              </fieldset>
              {esAdmin && <button type="submit" className="ticket-button" disabled={saving || checkingCover}>
                <Save size={15} /> {checkingCover ? 'Comprobando imagen…' : saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Publicar evento'}
              </button>}
            </form>}
          </section>
          <aside className="ticket-card self-start p-5">
            <h2 className="font-extrabold">Imagen del evento</h2>
            {draft.image && currentCover && brokenCover !== currentCover ? <img src={currentCover} alt="Portada del evento" referrerPolicy="no-referrer"
              onError={() => setBrokenCover(currentCover)} className="mt-3 h-40 w-full rounded-lg object-cover" />
              : <p className="mt-3 text-sm text-slate-500">{draft.image ? 'Comprueba el enlace para ver la portada.' : 'Sin portada'}</p>}
            <p className="mt-4 text-sm text-slate-600">{draft.prices === null ? 'Inventario no disponible' : `${draft.prices.reduce((total, item) => total + item.available, 0)} asientos disponibles`}</p>
            {esAdmin && draft.id && draft.published && <div className="mt-4 border-t border-slate-200 pt-4">
              {newFunction ? <form className="grid gap-3" onSubmit={event => {
                event.preventDefault();
                const startsAt = new Date(String(new FormData(event.currentTarget).get('startsAt')));
                if (Number.isNaN(startsAt.getTime())) return;
                void save({ action: 'function', id: draft.id, startsAt: startsAt.toISOString() });
              }}>
                <p className="text-sm">Se copiarán el aforo y las tarifas de la función actual. Los asientos de la nueva función estarán disponibles.</p>
                <label><span className="ticket-label">Fecha y hora de la nueva función</span>
                  <input className="ticket-input" type="datetime-local" name="startsAt" required disabled={saving} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className="ticket-button" disabled={saving || checkingCover}>Publicar función</button>
                  <button type="button" className="ticket-button secondary" disabled={saving} onClick={() => setNewFunction(false)}>Cerrar</button>
                </div>
              </form> : <button className="ticket-button secondary" type="button" disabled={saving || checkingCover} onClick={() => setNewFunction(true)}>
                <Plus size={15} /> Añadir función
              </button>}
            </div>}
            {esAdmin && draft.id && <div className="mt-4 border-t border-slate-200 pt-4">
              {confirmDelete ? <div role="group" aria-label="Confirmar eliminación del evento" className="grid gap-3">
                <p className="text-sm">{functions.length > 1 ? 'Esta función se retirará del catálogo.' : 'El evento se retirará del catálogo.'} Las órdenes existentes se conservarán.</p>
                <div className="flex flex-wrap gap-2">
                  <button className="ticket-button secondary" type="button" disabled={saving} onClick={() => setConfirmDelete(false)}>Conservar evento</button>
                  <button className="ticket-button secondary" type="button" disabled={saving} onClick={() => void removeEvent()}>Confirmar eliminación</button>
                </div>
              </div> : <button className="ticket-button secondary" type="button" disabled={saving || checkingCover} onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> {functions.length > 1 ? 'Eliminar función' : 'Eliminar evento'}
              </button>}
            </div>}
          </aside>
        </div>}
    </>}
  </TicketFrame>;
}

'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Save } from 'lucide-react';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { ZonePicker } from '@/components/ticketotzo/ZonePicker';
import type { AdminEvent } from '@/lib/admin-event';
import { fallbackEventImage, invalidateCatalog, preferredZone } from '@/lib/ticket-data';
import { usePermisos } from '@/lib/permisos';

const tabs = ['Eventos', 'Recintos', 'Tarifas'] as const;
type Tab = typeof tabs[number];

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

export default function AdminEvents() {
  const { cargado, rol, esAdmin } = usePermisos();
  const allowed = esAdmin || rol === 'Auditor';
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [draft, setDraft] = useState<AdminEvent>(blankEvent);
  const [tab, setTab] = useState<Tab>('Eventos');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [priceZone, setPriceZone] = useState('');
  const selectedPrice = draft.prices?.find(item => item.zone === preferredZone(draft.prices ?? [], priceZone));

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
      setNotice('No pudimos cargar los eventos. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cargado && allowed) void refresh();
  }, [cargado, allowed, refresh]);

  function update<K extends keyof AdminEvent>(key: K, value: AdminEvent[K]) {
    setDraft(current => ({ ...current, [key]: value }));
    setNotice('');
  }

  function edit(event: AdminEvent) {
    setDraft(eventDraft(event));
    setTab('Eventos');
    setPriceZone('');
    setNotice('');
    document.getElementById('event-editor')?.scrollIntoView({ block: 'start' });
  }

  async function save(data: Record<string, unknown>) {
    setSaving(true);
    setNotice('');
    try {
      const response = await fetch('/api/admin/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error || 'No pudimos guardar los cambios.');
        return;
      }
      setNotice('Cambios guardados.');
      invalidateCatalog();
      await refresh(result.id);
    } catch {
      setNotice('No pudimos guardar los cambios.');
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.artist.trim() || !draft.venue.trim() || !draft.city.trim() || !draft.startsAt) {
      setNotice('Completa el nombre, artista, recinto, ciudad y fecha antes de guardar.');
      return;
    }
    void save({ ...draft, startsAt: new Date(draft.startsAt).toISOString(), action: 'event' });
  }

  return <TicketFrame admin>
    <h1 className="ticket-title">Gestión de eventos</h1>
    {!cargado ? <p className="ticket-subtitle">Verificando acceso…</p> : !allowed ? (
      <p className="ticket-subtitle">Necesitas iniciar sesión con una cuenta autorizada.</p>
    ) : <>
      {!loading && !loadFailed && <section className="mt-6" aria-labelledby="admin-catalog">
        <h2 className="mb-3 font-extrabold" id="admin-catalog">Eventos del catálogo</h2>
        {events.length === 0 ? <p className="ticket-subtitle">Aún no hay eventos registrados.</p> :
          <div className="concert-grid">
            {events.map(event => <article className="ticket-card flex flex-col overflow-hidden" key={event.id}>
              <img className="aspect-[16/9] w-full object-cover" src={event.image || fallbackEventImage} alt="" />
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-extrabold">{event.title}</h3>
                <p className="text-sm text-slate-600">{event.artist}</p>
                <p className="mb-4 mt-2 text-xs text-slate-500">{event.venue} · {event.city}</p>
                <button className="ticket-button secondary mt-auto self-start" type="button" disabled={saving}
                  aria-label={`${esAdmin ? 'Editar' : 'Ver'} ${event.title}`} onClick={() => edit(event)}>
                  {esAdmin ? 'Editar evento' : 'Ver detalles'}
                </button>
              </div>
            </article>)}
          </div>}
      </section>}
      <div className="ticket-card my-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <nav aria-label="Secciones del evento" className="category-tabs">
          {tabs.map(item => <button key={item} type="button" className={`category-tab ${item === tab ? 'active' : ''}`}
            aria-pressed={item === tab} onClick={() => { setNotice(''); setTab(item); }}>{item}</button>)}
        </nav>
        {esAdmin && <button className="ticket-button" type="button" disabled={loading || saving || loadFailed}
          onClick={() => edit(blankEvent)}><Plus size={16} /> Nuevo evento</button>}
      </div>
      {notice && <p className="mb-3 text-sm" role="status">{notice}</p>}
      {loadFailed ? <button className="ticket-button secondary" type="button" onClick={() => void refresh()}>Reintentar</button>
        : loading ? <p className="ticket-subtitle">Cargando eventos…</p>
        : <div className="admin-grid">
          <section id="event-editor" className="ticket-card scroll-mt-5 p-5">
            <label><span className="ticket-label">Selecciona un evento</span>
              <select className="ticket-select mb-5" value={draft.id} disabled={saving} onChange={event => {
                const item = events.find(value => value.id === event.target.value);
                setDraft(item ? eventDraft(item) : blankEvent);
                setPriceZone('');
                setNotice('');
              }}>
                {!draft.id && <option value="">{esAdmin ? 'Nuevo evento' : 'Sin eventos'}</option>}
                {events.map(event => <option value={event.id} key={event.id}>{event.title}</option>)}
              </select>
            </label>
            {tab === 'Tarifas' ? (
              <div className="grid gap-4">
                <h2 className="font-extrabold">Tarifas por zona</h2>
                {draft.prices === null ? <p className="text-sm">No se pudo consultar el inventario.</p> :
                  !draft.prices.length ? <p className="text-sm">Este evento aún no tiene asientos asignados.</p> : <>
                    <ZonePicker prices={draft.prices} selected={selectedPrice?.zone ?? ''} onSelect={setPriceZone} />
                    {selectedPrice && <form key={`${draft.id}:${selectedPrice.zone}`} className="flex flex-wrap items-end gap-3" onSubmit={event => {
                      event.preventDefault();
                      void save({ action: 'price', id: draft.id, zone: selectedPrice.zone, amount: Number(new FormData(event.currentTarget).get('amount')) });
                    }}>
                      <label className="min-w-36 flex-1"><span className="ticket-label">Tarifa de {selectedPrice.zone} (MXN)</span>
                        <input name="amount" className="ticket-input" type="number" min="0" max="99999999.99" step="0.01"
                          defaultValue={selectedPrice.amount} required readOnly={!esAdmin || selectedPrice.available === 0} /></label>
                      {esAdmin && <button type="submit" className="ticket-button" disabled={saving || selectedPrice.available === 0}>Guardar tarifa</button>}
                    </form>}
                  </>}
              </div>
            ) : <form className="grid gap-4" onSubmit={submit}>
              <fieldset className="grid gap-4" disabled={!esAdmin || saving}>
                {tab === 'Eventos' ? <>
                  <label><span className="ticket-label">Nombre del evento</span><input className="ticket-input" value={draft.title} onChange={event => update('title', event.target.value)} maxLength={160} required /></label>
                  <label><span className="ticket-label">Artista</span><input className="ticket-input" value={draft.artist} onChange={event => update('artist', event.target.value)} maxLength={160} required /></label>
                  <label><span className="ticket-label">Categoría</span><select className="ticket-select" value={draft.category} onChange={event => update('category', event.target.value as AdminEvent['category'])}>
                    <option>Música</option><option>Teatro</option><option>Cultura</option>
                  </select></label>
                  <label><span className="ticket-label">Descripción</span><textarea className="ticket-input min-h-24" value={draft.description} onChange={event => update('description', event.target.value)} maxLength={3000} /></label>
                  <label><span className="ticket-label">URL de la imagen</span><input type="url" className="ticket-input" value={draft.image} onChange={event => update('image', event.target.value)} maxLength={900} /></label>
                </> : <div className="rounded-xl bg-slate-50 p-4">
                  <h2 className="font-extrabold">Plano del recinto</h2>
                  <StadiumMap prices={draft.prices ?? undefined} />
                </div>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label><span className="ticket-label">Recinto</span><input className="ticket-input" value={draft.venue} onChange={event => update('venue', event.target.value)} maxLength={160} required /></label>
                  <label><span className="ticket-label">Ciudad</span><input className="ticket-input" value={draft.city} onChange={event => update('city', event.target.value)} maxLength={100} required /></label>
                </div>
                <label><span className="ticket-label">Fecha y hora local</span><input type="datetime-local" className="ticket-input" value={draft.startsAt} onChange={event => update('startsAt', event.target.value)} required /></label>
              </fieldset>
              {esAdmin && <button type="submit" className="ticket-button" disabled={saving}>
                <Save size={15} /> {saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Publicar evento'}
              </button>}
            </form>}
          </section>
          <aside className="ticket-card self-start p-5">
            <h2 className="font-extrabold">Imagen del evento</h2>
            {draft.image ? <img src={draft.image} alt="Portada del evento" className="mt-3 h-40 w-full rounded-lg object-cover" />
              : <p className="mt-3 text-sm text-slate-500">Sin portada</p>}
            <p className="mt-4 text-sm text-slate-600">{draft.prices === null ? 'Inventario no disponible' : `${draft.prices.reduce((total, item) => total + item.available, 0)} asientos disponibles`}</p>
          </aside>
        </div>}
    </>}
  </TicketFrame>;
}

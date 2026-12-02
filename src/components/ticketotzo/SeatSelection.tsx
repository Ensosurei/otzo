'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Armchair, X } from 'lucide-react';
import { ZonePicker } from '@/components/ticketotzo/ZonePicker';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { useToast } from '@/components/ticketotzo/Toasts';
import { PurchaseCountdown, useCountdown } from '@/components/ticketotzo/PurchaseCountdown';
import { getEvent, invalidateCatalog, money, readSeats, type EventSeat, type TicketEvent } from '@/lib/ticket-data';

type SeatChoice = EventSeat & { zone: string };

export function SeatSelection({ eventId }: { eventId: string }) {
  const router = useRouter();
  const notify = useToast();
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [zone, setZone] = useState('');
  const [seats, setSeats] = useState<EventSeat[]>([]);
  const [choices, setChoices] = useState<SeatChoice[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const seconds = useCountdown(deadline);
  const request = useRef<{ selection: string; id: string } | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    let active = true;
    getEvent(eventId).then(result => {
      if (active) setEvent(result);
    }).catch(() => {
      if (active) setMessage('No pudimos cargar el evento.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [eventId]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/purchase?seleccion=${encodeURIComponent(eventId)}`, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const result = await response.json();
        if (!controller.signal.aborted && result.expiresAt > Date.now()) setDeadline(current => current ?? result.expiresAt);
      }).catch(() => {});
    return () => controller.abort();
  }, [eventId]);

  useEffect(() => {
    if (!zone) return;
    const controller = new AbortController();
    readSeats(eventId, zone, controller.signal).then(items => {
      if (controller.signal.aborted) return;
      setSeats(items);
      setUnavailable(false);
      setChoices(current => current.filter(seat => seat.zone !== zone || items.some(item => item.id === seat.id && item.available)));
      setMessage(items.some(item => item.available) ? '' : 'No quedan asientos en esta zona.');
    }).catch(() => {
      if (!controller.signal.aborted) { setUnavailable(true); setMessage('No pudimos consultar los asientos.'); }
    });
    return () => controller.abort();
  }, [eventId, zone, retry]);

  async function toggleSeat(seat: EventSeat, chosen: boolean) {
    if (chosen) {
      setChoices(current => current.filter(item => item.id !== seat.id));
      return;
    }
    if (busy || seconds === 0) return;
    if (deadline === null) {
      setBusy(true);
      try {
        const response = await fetch('/api/purchase', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'start-selection', eventId }),
        });
        if (response.status === 401) {
          setNeedsLogin(true);
          notify('error', 'Inicia sesión para elegir tus asientos.');
          return;
        }
        if (!response.ok) throw new Error();
        const result = await response.json();
        setDeadline(result.expiresAt);
      } catch {
        notify('error', 'No pudimos iniciar tu selección. Inténtalo de nuevo.');
        return;
      } finally {
        setBusy(false);
      }
    }
    setChoices(current => current.length < 4 && !current.some(item => item.id === seat.id) ? [...current, { ...seat, zone }] : current);
  }

  async function reserve() {
    if (!choices.length || seconds === null || seconds === 0 || busy || (unavailable && !request.current)) return;
    const ids = choices.map(seat => seat.id).sort();
    const selection = ids.join(',');
    if (request.current?.selection !== selection) request.current = { selection, id: crypto.randomUUID() };
    leaving.current = false;
    setBusy(true);
    try {
      const response = await fetch('/api/purchase', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reserve', eventId, ids, requestId: request.current.id }),
      });
      if (leaving.current) return;
      if (response.status === 401) {
        setNeedsLogin(true);
        notify('error', 'Inicia sesión para conservar tu apartado.');
        return;
      }
      const result = await response.json();
      if (leaving.current) return;
      if (response.status === 410) {
        setDeadline(Date.now());
        notify('error', 'Tu tiempo de selección terminó.');
        return;
      }
      if (response.status === 409) {
        setChoices(current => current.filter(seat => !result.rejected.includes(seat.id)));
        request.current = null;
        setRetry(value => value + 1);
        notify('error', 'Algunos asientos ya se ocuparon. Elige otros lugares.');
        return;
      }
      if (!response.ok) throw new Error();
      if (result.rejected.length) notify('error', 'Algunos lugares se ocuparon. Apartamos los demás.');
      invalidateCatalog();
      router.replace(`/checkout?orden=${encodeURIComponent(result.code)}`);
    } catch {
      if (leaving.current) return;
      setUnavailable(true);
      notify('error', 'No pudimos verificar el apartado. Intenta otra vez.');
    } finally {
      setBusy(false);
    }
  }

  if (!event) return <TicketFrame><div className="purchase-enter">
    <h1 className="ticket-title">Elige tus asientos</h1>
    <p className="ticket-subtitle">{loading ? 'Cargando el evento…' : message || 'Evento no disponible.'}</p>
    <Link href="/inicio" className="ticket-button secondary mt-4">Volver a eventos</Link>
  </div></TicketFrame>;
  const total = choices.reduce((sum, seat) => sum + Math.round(seat.amount * 100), 0) / 100;

  return <TicketFrame leaveWarning={(choices.length || busy) && seconds !== 0
    ? 'Se perderá tu selección de asientos si sales antes de continuar al pago.'
    : undefined} onLeave={() => { leaving.current = true; }}><div className="purchase-enter">
    <p className="ticket-eyebrow">Compra · Paso 1 de 2</p>
    <h1 className="ticket-title">Elige tus asientos</h1>
    <p className="ticket-subtitle mb-5">{event.title}</p>
    {seconds !== null && <PurchaseCountdown seconds={seconds} label="Tiempo para completar tu compra" />}
    <div className="admin-grid">
      <section className="ticket-card p-5">
        <h2 className="font-extrabold">Encuentra tu lugar</h2>
        <ZonePicker prices={event.prices} selected={zone} onSelect={value => {
          if (busy || value === zone) return;
          setZone(value);
          setSeats([]);
          setUnavailable(false);
          setMessage('Consultando asientos…');
        }} />
        {zone && <div className="mt-4 border-t border-slate-100 pt-4">
          <h3 className="font-extrabold">{zone}</h3>
          {message && <p className="mt-1 text-sm text-slate-500" role="status">{message}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {seats.map(seat => {
              const chosen = choices.some(item => item.id === seat.id);
              return <button className="seat-option" key={seat.id} type="button" aria-pressed={chosen}
                disabled={busy || unavailable || seconds === 0 || !seat.available || (!chosen && choices.length === 4)}
                onClick={() => void toggleSeat(seat, chosen)}>
                <Armchair size={17} aria-hidden /> <strong>{seat.label}</strong><span>{money(seat.amount)}</span>
              </button>;
            })}
          </div>
          {unavailable && !request.current && <button className="ticket-button secondary mt-3" type="button" onClick={() => setRetry(value => value + 1)}>Volver a consultar</button>}
        </div>}
      </section>
      <aside className="ticket-card self-start p-5 sm:sticky sm:top-4">
        <h2 className="font-extrabold">Tu selección</h2>
        <p className="ticket-subtitle" aria-live="polite">{choices.length} de 4 asientos</p>
        {!choices.length && <p className="mt-4 text-sm text-slate-500">Elige una zona y añade tus asientos.</p>}
        <ul className="my-3 divide-y divide-slate-100">
          {choices.map(seat => <li key={seat.id} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span>{seat.zone} · <strong>{seat.label}</strong></span>
            <span className="ml-auto whitespace-nowrap">{money(seat.amount)}</span>
            <button type="button" className="icon-button" aria-label={`Quitar ${seat.zone} ${seat.label}`} disabled={busy || unavailable}
              onClick={() => setChoices(current => current.filter(item => item.id !== seat.id))}><X size={14} /></button>
          </li>)}
        </ul>
        <p className="flex justify-between gap-3 border-t border-slate-100 pt-4 font-extrabold"><span>Total</span><span>{money(total)} MXN</span></p>
        <button type="button" className="ticket-button mt-4 w-full"
          disabled={busy || !choices.length || seconds === null || seconds === 0 || (unavailable && !request.current)} onClick={() => void reserve()}>
          {busy ? 'Apartando…' : unavailable ? 'Verificar apartado' : 'Continuar al pago'} <ArrowRight size={16} aria-hidden />
        </button>
        {needsLogin && <Link className="ticket-button secondary mt-3 w-full"
          href={`/login?${new URLSearchParams({ continuar: `/checkout?evento=${encodeURIComponent(eventId)}` })}`}>Iniciar sesión</Link>}
        {seconds === 0 && <button className="ticket-button secondary mt-3 w-full" type="button" onClick={() => {
          setDeadline(null); setChoices([]); request.current = null; setRetry(value => value + 1);
        }}>Empezar otra selección</button>}
      </aside>
    </div>
  </div></TicketFrame>;
}

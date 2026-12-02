'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { ZonePicker } from '@/components/ticketotzo/ZonePicker';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { useToast } from '@/components/ticketotzo/Toasts';
import { PurchaseCountdown, useCountdown } from '@/components/ticketotzo/PurchaseCountdown';
import { SeatRows } from '@/components/ticketotzo/SeatRows';
import { CancelPurchase } from '@/components/ticketotzo/CancelPurchase';
import { maxTicketsPerEvent, ticketDateTime } from '@/lib/purchase-data';
import { purchaseContinuation, purchaseLogin } from '@/lib/purchase-login';
import { getEvent, invalidateCatalog, money, readSeats, type EventSeat, type TicketEvent } from '@/lib/ticket-data';

type SeatChoice = EventSeat & { zone: string };

export function SeatSelection({ eventId }: { eventId: string }) {
  const router = useRouter();
  const notify = useToast();
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [zone, setZone] = useState('');
  const [seats, setSeats] = useState<EventSeat[]>([]);
  const [choices, setChoices] = useState<SeatChoice[]>([]);
  const [limit, setLimit] = useState(maxTicketsPerEvent);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [clockError, setClockError] = useState(false);
  const [clockRetry, setClockRetry] = useState(0);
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
    if (!event) return;
    const controller = new AbortController();
    fetch('/api/purchase', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ action: 'start-selection', eventId }),
    })
      .then(async response => {
        if (controller.signal.aborted) return;
        if (response.status === 401) { setNeedsLogin(true); return; }
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) {
          setDeadline(result.expiresAt);
          setLimit(result.remaining);
        }
      }).catch(() => {
        if (!controller.signal.aborted) setClockError(true);
      });
    return () => controller.abort();
  }, [event, eventId, clockRetry]);

  useEffect(() => {
    if (seconds !== 0 || busy || cancelling || leaving.current) return;
    notify('error', 'Terminó el tiempo para elegir tus asientos.');
    router.replace(`/eventos/${encodeURIComponent(eventId)}`);
  }, [seconds, busy, cancelling, eventId, notify, router]);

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

  function toggleSeat(seat: EventSeat, chosen: boolean) {
    if (chosen) {
      setChoices(current => current.filter(item => item.id !== seat.id));
      return;
    }
    if (busy || cancelling || seconds === null || seconds === 0) return;
    setChoices(current => current.length < limit && !current.some(item => item.id === seat.id) ? [...current, { ...seat, zone }] : current);
  }

  async function reserve() {
    if (!choices.length || seconds === null || seconds === 0 || busy || cancelling || (unavailable && !request.current)) return;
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
        if (typeof result.remaining === 'number') {
          setLimit(result.remaining);
          setChoices(current => current.slice(0, result.remaining));
          request.current = null;
          setUnavailable(false);
          notify('error', result.error);
          return;
        }
        setChoices(current => current.filter(seat => !result.rejected.includes(seat.id)));
        request.current = null;
        setRetry(value => value + 1);
        notify('error', 'Algunos asientos ya se ocuparon. Elige otros lugares.');
        return;
      }
      if (!response.ok) throw new Error();
      if (result.rejected.length) notify('error', 'Algunos lugares se ocuparon. Apartamos los demás.');
      invalidateCatalog();
      leaving.current = true;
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

  return <TicketFrame leaveWarning={deadline !== null && seconds !== 0
    ? 'Se perderá tu selección de asientos si sales antes de continuar al pago.'
    : undefined} onLeave={() => { leaving.current = true; }}><div className="purchase-enter">
    <p className="ticket-eyebrow">Compra · Paso 1 de 2</p>
    <h1 className="ticket-title">Elige tus asientos</h1>
    <p className="ticket-subtitle mb-5">{event.title}{event.startsAt ? ` · ${ticketDateTime(event.startsAt)}` : ''}</p>
    {seconds !== null && <PurchaseCountdown seconds={seconds} label="Tiempo para elegir tus asientos" />}
    {clockError && <div className="mb-4">
      <p className="ticket-subtitle" role="status">No pudimos iniciar el temporizador.</p>
      <button className="ticket-button secondary mt-2" type="button" onClick={() => { setClockError(false); setClockRetry(value => value + 1); }}>Reintentar</button>
    </div>}
    <div className="admin-grid">
      <section className="ticket-card p-5">
        <h2 className="font-extrabold">Encuentra tu lugar</h2>
        <ZonePicker prices={event.prices} selected={zone} onSelect={value => {
          if (busy || cancelling || value === zone) return;
          setZone(value);
          setSeats([]);
          setUnavailable(false);
          setMessage('Consultando asientos…');
        }} />
        {zone && <div className="mt-4 border-t border-slate-100 pt-4">
          <h3 className="font-extrabold">{zone}</h3>
          {message && <p className="mt-1 text-sm text-slate-500" role="status">{message}</p>}
          <SeatRows key={zone} seats={seats} selected={new Set(choices.map(item => item.id))} limit={limit}
            disabled={busy || cancelling || unavailable || seconds === null || seconds === 0} onToggle={toggleSeat} />
          {unavailable && !request.current && <button className="ticket-button secondary mt-3" type="button" onClick={() => setRetry(value => value + 1)}>Volver a consultar</button>}
        </div>}
      </section>
      <aside className="ticket-card self-start p-5 sm:sticky sm:top-4">
        <h2 className="font-extrabold">Tu selección</h2>
        <p className="ticket-subtitle" aria-live="polite">{choices.length} de {limit} asientos</p>
        {limit === 0 && <p className="mt-3 text-sm">Ya alcanzaste el límite de {maxTicketsPerEvent} boletos para esta función entre tus entradas y apartados activos.</p>}
        {limit > 0 && limit < maxTicketsPerEvent && <p className="mt-3 text-sm">Tus entradas y apartados activos cuentan para el límite de {maxTicketsPerEvent} boletos.</p>}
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
          disabled={busy || cancelling || !choices.length || seconds === null || seconds === 0 || (unavailable && !request.current)} onClick={() => void reserve()}>
          {busy ? 'Apartando…' : unavailable ? 'Verificar apartado' : 'Continuar al pago'} <ArrowRight size={16} aria-hidden />
        </button>
        {needsLogin && <Link className="ticket-button secondary mt-3 w-full"
          href={purchaseLogin(purchaseContinuation('/checkout', { evento: eventId }))}>Iniciar sesión</Link>}
        <CancelPurchase target={needsLogin ? null : { eventId }} disabled={busy || (!needsLogin && !clockError && deadline === null)}
          cancelling={cancelling} onCancelling={setCancelling} onCancelled={() => { leaving.current = true; }} />
      </aside>
    </div>
  </div></TicketFrame>;
}

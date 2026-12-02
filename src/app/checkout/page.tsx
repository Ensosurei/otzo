'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { useToast } from '@/components/ticketotzo/Toasts';
import { getEvent, money, invalidateCatalog } from '@/lib/ticket-data';
import type { TicketOrder } from '@/lib/purchase-data';

export default function CheckoutPage() {
  const notify = useToast();
  const [order, setOrder] = useState<TicketOrder | null>(null);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [method, setMethod] = useState<'approve' | 'decline'>('approve');
  const [message, setMessage] = useState('Consultando selección…');
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const refresh = useCallback(async (id: string, signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/purchase?orden=${encodeURIComponent(id)}`, { cache: 'no-store', signal });
      if (!response.ok) {
        setUnavailable(response.status === 503);
        const result = await response.json();
        setMessage(result.error || 'No pudimos consultar tu orden.');
        return;
      }
      setOrder(await response.json());
      setUnavailable(false);
      setMessage('');
    } catch {
      if (signal?.aborted) return;
      setUnavailable(true);
      setMessage('No pudimos consultar tu orden. Intenta de nuevo.');
    }
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('orden') ?? '';
    setCode(id);
    if (!id) { setMessage('Selecciona tus asientos para continuar.'); return; }
    const controller = new AbortController();
    void refresh(id, controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const eventId = order?.eventId;
  useEffect(() => {
    if (eventId) void getEvent(eventId).then(event => setTitle(event?.title ?? '')).catch(() => {});
  }, [eventId]);

  const expiresAt = order?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const update = () => setSeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const pendingTicket = order?.status === 'PAID' && !order.ticketsReady;
  useEffect(() => {
    if (!code || !pendingTicket) return;
    const timer = window.setInterval(() => void refresh(code), 15_000);
    return () => window.clearInterval(timer);
  }, [code, pendingTicket, refresh]);

  async function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (!order || seconds === 0 || busy || unavailable) return;
    setBusy(true);
    try {
      const response = await fetch('/api/purchase', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: method, code }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setOrder(result);
      if (result.status === 'PAID') {
        invalidateCatalog();
        notify('success', 'Compra de prueba confirmada.');
      } else if (result.status === 'PAYMENT_RETRY') {
        setMethod('approve');
        notify('error', 'El pago fue rechazado. Tu selección sigue apartada.');
      }
    } catch {
      setUnavailable(true);
      setMessage('No pudimos confirmar la compra de prueba. No se aplicó ningún cargo.');
      notify('error', 'No pudimos confirmar la operación. Vuelve a consultar tu orden.');
    } finally {
      setBusy(false);
    }
  }

  if (order?.status === 'PAID') return <TicketFrame>
    <section className="ticket-card mx-auto max-w-xl p-6">
      <h1 className="ticket-title">Compra de prueba confirmada</h1>
      <p className="ticket-subtitle my-3 break-all">Folio {order.code}</p>
      {pendingTicket && <p role="status">Tu boleto digital se está sincronizando. Conserva tu folio.</p>}
      <Link href="/boletos" className="ticket-button mt-5">Ver mis entradas</Link>
    </section>
  </TicketFrame>;

  if (!order) return <TicketFrame>
    <p role="status" className="mt-8 text-slate-600">{message}</p>
    {unavailable && code && <button className="ticket-button secondary mt-3" onClick={() => void refresh(code)}>Volver a consultar</button>}
    <Link href="/inicio" className="mt-4 block text-sm font-semibold text-[#75439a]">Volver al catálogo</Link>
  </TicketFrame>;

  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const valid = order.status === 'RESERVED' || order.status === 'PAYMENT_RETRY';
  return <TicketFrame>
    <h1 className="ticket-title">Resumen de compra</h1>
    <form onSubmit={submit} className="ticket-card mt-6 max-w-xl p-6">
      <h2 className="text-lg font-extrabold">{title || 'Tu selección'}</h2>
      <dl className="mt-5 space-y-2 border-y border-slate-100 py-4">
        {order.seats.map(seat => <div key={seat.id} className="flex justify-between text-sm">
          <dt>{seat.zone} · {seat.label}</dt><dd>{money(seat.amount)} MXN</dd>
        </div>)}
      </dl>
      <p className="mt-4 flex justify-between font-extrabold"><span>Total</span><span>{money(order.total)} MXN</span></p>
      <p className="mt-4 text-sm text-[#533073]">{valid && seconds ? `Tu apartado vence en ${time}` : 'El apartado ha vencido.'}</p>
      {order.status === 'PAYMENT_RETRY' && <p className="mt-2 text-sm">Tu selección sigue apartada. Puedes elegir otro método de prueba.</p>}
      {message && <p className="mt-2 text-sm" role="status">{message}</p>}
      {valid && seconds > 0 && <label className="mt-4 block">
        <span className="ticket-label">Método de pago de prueba</span>
        <select className="ticket-select" value={method} disabled={busy || unavailable} onChange={event => setMethod(event.target.value as 'approve' | 'decline')}>
          <option value="approve">Tarjeta de prueba aprobada</option><option value="decline">Tarjeta de prueba rechazada</option>
        </select>
      </label>}
      <button className="ticket-button mt-5" type="submit" disabled={!valid || busy || unavailable || seconds === 0}>{busy ? 'Confirmando…' : 'Confirmar compra de prueba'}</button>
      {unavailable && <button type="button" className="ticket-button secondary mt-3 sm:ml-3" onClick={() => void refresh(code)}>Volver a consultar</button>}
      <p className="mt-3 text-xs text-slate-500">La compra de prueba no genera cargos.</p>
    </form>
  </TicketFrame>;
}

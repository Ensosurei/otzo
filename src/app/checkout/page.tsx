'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CircleCheck, Clock3, CreditCard, LockKeyhole } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { useToast } from '@/components/ticketotzo/Toasts';
import { SeatSelection } from '@/components/ticketotzo/SeatSelection';
import { CardFields } from '@/components/ticketotzo/CardFields';
import { demoCards, identifyDemoCard, isDemoCardId, type DemoCardId } from '@/lib/demo-cards';
import { getEvent, money, invalidateCatalog } from '@/lib/ticket-data';
import type { TicketOrder } from '@/lib/purchase-data';

export default function CheckoutPage() {
  return <TicketFrame><Suspense fallback={<p className="ticket-subtitle">Abriendo tu compra…</p>}><CheckoutSteps /></Suspense></TicketFrame>;
}

function CheckoutSteps() {
  const search = useSearchParams();
  const code = search.get('orden');
  const eventId = search.get('evento');
  if (code) return <Payment key={code} code={code} />;
  if (eventId) return <SeatSelection key={eventId} eventId={eventId} />;
  return <p className="ticket-subtitle">Elige un <Link href="/inicio" className="font-bold underline">evento</Link> para comenzar tu compra.</p>;
}

function Payment({ code }: { code: string }) {
  const notify = useToast();
  const [order, setOrder] = useState<TicketOrder | null>(null);
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState('');
  const [savedCard, setSavedCard] = useState<DemoCardId | null>(null);
  const [useSaved, setUseSaved] = useState(true);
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
    const controller = new AbortController();
    void refresh(code, controller.signal);
    void fetch('/api/profile/payment', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (!controller.signal.aborted && isDemoCardId(result.cardId)) setSavedCard(result.cardId);
    }).catch(() => {});
    return () => controller.abort();
  }, [code, refresh]);

  const eventId = order?.eventId;
  useEffect(() => {
    if (eventId) void getEvent(eventId).then(event => {
      setTitle(event?.title ?? '');
      setCover(event?.image ?? '');
    }).catch(() => {});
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
    const paymentForm = form.currentTarget;
    const fields = new FormData(paymentForm);
    const cardId = useSaved && savedCard ? savedCard : identifyDemoCard(
      String(fields.get('cardNumber') || ''), String(fields.get('cardExpiry') || ''), String(fields.get('cardCode') || ''),
    );
    if (!cardId) {
      notify('error', 'Revisa los datos de la tarjeta.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/purchase', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pay', cardId, code }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setOrder(result);
      if (result.status === 'PAID') {
        invalidateCatalog();
        notify('success', 'Compra confirmada.');
      } else if (result.status === 'PAYMENT_RETRY') {
        paymentForm.reset();
        setUseSaved(false);
        notify('error', 'El pago fue rechazado. Tu selección sigue apartada.');
      }
    } catch {
      setUnavailable(true);
      setMessage('No pudimos confirmar la compra. Consulta tu orden antes de volver a pagar.');
      notify('error', 'No pudimos confirmar la operación. Vuelve a consultar tu orden.');
    } finally {
      setBusy(false);
    }
  }

  if (order?.status === 'PAID') return <section className="ticket-card purchase-enter mx-auto max-w-xl overflow-hidden">
      {cover && <img src={cover} alt="" className="aspect-[3/1] w-full object-cover" />}
      <div className="p-7 text-center">
      <CircleCheck className="purchase-check mx-auto mb-4" size={52} aria-hidden />
      <h1 className="ticket-title">Compra confirmada</h1>
      {title && <p className="mt-2 font-bold">{title}</p>}
      <p className="ticket-subtitle my-3 break-all">Folio {order.code}</p>
      {pendingTicket && <p role="status">Tu boleto digital se está sincronizando. Conserva tu folio.</p>}
      <Link href={`/boletos?orden=${encodeURIComponent(order.code)}`} className="ticket-button mt-5">Ver mis entradas</Link>
      </div>
    </section>
  ;

  if (!order) return <div className="purchase-enter">
    <p role="status" className="mt-8 text-slate-600">{message}</p>
    {unavailable && code && <button className="ticket-button secondary mt-3" onClick={() => void refresh(code)}>Volver a consultar</button>}
    <Link href="/inicio" className="mt-4 block text-sm font-semibold text-[#75439a]">Volver al catálogo</Link>
  </div>;

  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const valid = order.status === 'RESERVED' || order.status === 'PAYMENT_RETRY';
  return <div className="purchase-enter">
    <p className="ticket-eyebrow">Compra · Paso 2 de 2</p>
    <h1 className="ticket-title">Completa tu compra</h1>
    <form onSubmit={submit} className="admin-grid mt-6">
      <section className="ticket-card self-start p-5">
        <h2 className="mb-4 flex items-center gap-2 font-extrabold"><CreditCard size={19} aria-hidden /> Método de pago</h2>
        {valid && seconds > 0 && <fieldset disabled={busy || unavailable} className="grid gap-4">
          {savedCard && <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="ticket-button secondary" aria-pressed={useSaved} onClick={() => setUseSaved(true)}>Usar tarjeta •••• {demoCards[savedCard].last4}</button>
            <button type="button" className="ticket-button secondary" aria-pressed={!useSaved} onClick={() => setUseSaved(false)}>Otra tarjeta</button>
          </div>}
          {(!savedCard || !useSaved) && <CardFields />}
        </fieldset>}
        {order.status === 'PAYMENT_RETRY' && <p className="mt-3 text-sm" role="status">El pago fue rechazado. Prueba con otra tarjeta antes de que venza tu apartado.</p>}
        {message && <p className="mt-2 text-sm" role="status">{message}</p>}
        <button className="ticket-button mt-5" type="submit" disabled={!valid || busy || unavailable || seconds === 0}>
          <LockKeyhole size={15} aria-hidden /> {busy ? 'Confirmando…' : `Pagar ${money(order.total)} MXN`}
        </button>
        {unavailable && <button type="button" className="ticket-button secondary mt-3 sm:ml-3" onClick={() => void refresh(code)}>Volver a consultar</button>}
        {!seconds && <Link className="ticket-button secondary mt-3 sm:ml-3" href={`/checkout?evento=${encodeURIComponent(order.eventId)}`}>Elegir otros asientos</Link>}
      </section>
      <section className="ticket-card self-start overflow-hidden">
      {cover && <img src={cover} alt="" className="aspect-[3/1] w-full object-cover" />}
      <div className="p-5">
      <p className="mb-3 flex items-center gap-2 text-sm font-bold"><Clock3 size={16} aria-hidden />
        {valid && seconds ? `Tu apartado vence en ${time}` : 'El apartado ha vencido.'}</p>
      <h2 className="text-lg font-extrabold">{title || 'Tu selección'}</h2>
      <dl className="mt-5 space-y-2 border-y border-slate-100 py-4">
        {order.seats.map(seat => <div key={seat.id} className="flex justify-between text-sm">
          <dt>{seat.zone} · {seat.label}</dt><dd>{money(seat.amount)} MXN</dd>
        </div>)}
      </dl>
      <p className="mt-4 flex justify-between font-extrabold"><span>Total</span><span>{money(order.total)} MXN</span></p>
      </div>
      </section>
    </form>
  </div>;
}

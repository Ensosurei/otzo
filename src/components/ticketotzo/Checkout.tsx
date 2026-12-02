'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CircleCheck, CreditCard, LockKeyhole } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { useToast } from '@/components/ticketotzo/Toasts';
import { SeatSelection } from '@/components/ticketotzo/SeatSelection';
import { CardFields } from '@/components/ticketotzo/CardFields';
import { PurchaseCountdown, useCountdown } from '@/components/ticketotzo/PurchaseCountdown';
import { CancelPurchase } from '@/components/ticketotzo/CancelPurchase';
import { describeDemoCard, identifyDemoCard } from '@/lib/demo-cards';
import { getEvent, money, invalidateCatalog } from '@/lib/ticket-data';
import { ticketDateTime, type TicketOrder } from '@/lib/purchase-data';
import { purchaseContinuation, purchaseLogin } from '@/lib/purchase-login';

export function Checkout({ code, eventId }: { code?: string; eventId?: string }) {
  if (code) return <Payment key={code} code={code} />;
  if (eventId) return <SeatSelection key={eventId} eventId={eventId} />;
  return <TicketFrame><p className="ticket-subtitle">Elige un <Link href="/inicio" className="font-bold underline">evento</Link> para comenzar tu compra.</p></TicketFrame>;
}

function Payment({ code }: { code: string }) {
  const notify = useToast();
  const router = useRouter();
  const [order, setOrder] = useState<TicketOrder | null>(null);
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState<number>();
  const [cover, setCover] = useState('');
  const [savedCardId, setSavedCardId] = useState<string | null>(null);
  const [useSaved, setUseSaved] = useState(true);
  const [message, setMessage] = useState('Consultando selección…');
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const refresh = useCallback(async (id: string, signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/purchase?orden=${encodeURIComponent(id)}`, { cache: 'no-store', signal });
      if (response.status === 401) {
        setOrder(null);
        router.replace(purchaseLogin(purchaseContinuation('/checkout', { orden: id })));
        return;
      }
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
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(code, controller.signal);
    void fetch('/api/profile/payment', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (!controller.signal.aborted && describeDemoCard(result.cardId)) setSavedCardId(result.cardId);
    }).catch(() => {});
    return () => controller.abort();
  }, [code, refresh]);

  const eventId = order?.eventId;
  useEffect(() => {
    if (eventId) void getEvent(eventId).then(event => {
      setTitle(event?.title ?? '');
      setStartsAt(event?.startsAt);
      setCover(event?.image ?? '');
    }).catch(() => {});
  }, [eventId]);

  const expiresAt = order?.expiresAt;
  const seconds = useCountdown(expiresAt) ?? 0;
  const selectionSeconds = useCountdown(order?.selectionExpiresAt) ?? 0;
  const valid = order?.status === 'RESERVED' || order?.status === 'PAYMENT_RETRY';
  const grace = valid && !selectionSeconds && seconds > 0;
  const expired = order?.status === 'EXPIRED' || (valid && seconds === 0);
  const savedCard = describeDemoCard(savedCardId);

  useEffect(() => {
    if (!eventId || busy || cancelling) return;
    if (expired) {
      invalidateCatalog();
      notify('error', 'Terminó el tiempo para pagar. Los asientos se liberaron.');
      router.replace(`/eventos/${encodeURIComponent(eventId)}`);
    } else if (order?.status === 'CANCELLED') {
      router.replace('/');
    }
  }, [eventId, expired, busy, cancelling, order?.status, notify, router]);

  const pendingTicket = order?.status === 'PAID' && !order.ticketsReady;
  useEffect(() => {
    if (!code || !pendingTicket) return;
    const timer = window.setInterval(() => void refresh(code), 15_000);
    return () => window.clearInterval(timer);
  }, [code, pendingTicket, refresh]);

  async function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (!order || seconds === 0 || busy || cancelling || unavailable) return;
    const paymentForm = form.currentTarget;
    const fields = new FormData(paymentForm);
    const cardId = useSaved && savedCardId ? savedCardId : identifyDemoCard(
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
      if (response.status === 401) {
        setOrder(null);
        router.replace(purchaseLogin(purchaseContinuation('/checkout', { orden: code })));
        return;
      }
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

  if (order?.status === 'PAID') return <TicketFrame><section className="ticket-card purchase-enter mx-auto max-w-xl overflow-hidden">
      {cover && <img src={cover} alt="" className="aspect-[3/1] w-full object-cover" />}
      <div className="p-7 text-center">
      <CircleCheck className="purchase-check mx-auto mb-4" size={52} aria-hidden />
      <h1 className="ticket-title">Compra confirmada</h1>
      {title && <p className="mt-2 font-bold">{title}</p>}
      {startsAt && <p className="ticket-subtitle mt-1">{ticketDateTime(startsAt)}</p>}
      <p className="ticket-subtitle my-3 break-all">Folio {order.code}</p>
      {pendingTicket && <p role="status">Tu boleto digital se está sincronizando. Conserva tu folio.</p>}
      <Link href={`/boletos?orden=${encodeURIComponent(order.code)}`} className="ticket-button mt-5">Ver mis entradas</Link>
      </div>
    </section></TicketFrame>;

  if (!order) return <TicketFrame><div className="purchase-enter">
    <p role="status" className="mt-8 text-slate-600">{message}</p>
    {unavailable && code && <button className="ticket-button secondary mt-3" onClick={() => void refresh(code)}>Volver a consultar</button>}
    <Link href="/inicio" className="mt-4 block text-sm font-semibold text-[#75439a]">Volver al catálogo</Link>
  </div></TicketFrame>;

  return <TicketFrame leaveWarning={valid && seconds > 0
    ? 'Se perderán los datos que hayas escrito. Tus asientos seguirán apartados hasta que venza el tiempo.'
    : undefined}><div className="purchase-enter">
    <p className="ticket-eyebrow">Compra · Paso 2 de 2</p>
    <h1 className="ticket-title">Completa tu compra</h1>
    <PurchaseCountdown seconds={valid ? (grace ? seconds : selectionSeconds) : 0}
      label={grace ? 'Tiempo adicional para pagar' : 'Tiempo restante de tu apartado'} />
    <form onSubmit={submit} className="admin-grid mt-6">
      <section className="ticket-card self-start p-5">
        <h2 className="mb-4 flex items-center gap-2 font-extrabold"><CreditCard size={19} aria-hidden /> Método de pago</h2>
        {valid && seconds > 0 && <fieldset disabled={busy || cancelling || unavailable} className="grid gap-4">
          {savedCard && <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="ticket-button secondary" aria-pressed={useSaved} onClick={() => setUseSaved(true)}>Usar tarjeta •••• {savedCard.last4}</button>
            <button type="button" className="ticket-button secondary" aria-pressed={!useSaved} onClick={() => setUseSaved(false)}>Otra tarjeta</button>
          </div>}
          {(!savedCard || !useSaved) && <CardFields key={order.status} />}
        </fieldset>}
        {order.status === 'PAYMENT_RETRY' && <p className="mt-3 text-sm" role="status">El pago fue rechazado. Prueba con otra tarjeta antes de que venza tu apartado.</p>}
        {message && <p className="mt-2 text-sm" role="status">{message}</p>}
        <button className="ticket-button mt-5" type="submit" disabled={!valid || busy || cancelling || unavailable || seconds === 0}>
          <LockKeyhole size={15} aria-hidden /> {busy ? 'Confirmando…' : `Pagar ${money(order.total)} MXN`}
        </button>
        {unavailable && <button type="button" className="ticket-button secondary mt-3 sm:ml-3" onClick={() => void refresh(code)}>Volver a consultar</button>}
        {valid && seconds > 0 && <CancelPurchase target={{ code }} disabled={busy} cancelling={cancelling} onCancelling={setCancelling}
          onCancelled={() => setOrder(current => current ? { ...current, status: 'CANCELLED' } : null)}
          onStatusChanged={() => void refresh(code)} />}
      </section>
      <section className="ticket-card self-start overflow-hidden">
      {cover && <img src={cover} alt="" className="aspect-[3/1] w-full object-cover" />}
      <div className="p-5">
      <h2 className="text-lg font-extrabold">{title || 'Tu selección'}</h2>
      {startsAt && <p className="ticket-subtitle mt-1">{ticketDateTime(startsAt)}</p>}
      <dl className="mt-5 space-y-2 border-y border-slate-100 py-4">
        {order.seats.map(seat => <div key={seat.id} className="flex justify-between text-sm">
          <dt>{seat.zone} · {seat.label}</dt><dd>{money(seat.amount)} MXN</dd>
        </div>)}
      </dl>
      <p className="mt-4 flex justify-between font-extrabold"><span>Total</span><span>{money(order.total)} MXN</span></p>
      </div>
      </section>
    </form>
  </div></TicketFrame>;
}

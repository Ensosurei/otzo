'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CalendarDays, CreditCard, UserRound } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { CardFields } from '@/components/ticketotzo/CardFields';
import { CloseAccount } from '@/components/ticketotzo/CloseAccount';
import { useToast } from '@/components/ticketotzo/Toasts';
import { demoCards, identifyDemoCard, isDemoCardId, type DemoCardId } from '@/lib/demo-cards';
import { ticketDateTime, type TicketOrder } from '@/lib/purchase-data';

interface Account {
  nombre: string;
  correo: string;
  username: string;
  rol: string;
}

export default function PerfilPage() {
  const notify = useToast();
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [card, setCard] = useState<DemoCardId | null>(null);
  const [cardLoading, setCardLoading] = useState(true);
  const [cardError, setCardError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [orders, setOrders] = useState<TicketOrder[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (response.status === 401) return;
      if (!response.ok) throw new Error();
      const profile = await response.json();
      if (!controller.signal.aborted) setAccount(profile);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    const request = { cache: 'no-store' as const, signal: controller.signal };
    fetch('/api/profile/payment', request).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!controller.signal.aborted) setCard(isDemoCardId(result.cardId) ? result.cardId : null);
    }).catch(() => {
      if (!controller.signal.aborted) setCardError(true);
    }).finally(() => { if (!controller.signal.aborted) setCardLoading(false); });
    fetch('/api/purchase', request).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!controller.signal.aborted) setOrders(result);
    }).catch(() => { if (!controller.signal.aborted) setHistoryFailed(true); });
    return () => controller.abort();
  }, [account]);

  async function updateCard(cardId: DemoCardId | null) {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch('/api/profile/payment', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cardId }),
      });
      if (!response.ok) throw new Error();
      setCard(cardId);
      setEditing(false);
      notify('success', cardId ? 'Método de pago guardado.' : 'Método de pago eliminado.');
    } catch {
      notify('error', 'No pudimos actualizar tu método de pago.');
    } finally {
      setSaving(false);
    }
  }

  function saveCard(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    const fields = new FormData(form.currentTarget);
    const id = identifyDemoCard(
      String(fields.get('cardNumber') || ''), String(fields.get('cardExpiry') || ''), String(fields.get('cardCode') || ''),
    );
    if (id) void updateCard(id);
    else notify('error', 'Revisa los datos de la tarjeta.');
  }

  const now = Date.now();
  const seen = new Set<string>();
  const past = (orders ?? []).filter(order => {
    if (order.event?.startsAt == null || order.event.startsAt > now || seen.has(order.eventId)) return false;
    seen.add(order.eventId);
    return true;
  }).sort((a, b) => (b.event?.startsAt ?? 0) - (a.event?.startsAt ?? 0));

  return <TicketFrame>
    <h1 className="ticket-title mb-5">Mi perfil</h1>
    {loading || failed || !account ? <section className="ticket-card max-w-xl p-5">
      {loading ? <p className="ticket-subtitle">Consultando tu perfil…</p> : failed ? (
        <p className="ticket-subtitle">No pudimos consultar tu perfil. Intenta de nuevo.</p>
      ) : <>
        <p className="ticket-subtitle">Inicia sesión para ver tu perfil.</p>
        <Link className="ticket-button mt-5" href="/login">Iniciar sesión</Link>
      </>}
    </section> : <div className="purchase-enter grid gap-5">
      <div className="admin-grid">
        <section className="ticket-card self-start p-6">
          <span className="profile-icon"><UserRound size={25} aria-hidden /></span>
          <h2 className="mt-3 text-xl font-extrabold">{account.nombre}</h2>
          <p className="mt-1 text-sm text-slate-600">@{account.username}</p>
          <p className="mt-1 break-all text-sm text-slate-600">{account.correo}</p>
          <Link className="ticket-button mt-5" href="/boletos">Ver mis entradas</Link>
        </section>
        <section className="ticket-card self-start p-5">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><CreditCard size={19} aria-hidden /> Método de pago</h2>
          {cardLoading ? <p className="ticket-subtitle mt-2">Consultando método de pago…</p>
            : cardError ? <p className="ticket-subtitle mt-2">No pudimos consultar tu método de pago.</p>
              : editing ? <form onSubmit={saveCard} className="mt-4">
                <fieldset className="grid gap-3" disabled={saving}>
                  <CardFields />
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className="ticket-button">{saving ? 'Guardando…' : 'Guardar tarjeta'}</button>
                    <button type="button" className="ticket-button secondary" onClick={() => setEditing(false)}>Cancelar</button>
                  </div>
                </fieldset>
              </form> : <>
                <p className="ticket-subtitle mt-2">{card ? `Tarjeta •••• ${demoCards[card].last4} · ${demoCards[card].expires}` : 'Todavía no tienes una tarjeta guardada.'}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="ticket-button secondary" onClick={() => setEditing(true)} disabled={saving}>
                    {card ? 'Cambiar tarjeta' : 'Agregar tarjeta'}
                  </button>
                  {card && <button type="button" className="ticket-button secondary" onClick={() => void updateCard(null)} disabled={saving}>Quitar</button>}
                </div>
              </>}
        </section>
      </div>
      <section className="ticket-card p-5">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold"><CalendarDays size={19} aria-hidden /> Conciertos pasados</h2>
        {past.length ? <div className="concert-grid">
          {past.map(({ event, code }) => event && <article className="ticket-card overflow-hidden" key={code}>
            {event.image && <img src={event.image} alt="" className="aspect-video w-full object-cover" loading="lazy" />}
            <div className="p-4">
              <h3 className="font-extrabold">{event.title}</h3>
              <p className="ticket-subtitle">{event.startsAt !== null && ticketDateTime(event.startsAt)}</p>
              <Link className="ticket-button secondary mt-3" href={`/boletos?orden=${encodeURIComponent(code)}`}>Ver entrada</Link>
            </div>
          </article>)}
        </div> : <p className="ticket-subtitle">{historyFailed ? 'No pudimos consultar tu historial.'
          : orders === null ? 'Consultando tu historial…' : 'Aún no tienes entradas de conciertos pasados.'}</p>}
      </section>
      {account.rol === 'Cliente' && <CloseAccount />}
    </div>}
  </TicketFrame>;
}

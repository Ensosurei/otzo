'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, CheckCircle2, Clock3, CreditCard, MapPin, ShieldCheck } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { getEvent, money, TicketEvent } from '@/lib/ticket-data';

export default function CheckoutPage() {
  const router = useRouter();
  const [eventId, setEventId] = useState('black-parade');
  const [zone, setZone] = useState('General A');
  const [price, setPrice] = useState(2400);
  const [event, setEvent] = useState<TicketEvent | null>(null);
  const [email, setEmail] = useState('');
  const [quantity, setQuantity] = useState(2);
  const [finished, setFinished] = useState(false);
  const [seconds, setSeconds] = useState(300);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('evento') || 'black-parade';
    setEventId(id);
    setZone(params.get('zona') || 'General A');
    setPrice(Number(params.get('precio') || 2400));
    getEvent(id).then(setEvent);
  }, []);
  useEffect(() => { const timer = window.setInterval(() => setSeconds((value) => Math.max(value - 1, 0)), 1000); return () => window.clearInterval(timer); }, []);

  function submit(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    if (!event || seconds === 0) return;
    const saved = JSON.parse(localStorage.getItem('otzo_boletos') || '[]');
    saved.unshift({ id: `OT-${Date.now().toString().slice(-6)}`, eventId: event.id, title: event.title, artist: event.artist, date: event.date, venue: event.venue, zone, quantity, email, total: price * quantity, status: 'Pendiente de conexión de pago' });
    localStorage.setItem('otzo_boletos', JSON.stringify(saved));
    setFinished(true);
  }

  if (!event) return <TicketFrame><p className="py-20 text-center text-sm text-slate-500">Cargando resumen…</p></TicketFrame>;
  const total = price * quantity;
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  if (finished) return <TicketFrame>
    <section className="mx-auto max-w-xl ticket-card p-8 text-center">
      <CheckCircle2 size={42} className="mx-auto text-emerald-600" />
      <h1 className="mt-4 text-2xl font-extrabold">Tu reserva está lista</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">Guardamos el resumen en “Mis entradas”. El pago no se procesó porque este proyecto todavía no tiene una conexión de pagos.</p>
      <button className="ticket-button mt-6" onClick={() => router.push('/boletos')}>Ver mis entradas</button>
    </section>
  </TicketFrame>;

  return <TicketFrame>
    <span className="ticket-eyebrow">Último paso</span>
    <h1 className="ticket-title">Completa tu compra</h1>
    <p className="mb-6 ticket-subtitle">Confirma el resumen y los datos de contacto de tu reserva.</p>
    <div className="admin-grid">
      <form className="ticket-card p-5 sm:p-6" onSubmit={submit}>
        <h2 className="font-extrabold">Datos de contacto</h2>
        <label className="mt-4 block"><span className="ticket-label">Correo electrónico</span><input className="ticket-input" type="email" required placeholder="Ingresa tu correo" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <div className="mt-5 flex items-center justify-between"><h3 className="font-extrabold">Método de pago</h3><CreditCard size={18} className="text-[#75439a]" /></div>
        <p className="mt-2 rounded-lg bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800">Vista previa: los datos de tarjeta no se guardan ni se envían. El proyecto aún no cuenta con una pasarela de pago.</p>
        <label className="mt-4 block"><span className="ticket-label">Nombre del titular</span><input className="ticket-input" placeholder="Nombre completo" autoComplete="cc-name" /></label>
        <label className="mt-3 block"><span className="ticket-label">Número de tarjeta</span><input className="ticket-input" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" maxLength={19} /></label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label><span className="ticket-label">Vencimiento</span><input className="ticket-input" placeholder="MM / AA" autoComplete="cc-exp" /></label>
          <label><span className="ticket-label">Código de seguridad</span><input className="ticket-input" inputMode="numeric" placeholder="CVV" autoComplete="cc-csc" maxLength={4} /></label>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label><span className="ticket-label">País de facturación</span><select className="ticket-select"><option>México</option><option>Otro</option></select></label>
          <label><span className="ticket-label">Código postal</span><input className="ticket-input" inputMode="numeric" placeholder="5 dígitos" maxLength={5} /></label>
        </div>
        <button className="ticket-button mt-5 w-full" type="submit" disabled={seconds === 0}>Continuar con la reserva <ShieldCheck size={15} /></button>
        <p className="mt-3 text-center text-[10px] text-slate-400">No se realizará ningún cobro en este prototipo.</p>
      </form>

      <div className="grid content-start gap-4">
        <section className="rounded-xl bg-[#ead5fa] p-5 text-[#533073]">
          <div className="flex items-center gap-2 text-sm font-extrabold"><Clock3 size={17} /> Tu reserva termina en <span className="ml-auto">{time} MIN</span></div>
          <p className="mt-2 text-[11px] leading-relaxed">Tienes 5 minutos para completar el pago. Al terminar el tiempo, tus boletos se liberarán.</p>
        </section>
        <section className="ticket-card p-5">
          <h2 className="font-extrabold">Resumen de la compra</h2>
          <div className="mt-4 flex gap-4">
            <img src={event.image} alt="" className="h-24 w-24 rounded-lg object-cover" />
            <div><span className="ticket-eyebrow">Concierto</span><h3 className="mt-1 text-sm font-extrabold">{event.title}</h3><p className="mt-1 text-xs text-slate-500">{event.artist}</p></div>
          </div>
          <div className="mt-4 grid gap-2 border-b border-slate-100 pb-4 text-xs text-slate-500"><span className="flex items-center gap-2"><CalendarDays size={14} />{event.date}</span><span className="flex items-center gap-2"><MapPin size={14} />{event.venue}</span></div>
          <div className="mt-4 flex items-center justify-between gap-2 text-xs"><span>{zone} · {money(price)} c/u</span><select className="ticket-select w-20" aria-label="Cantidad" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></div>
          <div className="mt-3 flex justify-between text-xs text-slate-500"><span>Subtotal · {quantity} boleto{quantity > 1 ? 's' : ''}</span><span>{money(total)}</span></div>
          <div className="mt-4 flex justify-between border-t border-slate-100 pt-4 text-base font-extrabold"><span>Total a pagar</span><span>{money(total)} MXN</span></div>
        </section>
      </div>
    </div>
  </TicketFrame>;
}

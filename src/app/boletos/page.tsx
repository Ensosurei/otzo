'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, MapPin, Ticket } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { money } from '@/lib/ticket-data';

interface Order { id: string; title: string; artist: string; date: string; venue: string; zone: string; quantity: number; total: number; status: string }
const example: Order = { id: 'OT-0842', title: '“LONG LIVE” THE BLACK PARADE', artist: 'My Chemical Romance', date: '13 FEB', venue: 'Estadio GNP Seguros', zone: 'General A', quantity: 2, total: 4800, status: 'Compra confirmada' };

export default function BoletosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => { const saved = JSON.parse(localStorage.getItem('otzo_boletos') || '[]') as Order[]; setOrders(saved.length ? saved : [example]); }, []);
  return <TicketFrame><div className="mb-6"><span className="ticket-eyebrow">Tu cuenta</span><h1 className="ticket-title">Mis entradas</h1><p className="ticket-subtitle">Consulta tus reservas y detalles de acceso.</p></div>
    <div className="grid gap-4">{orders.map((order) => <article className="ticket-card overflow-hidden" key={order.id}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div className="flex items-center gap-2 text-sm font-extrabold"><Ticket size={17} className="text-[#75439a]" />{order.title}</div><span className="ticket-status"><CheckCircle2 size={12} className="mr-1" />{order.status === 'Compra confirmada' ? order.status : 'Reserva de demostración'}</span></div>
      <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="text-sm font-bold">{order.artist}</p><div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{order.date}</span><span className="inline-flex items-center gap-1.5"><MapPin size={14} />{order.venue}</span></div><p className="mt-3 text-xs text-slate-500">{order.zone} · {order.quantity} boleto{order.quantity > 1 ? 's' : ''}</p></div><div className="text-right"><span className="text-[10px] text-slate-400">Folio {order.id}</span><p className="mt-1 text-lg font-extrabold">{money(order.total)} MXN</p><Link href="/inicio" className="mt-2 inline-block text-xs font-bold text-[#75439a]">Ver evento →</Link></div></div>
    </article>)}</div>
    <p className="mt-4 text-[11px] text-slate-400">Las entradas de ejemplo ilustran el diseño de Figma. Las compras reales requieren conectar el servicio de órdenes.</p>
  </TicketFrame>;
}

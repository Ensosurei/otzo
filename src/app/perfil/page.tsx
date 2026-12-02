'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, LogOut, Mail, Ticket, UserRound } from 'lucide-react';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';
import { endSession } from '@/lib/auth-client';

interface Account { nombre?: string; correo?: string; username?: string; }
export default function PerfilPage() {
  const router = useRouter();
  const [account, setAccount] = useState<Account>({ nombre: 'Daniel Cuellar', correo: 'daniel@ejemplo.mx' });
  const [ticketCount, setTicketCount] = useState(0);
  useEffect(() => {
    const user = localStorage.getItem('usuario_otzo');
    const draft = localStorage.getItem('ticket_otso_registro_demo');
    if (user) setAccount(JSON.parse(user)); else if (draft) setAccount({ ...account, correo: JSON.parse(draft).email });
    setTicketCount(JSON.parse(localStorage.getItem('otzo_boletos') || '[]').length);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <TicketFrame><div className="mb-6"><span className="ticket-eyebrow">Tu cuenta</span><h1 className="ticket-title">Mi perfil</h1></div>
    <div className="grid gap-5 md:grid-cols-[250px_1fr]">
      <aside className="ticket-card h-fit p-5"><div className="grid h-12 w-12 place-items-center rounded-full bg-[#ead5fa] text-lg font-extrabold text-[#75439a]">{(account.nombre || 'DC').split(' ').map((x) => x[0]).join('').slice(0,2)}</div><h2 className="mt-3 font-extrabold">{account.nombre || account.username || 'Daniel Cuellar'}</h2><p className="mt-1 text-xs text-slate-500">{account.correo || 'daniel@ejemplo.mx'}</p><div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600"><span className="flex items-center gap-2"><UserRound size={14} />Información personal</span><span className="flex items-center gap-2"><Mail size={14} />{account.correo || 'Correo de cuenta'}</span></div></aside>
      <section><h2 className="mb-3 text-lg font-extrabold">Mis entradas</h2>{ticketCount === 0 ? <article className="ticket-card p-5"><div className="flex items-center justify-between"><div><p className="font-bold">“LONG LIVE” THE BLACK PARADE</p><p className="mt-1 text-xs text-slate-500">13 FEB · Estadio GNP Seguros</p></div><span className="ticket-status">Compra confirmada</span></div><div className="mt-4 flex justify-between border-t border-slate-100 pt-4 text-xs"><span className="text-slate-500">General A · 2 boletos</span><Link className="inline-flex items-center gap-1 font-bold text-[#75439a]" href="/boletos">Ver entrada <ArrowRight size={13} /></Link></div></article> : <article className="ticket-card p-5"><Ticket size={18} className="mb-2 text-[#75439a]" /><p className="font-bold">{ticketCount} reserva{ticketCount > 1 ? 's' : ''}</p><Link className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#75439a]" href="/boletos">Ver mis entradas <ArrowRight size={13} /></Link></article>}</section>
    </div>
    <div className="mt-6"><button onClick={async () => {
      try {
        await endSession();
        localStorage.removeItem('ticket_otso_registro_demo');
        router.push('/');
      } catch {
        window.alert('No pudimos cerrar la sesión. Intenta de nuevo.');
      }
    }} className="inline-flex items-center gap-2 text-xs font-bold text-slate-500"><LogOut size={14} /> Cerrar sesión</button></div>
  </TicketFrame>;
}

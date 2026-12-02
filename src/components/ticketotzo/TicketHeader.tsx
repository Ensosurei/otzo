'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Ticket, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { endSession } from '@/lib/auth-client';
import { ThemeToggle } from '@/components/ticketotzo/ThemeToggle';
import { useToast } from '@/components/ticketotzo/Toasts';

export function TicketLogo() {
  return (
    <Link href="/inicio" className="ticket-logo" aria-label="Ticket OTZO, inicio">
      <Ticket size={16} strokeWidth={2.6} />
      <span>TICKET OTZO</span>
    </Link>
  );
}

export function TicketHeader({ admin = false }: { admin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const notify = useToast();

  async function logout() {
    try {
      await endSession();
      router.push('/');
    } catch {
      notify('error', 'No pudimos cerrar la sesión. Intenta de nuevo.');
    }
  }

  return (
    <header className="ticket-header">
      <TicketLogo />
      <nav className="ticket-nav" aria-label="Navegación principal">
        {admin ? (
          <>
            <Link className={pathname.includes('monitoreo') ? 'active' : ''} href="/admin/monitoreo">Monitoreo</Link>
            <Link className={pathname.includes('eventos') ? 'active' : ''} href="/admin/eventos">Eventos</Link>
            <Link className={pathname.includes('ordenes') ? 'active' : ''} href="/admin/ordenes">Órdenes</Link>
            <Link className={pathname.includes('respaldos') ? 'active' : ''} href="/admin/respaldos">Respaldos</Link>
          </>
        ) : (
          <>
            <Link className={pathname === '/inicio' ? 'active' : ''} href="/inicio">Eventos</Link>
            <Link className={pathname === '/boletos' ? 'active' : ''} href="/boletos">Mis entradas</Link>
            <Link className={pathname === '/perfil' ? 'active' : ''} href="/perfil"><UserRound size={16} /> Mi perfil</Link>
          </>
        )}
      </nav>
      <div className="flex shrink-0 items-center gap-2">
        <ThemeToggle />
        <button className="icon-button" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18} /></button>
      </div>
    </header>
  );
}

export function TicketFrame({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  return (
    <div className="ticket-app">
      <TicketHeader admin={admin} />
      <main className="ticket-main">{children}</main>
    </div>
  );
}

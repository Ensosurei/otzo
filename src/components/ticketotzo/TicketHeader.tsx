'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Ticket, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { endSession } from '@/lib/auth-client';
import { usePermisos } from '@/lib/permisos';
import { ThemeToggle } from '@/components/ticketotzo/ThemeToggle';
import { useToast } from '@/components/ticketotzo/Toasts';

export function TicketLogo() {
  return (
    <Link href="/" className="ticket-logo" aria-label="Ticket OTZO, inicio">
      <Ticket size={16} strokeWidth={2.6} />
      <span>TICKET OTZO</span>
    </Link>
  );
}

export function TicketHeader({ admin = false }: { admin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const notify = useToast();
  const { rol, cargado, servicioNoDisponible } = usePermisos();
  const [logoutPending, setLogoutPending] = useState(false);
  const [loggedOut, setLoggedOut] = useState(false);
  const signedIn = Boolean(rol) && !loggedOut;
  const adminAccess = signedIn && (rol === 'Administrador' || rol === 'Auditor');
  const home = pathname === '/' || pathname === '/inicio';

  async function logout() {
    setLogoutPending(true);
    try {
      await endSession();
      setLoggedOut(true);
      router.replace('/');
    } catch {
      notify('error', 'No pudimos cerrar la sesión. Intenta de nuevo.');
    } finally {
      setLogoutPending(false);
    }
  }

  return (
    <header className="ticket-header">
      <TicketLogo />
      <nav className="ticket-nav" aria-label="Navegación principal">
        {admin && adminAccess ? (
          <>
            <Link className={pathname.includes('monitoreo') ? 'active' : ''} href="/admin/monitoreo">Monitoreo</Link>
            <Link className={pathname.includes('eventos') ? 'active' : ''} href="/admin/eventos">Eventos</Link>
            <Link className={pathname.includes('ordenes') ? 'active' : ''} href="/admin/ordenes">Órdenes</Link>
            <Link className={pathname.includes('respaldos') ? 'active' : ''} href="/admin/respaldos">Respaldos</Link>
          </>
        ) : (
          <>
            <Link className={home ? 'active' : ''} href="/">Eventos</Link>
            {signedIn && <>
              <Link className={pathname === '/boletos' ? 'active' : ''} href="/boletos">Mis entradas</Link>
              <Link className={pathname === '/perfil' ? 'active' : ''} href="/perfil"><UserRound size={16} /> Mi perfil</Link>
              {adminAccess && <Link href="/admin/monitoreo">Administración</Link>}
            </>}
          </>
        )}
      </nav>
      <div className="flex shrink-0 items-center gap-2">
        <ThemeToggle />
        {signedIn ? <button className="icon-button" onClick={logout} disabled={logoutPending} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18} /></button>
          : (loggedOut || (cargado && !servicioNoDisponible)) && <Link className="ticket-button secondary" href="/login">Iniciar sesión</Link>}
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

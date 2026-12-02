'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CircleAlert, LogOut, Ticket, UserRound } from 'lucide-react';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { endSession } from '@/lib/auth-client';
import { usePermisos } from '@/lib/permisos';
import { ThemeToggle } from '@/components/ticketotzo/ThemeToggle';
import { useToast } from '@/components/ticketotzo/Toasts';

const monitoringPath = '/admin/monitoreo';

export function TicketLogo({ admin = false }: { admin?: boolean }) {
  return (
    <Link href={admin ? monitoringPath : '/'} className="ticket-logo" aria-label={admin ? 'Ticket OTZO, monitoreo' : 'Ticket OTZO, inicio'}>
      <Ticket size={16} strokeWidth={2.6} />
      <span>TICKET OTZO</span>
    </Link>
  );
}

export function TicketHeader({ admin = false, confirmLeave }: {
  admin?: boolean;
  confirmLeave?: (leave: () => void, trigger: HTMLElement) => void;
}) {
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
      <TicketLogo admin={adminAccess || (admin && (!cargado || servicioNoDisponible))} />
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
        {signedIn ? <button className="icon-button" onClick={event => {
          if (confirmLeave) confirmLeave(() => void logout(), event.currentTarget);
          else void logout();
        }} disabled={logoutPending} aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18} /></button>
          : (loggedOut || (cargado && !servicioNoDisponible)) && <Link className="ticket-button secondary" href="/login">Iniciar sesión</Link>}
      </div>
    </header>
  );
}

export function TicketFrame({ children, admin = false, leaveWarning, onLeave }: {
  children: ReactNode;
  admin?: boolean;
  leaveWarning?: string;
  onLeave?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<{ leave: () => void; trigger: HTMLElement } | null>(null);

  function interceptLink(event: MouseEvent<HTMLDivElement>) {
    if (!leaveWarning || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = event.target;
    const link = target instanceof Element ? target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const destination = new URL(link.href);
    if (destination.origin !== window.location.origin
      || (destination.pathname === window.location.pathname && destination.search === window.location.search)) return;
    event.preventDefault();
    setPending({ leave: () => router.push(destination.pathname + destination.search + destination.hash), trigger: link });
  }

  function stay() {
    pending?.trigger.focus();
    setPending(null);
  }

  return (
    <div className="ticket-app" onClickCapture={interceptLink}>
      <TicketHeader admin={admin} confirmLeave={leaveWarning ? (leave, trigger) => setPending({ leave, trigger }) : undefined} />
      <main className="ticket-main">{children}</main>
      {pending && leaveWarning && <div className="toast-stack purchase-exit-toast">
        <div className="toast-card toast-error" role="alertdialog" aria-labelledby="purchase-exit-title" aria-describedby="purchase-exit-message"
          onKeyDown={event => { if (event.key === 'Escape') stay(); }}>
          <CircleAlert size={20} aria-hidden />
          <div className="grid gap-2">
            <p className="font-extrabold" id="purchase-exit-title">¿Quieres salir de la compra?</p>
            <p id="purchase-exit-message">{leaveWarning}</p>
            <div className="flex flex-wrap gap-2">
              <button className="ticket-button secondary" type="button" autoFocus onClick={stay}>Seguir aquí</button>
              <button className="ticket-button" type="button" onClick={() => {
                setPending(null);
                onLeave?.();
                pending.leave();
              }}>Salir</button>
            </div>
          </div>
        </div>
      </div>}
    </div>
  );
}

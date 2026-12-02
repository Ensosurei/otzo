'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Ticket, X } from 'lucide-react';
import { useToast } from '@/components/ticketotzo/Toasts';
import { purchaseContinuation, purchaseLogin } from '@/lib/purchase-login';

export function PurchaseEntry({ eventId, direct = false, disabled = false, className = '' }: {
  eventId: string;
  direct?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const notify = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [checking, setChecking] = useState(false);
  const destination = purchaseContinuation(direct ? '/checkout' : '/fila', { evento: eventId });

  async function enter() {
    if (!destination || checking) return;
    setChecking(true);
    try {
      const response = await fetch('/api/auth', { cache: 'no-store' });
      if (response.status === 401) {
        dialog.current?.showModal();
      } else if (response.ok) {
        router.push(destination);
      } else {
        throw new Error();
      }
    } catch {
      notify('error', 'No pudimos verificar tu sesión. Intenta de nuevo.');
    } finally {
      setChecking(false);
    }
  }

  return <>
    <button className={`ticket-button ${className}`} type="button" disabled={disabled || !destination}
      aria-busy={checking} onClick={() => void enter()}>
      {direct ? 'Elegir asientos' : 'Entrar a la fila'} <Ticket size={15} aria-hidden />
    </button>
    <dialog ref={dialog} className="ticket-card purchase-dialog p-6" role="alertdialog" aria-modal="true"
      aria-labelledby={titleId} aria-describedby={descriptionId}>
      <div className="flex items-start justify-between gap-4">
        <h2 className="pt-1 text-xl font-extrabold" id={titleId}>Inicia sesión para continuar</h2>
        <button className="icon-button shrink-0" type="button" aria-label="Cerrar aviso" onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <p className="ticket-subtitle mt-2" id={descriptionId}>Necesitas iniciar sesión para comprar boletos para esta función.</p>
      <Link className="ticket-button mt-4" href={purchaseLogin(destination)} prefetch={false}>Iniciar sesión</Link>
    </dialog>
  </>;
}

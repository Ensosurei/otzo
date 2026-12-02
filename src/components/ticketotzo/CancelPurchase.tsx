'use client';

import { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ticketotzo/Toasts';
import { invalidateCatalog } from '@/lib/ticket-data';

export function CancelPurchase({ target, disabled, cancelling, onCancelling, onCancelled, onStatusChanged }: {
  target: { code: string } | { eventId: string } | null;
  disabled: boolean;
  cancelling: boolean;
  onCancelling: (value: boolean) => void;
  onCancelled: () => void;
  onStatusChanged?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const notify = useToast();

  async function cancel() {
    if (disabled || cancelling) return;
    setFailed(false);
    onCancelling(true);
    try {
      if (target) {
        const response = await fetch('/api/purchase', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'cancel', ...target }),
        });
        if (response.status === 409 || response.status === 410) {
          dialog.current?.close();
          onStatusChanged?.();
          return;
        }
        if (!response.ok) throw new Error();
      }
      onCancelled();
      dialog.current?.close();
      invalidateCatalog();
      notify('success', 'Compra cancelada.');
      router.replace('/');
    } catch {
      setFailed(true);
    } finally {
      onCancelling(false);
    }
  }

  return <div className="mt-3">
    <button className="ticket-button secondary" type="button" disabled={disabled || cancelling} onClick={() => {
      setFailed(false);
      dialog.current?.showModal();
    }}>
      Cancelar compra
    </button>
    <dialog ref={dialog} className="ticket-card purchase-cancel-dialog p-6" role="alertdialog" aria-modal="true"
      aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={event => { if (cancelling) event.preventDefault(); }}>
      <h2 className="text-xl font-extrabold" id={titleId}>¿Cancelar la compra?</h2>
      <p className="ticket-subtitle mt-2" id={descriptionId}>
        {target && 'code' in target ? 'Tus asientos se liberarán y volverás al inicio.' : 'Perderás tu selección y volverás al inicio.'}
      </p>
      {failed && <p className="ticket-subtitle mt-2" role="alert">No pudimos cancelar tu compra. Inténtalo de nuevo.</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button className="ticket-button secondary" type="button" disabled={cancelling} onClick={() => dialog.current?.close()}>
          Seguir comprando
        </button>
        <button className="ticket-button danger-button" type="button" disabled={disabled || cancelling} onClick={() => void cancel()}>
          {cancelling ? 'Cancelando…' : 'Confirmar cancelación'}
        </button>
      </div>
    </dialog>
  </div>;
}

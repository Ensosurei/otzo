'use client';

import { useState } from 'react';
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
  const [confirm, setConfirm] = useState(false);
  const router = useRouter();
  const notify = useToast();

  async function cancel() {
    onCancelling(true);
    try {
      if (target) {
        const response = await fetch('/api/purchase', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'cancel', ...target }),
        });
        if (response.status === 409 || response.status === 410) {
          setConfirm(false);
          onStatusChanged?.();
          return;
        }
        if (!response.ok) throw new Error();
      }
      onCancelled();
      invalidateCatalog();
      notify('success', 'Compra cancelada.');
      router.replace('/');
    } catch {
      notify('error', 'No pudimos cancelar tu compra. Inténtalo de nuevo.');
    } finally {
      onCancelling(false);
    }
  }

  return <div className="mt-3">
    {confirm ? <div className="grid gap-2" role="group" aria-label="Confirmar cancelación">
      <p className="ticket-subtitle text-sm">Al cancelar, los asientos quedarán disponibles.</p>
      <div className="flex flex-wrap gap-2">
        <button className="ticket-button secondary" type="button" disabled={cancelling} onClick={() => setConfirm(false)}>Seguir comprando</button>
        <button className="ticket-button danger-button" type="button" disabled={disabled || cancelling} onClick={() => void cancel()}>
          {cancelling ? 'Cancelando…' : 'Confirmar cancelación'}
        </button>
      </div>
    </div> : <button className="ticket-button secondary" type="button" disabled={disabled || cancelling} onClick={() => setConfirm(true)}>Cancelar compra</button>}
  </div>;
}

'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { TriangleAlert } from 'lucide-react';
import { useToast } from '@/components/ticketotzo/Toasts';

export function CloseAccount() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const notify = useToast();
  const router = useRouter();

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch('/api/profile/account', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: fields.get('password'), confirmed: fields.has('confirmed') }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'No pudimos completar la baja.');
      }
      localStorage.removeItem('usuario_otzo');
      notify('success', 'Tu cuenta fue eliminada.');
      router.replace('/');
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'No pudimos eliminar tu cuenta. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="ticket-card p-5">
    <h2 className="font-extrabold">Eliminar cuenta</h2>
    {!open ? <button type="button" className="ticket-button secondary mt-3" onClick={() => setOpen(true)}>Eliminar mi cuenta</button>
      : <form className="mt-3 max-w-lg" onSubmit={remove}>
        <p className="mb-4 flex items-start gap-2 text-sm" id="account-close-warning">
          <TriangleAlert size={18} aria-hidden className="shrink-0" />
          <span><strong>Esta acción es irreversible.</strong> Perderás el acceso a tu cuenta y tus entradas. Se conservarán los registros de compras de los conciertos.</span>
        </p>
        <fieldset disabled={busy} className="grid gap-3" aria-describedby="account-close-warning">
          <label><span className="ticket-label">Confirma tu contraseña</span>
            <input className="ticket-input" name="password" type="password" autoComplete="current-password" required maxLength={72} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirmed" required /> Entiendo que no podré recuperar mi cuenta.</label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="ticket-button danger-button">{busy ? 'Eliminando…' : 'Eliminar definitivamente'}</button>
            <button type="button" className="ticket-button secondary" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
        </fieldset>
      </form>}
  </section>;
}

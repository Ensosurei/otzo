'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { TicketLogo } from '@/components/ticketotzo/TicketHeader';
import { useToast } from '@/components/ticketotzo/Toasts';

export default function RegistroPage() {
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const fields = new FormData(event.currentTarget);
    const input = Object.fromEntries(fields);
    if (input.password !== input.confirmPassword) {
      notify('error', 'Las contraseñas no coinciden.');
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        const result = await response.json();
        notify('error', result.error || 'No pudimos crear tu cuenta. Intenta de nuevo.');
        return;
      }
      setCreated(true);
      notify('success', 'Tu cuenta está lista.');
    } catch {
      notify('error', 'No pudimos crear tu cuenta. Intenta de nuevo.');
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }

  return <main className="auth-page">
    <section className="auth-card">
      <TicketLogo />
      <h1 className="auth-heading">Crea tu cuenta</h1>
      <p className="auth-caption">Regístrate para comprar y consultar tus entradas.</p>
      {created ? <>
        <p className="auth-success"><CheckCircle2 size={16} className="mr-2 inline" />Tu cuenta fue creada. Entra con tu usuario o correo.</p>
        <Link href="/login" className="ticket-button mt-4 w-full">Iniciar sesión</Link>
      </> : <>
        <form className="auth-form" onSubmit={submit}>
          <fieldset className="auth-form" disabled={busy}>
            <label><span className="ticket-label">Nombre completo</span>
              <input className="ticket-input" name="nombre" autoComplete="name" minLength={2} maxLength={150} required /></label>
            <label><span className="ticket-label">Nombre de usuario</span>
              <input className="ticket-input" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
                minLength={3} maxLength={32} pattern="[A-Za-z0-9._\x2d]{3,32}" aria-describedby="username-help" required />
            </label>
            <p id="username-help" className="-mt-2 text-xs text-slate-500">Entre 3 y 32 caracteres. Usa letras, números, puntos, guiones o guiones bajos.</p>
            <label><span className="ticket-label">Correo electrónico</span>
              <input className="ticket-input" name="correo" type="email" autoComplete="email" maxLength={254} required /></label>
            <label><span className="ticket-label">Contraseña</span>
              <input className="ticket-input" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} placeholder="Al menos 8 caracteres" required /></label>
            <label><span className="ticket-label">Confirmar contraseña</span>
              <input className="ticket-input" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
            <button className="ticket-button w-full" type="submit">{busy ? 'Creando cuenta…' : 'Crear cuenta'}</button>
          </fieldset>
        </form>
        <p className="mt-6 text-center text-xs text-slate-500">¿Ya tienes cuenta? <Link href="/login" className="auth-link">Inicia sesión</Link></p>
      </>}
    </section>
  </main>;
}

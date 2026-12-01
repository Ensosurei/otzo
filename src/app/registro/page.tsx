'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { TicketLogo } from '@/components/ticketotzo/TicketHeader';

export default function RegistroPage() {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); localStorage.setItem('ticket_otso_registro_demo', JSON.stringify({ email })); setSent(true); }
  return <main className="auth-page"><section className="auth-card"><TicketLogo />
    <h1 className="auth-heading">Crea tu cuenta</h1><p className="auth-caption">Guarda tus eventos favoritos y consulta tus entradas desde un solo lugar.</p>
    {sent ? <div className="auth-success"><CheckCircle2 size={16} className="mr-2 inline" />Listo. El registro se guardó en esta vista previa; el backend actual aún no tiene una ruta de alta para compradores.</div> :
      <form className="auth-form" onSubmit={submit}>
        <label><span className="ticket-label"><UserRound size={14} className="mr-1.5 inline" />Nombre completo</span><input className="ticket-input" required placeholder="Tu nombre" /></label>
        <label><span className="ticket-label"><Mail size={14} className="mr-1.5 inline" />Correo electrónico</span><input className="ticket-input" type="email" required placeholder="correo@ejemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label><span className="ticket-label"><LockKeyhole size={14} className="mr-1.5 inline" />Contraseña</span><input className="ticket-input" type="password" minLength={8} required placeholder="Mínimo 8 caracteres" /></label>
        <button className="ticket-button w-full" type="submit">Crear cuenta</button>
      </form>}
    <p className="mt-6 text-center text-xs text-slate-500">¿Ya tienes cuenta? <Link href="/" className="auth-link">Inicia sesión</Link></p>
  </section></main>;
}

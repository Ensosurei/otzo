'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Mail } from 'lucide-react';
import { TicketLogo } from '@/components/ticketotzo/TicketHeader';

export default function RecuperarPage() {
  const [sent, setSent] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSent(true); }
  return <main className="auth-page"><section className="auth-card"><TicketLogo />
    <h1 className="auth-heading">Recupera tu acceso</h1><p className="auth-caption">Escribe el correo asociado a tu cuenta para continuar.</p>
    {sent ? <div className="auth-success"><CheckCircle2 size={16} className="mr-2 inline" />Solicitud lista. El envío de correos se habilitará al conectar el servicio de recuperación.</div> :
      <form className="auth-form" onSubmit={submit}><label><span className="ticket-label"><Mail size={14} className="mr-1.5 inline" />Correo electrónico</span><input className="ticket-input" type="email" required placeholder="correo@ejemplo.com" /></label><button className="ticket-button w-full" type="submit">Enviar instrucciones</button></form>}
    <p className="mt-6 text-center text-xs text-slate-500"><Link href="/login" className="auth-link">Volver a iniciar sesión</Link></p>
  </section></main>;
}

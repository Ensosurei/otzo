import Link from 'next/link';
import { ShieldCheck, UserRound } from 'lucide-react';
import { TicketLogo } from '@/components/ticketotzo/TicketHeader';

export default function AccesoPage() {
  return <main className="access-page"><TicketLogo/><h1>¿Qué vamos a hacer hoy?</h1><p>Elige cómo quieres entrar a Ticket Otso.</p><div className="access-options"><Link href="/inicio"><UserRound size={22}/><span>Usuario</span></Link><Link href="/"><ShieldCheck size={22}/><span>Administrador</span></Link></div><Link href="/" className="access-back">El acceso de administrador requiere iniciar sesión.</Link></main>;
}

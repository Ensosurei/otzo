'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TicketFrame } from '@/components/ticketotzo/TicketHeader';

interface Account {
  nombre: string;
  correo: string;
  username: string;
}

export default function PerfilPage() {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth', { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (response.status === 401) return;
      if (!response.ok) throw new Error();
      const profile = await response.json();
      if (!controller.signal.aborted) setAccount(profile);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  return <TicketFrame>
    <h1 className="ticket-title mb-5">Mi perfil</h1>
    <section className="ticket-card max-w-xl p-5">
      {loading ? <p className="ticket-subtitle">Consultando tu perfil…</p> : failed ? (
        <p className="ticket-subtitle">No pudimos consultar tu perfil. Intenta de nuevo.</p>
      ) : account ? <>
        <h2 className="text-lg font-extrabold">{account.nombre}</h2>
        <p className="mt-1 text-sm text-slate-600">{account.correo}</p>
        <p className="mt-1 text-sm text-slate-600">@{account.username}</p>
        <Link className="ticket-button mt-5" href="/boletos">Ver mis entradas</Link>
      </> : <>
        <p className="ticket-subtitle">Inicia sesión para ver tu perfil.</p>
        <Link className="ticket-button mt-5" href="/">Iniciar sesión</Link>
      </>}
    </section>
  </TicketFrame>;
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TicketLogo } from '@/components/ticketotzo/TicketHeader';
import { sampleEvents } from '@/lib/ticket-data';

export default function FilaPage() {
  const [ahead, setAhead] = useState(1);
  const [checkoutUrl, setCheckoutUrl] = useState(`/checkout?evento=${sampleEvents[0].id}&zona=General%20A&precio=2400`);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('evento') || sampleEvents[0].id;
    const zone = params.get('zona') || 'General A';
    const price = params.get('precio') || '2400';
    setCheckoutUrl(`/checkout?evento=${eventId}&zona=${encodeURIComponent(zone)}&precio=${price}`);
    const timer = window.setInterval(() => setAhead((value) => Math.max(0, value - 1)), 6000);
    return () => window.clearInterval(timer);
  }, []);
  return <main className="queue-page">
    <div className="queue-shell"><TicketLogo />
      <div className="queue-content"><span className="queue-pill">SALA DE ESPERA</span><h1>Bienvenido a la fila virtual.</h1><p className="queue-lede">En un momento será tu turno, ten paciencia.</p>
        <article className="queue-event"><img src={sampleEvents[0].image} alt=""/><div><span className="ticket-eyebrow">13 FEB · ESTADIO GNP SEGUROS</span><h2>{sampleEvents[0].title}</h2><p>Delante de ti hay</p><strong>{ahead}</strong><p>{ahead === 1 ? 'usuario' : 'usuarios'}</p></div></article>
        <div className="queue-progress"><span style={{ width: `${ahead ? 66 : 100}%` }} /></div>
        <p className="queue-note">No cierres esta ventana. La fila de ejemplo avanza automáticamente.</p>
        {ahead === 0 && <Link className="ticket-button mt-5" href={checkoutUrl}>Continuar a la compra</Link>}
      </div>
    </div>
  </main>;
}

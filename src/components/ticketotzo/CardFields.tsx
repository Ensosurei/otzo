import { useState } from 'react';

export function CardFields() {
  const [expiry, setExpiry] = useState('');
  return <div className="grid gap-3">
    <label><span className="ticket-label">Número de tarjeta</span>
      <input className="ticket-input" name="cardNumber" inputMode="numeric" autoComplete="off" maxLength={23}
        placeholder="0000 0000 0000 0000" required />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label><span className="ticket-label">Vencimiento</span>
        <input className="ticket-input" name="cardExpiry" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="MM/AA" value={expiry}
          onChange={event => {
            const digits = event.target.value.replace(/\D/g, '').slice(0, 4);
            setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits);
          }} required /></label>
      <label><span className="ticket-label">Código de seguridad</span>
        <input className="ticket-input" name="cardCode" type="password" inputMode="numeric" autoComplete="off" maxLength={3} required /></label>
    </div>
    <p className="ticket-subtitle text-xs">Usa únicamente los datos de una tarjeta ficticia habilitada.</p>
  </div>;
}

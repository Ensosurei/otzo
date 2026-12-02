import { useState, type KeyboardEvent } from 'react';

function formatCardNumber(input: HTMLInputElement) {
  const cursor = input.selectionStart ?? input.value.length;
  const before = input.value.slice(0, cursor).replace(/\D/g, '').length;
  const digits = input.value.replace(/\D/g, '').slice(0, 19);
  const formatted = digits.match(/.{1,4}/g)?.join(' ') ?? '';
  if (formatted === input.value) return;
  input.value = formatted;
  const position = Math.min(formatted.length, before + Math.floor(before / 4));
  input.setSelectionRange(position, position);
}

function skipCardSeparator(event: KeyboardEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const cursor = input.selectionStart;
  if (cursor === null || cursor !== input.selectionEnd) return;
  if (event.key === 'Backspace' && input.value[cursor - 1] === ' ') {
    input.setSelectionRange(cursor - 1, cursor - 1);
  } else if (event.key === 'Delete' && input.value[cursor] === ' ') {
    input.setSelectionRange(cursor + 1, cursor + 1);
  }
}

export function CardFields() {
  const [expiry, setExpiry] = useState('');

  function updateExpiry(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    if (digits.length === 2 && expiry === `${digits}/` && value === digits) {
      setExpiry(digits.slice(0, 1));
      return;
    }
    setExpiry(digits.length < 2 ? digits : `${digits.slice(0, 2)}/${digits.slice(2)}`);
  }

  return <div className="grid gap-3">
    <label><span className="ticket-label">Número de tarjeta</span>
      <input className="ticket-input" name="cardNumber" inputMode="numeric" autoComplete="off"
        onChange={event => formatCardNumber(event.currentTarget)} onKeyDown={skipCardSeparator}
        placeholder="0000 0000 0000 0000" required />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label><span className="ticket-label">Vencimiento</span>
        <input className="ticket-input" name="cardExpiry" inputMode="numeric" autoComplete="off" placeholder="MM/AA"
          value={expiry} onChange={event => updateExpiry(event.target.value)} pattern="(0[1-9]|1[0-2])/[0-9]{2}" required /></label>
      <label><span className="ticket-label">Código de seguridad</span>
        <input className="ticket-input" name="cardCode" type="password" inputMode="numeric" autoComplete="off" minLength={3} maxLength={4} pattern="[0-9]{3,4}" required /></label>
    </div>
    <p className="ticket-subtitle text-xs">Usa únicamente los datos de una tarjeta ficticia habilitada.</p>
  </div>;
}

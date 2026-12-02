export function CardFields() {
  return <div className="grid gap-3">
    <label><span className="ticket-label">Número de tarjeta</span>
      <input className="ticket-input" name="cardNumber" inputMode="numeric" autoComplete="off" maxLength={23}
        placeholder="0000 0000 0000 0000" required />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label><span className="ticket-label">Vencimiento</span>
        <input className="ticket-input" name="cardExpiry" autoComplete="off" maxLength={5} placeholder="MM/AA" required /></label>
      <label><span className="ticket-label">Código de seguridad</span>
        <input className="ticket-input" name="cardCode" type="password" inputMode="numeric" autoComplete="off" maxLength={3} required /></label>
    </div>
    <p className="ticket-subtitle text-xs">Usa únicamente los datos de una tarjeta ficticia habilitada.</p>
  </div>;
}

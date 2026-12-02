import { useId } from 'react';
import { StadiumMap } from '@/components/ticketotzo/StadiumMap';
import { money, zoneAvailability, type ZonePrice } from '@/lib/ticket-data';

export function ZonePicker({ prices, selected, onSelect }: {
  prices: ZonePrice[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  const selectId = useId();
  const zone = prices.find(item => item.zone === selected);
  return <div className="mt-3 grid gap-3">
    {prices.length > 0 && <div>
      <label className="ticket-label" htmlFor={selectId}>Selecciona una zona</label>
      <select className="ticket-select" id={selectId} value={selected} onChange={event => onSelect(event.target.value)}>
        {!zone && <option value="">Selecciona una zona</option>}
        {prices.map(item => <option key={item.zone} value={item.zone}>{item.zone} · {money(item.amount)} · {zoneAvailability(item)}</option>)}
      </select>
    </div>}
    <div className="rounded-xl bg-slate-50 p-3">
      <StadiumMap prices={prices} selected={selected} onSelect={onSelect} />
    </div>
    {prices.length > 0 ? <>
      {zone && <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3 text-sm" aria-live="polite">
        <div><dt className="text-slate-500">Precio por asiento</dt><dd className="font-extrabold">{money(zone.amount)} MXN</dd></div>
        <div><dt className="text-slate-500">Disponibilidad</dt><dd className="font-extrabold">{zoneAvailability(zone)}</dd>
          {zone.capacity !== undefined && <dd className="text-xs text-slate-500">{zone.available ?? 0} de {zone.capacity} asientos</dd>}
        </div>
      </dl>}
    </> : <p className="text-sm text-slate-500">Por ahora no hay zonas disponibles para consultar.</p>}
  </div>;
}

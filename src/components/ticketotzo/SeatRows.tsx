'use client';

import { useId, useMemo, useState } from 'react';
import { Armchair } from 'lucide-react';
import { AdminPagination } from '@/components/ticketotzo/AdminPagination';
import { money, type EventSeat } from '@/lib/ticket-data';
import { pageWindow } from '@/lib/pagination';

const seatPageSize = 24;
const byNumber = new Intl.Collator('es-MX', { numeric: true });
const letterRow = /^[A-Z]+$/i;

export function SeatRows({ seats, selected, limit, disabled, onToggle }: {
  seats: EventSeat[];
  selected: ReadonlySet<string>;
  limit: number;
  disabled: boolean;
  onToggle: (seat: EventSeat, chosen: boolean) => void;
}) {
  const selectId = useId();
  const [requestedRow, setRequestedRow] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    const byRow = new Map<string, EventSeat[]>();
    for (const seat of seats) {
      const row = byRow.get(seat.rowLabel) ?? [];
      row.push(seat);
      byRow.set(seat.rowLabel, row);
    }
    return Array.from(byRow, ([name, entries]) => ({
      name, seats: entries.sort((a, b) => byNumber.compare(a.number, b.number)),
      available: entries.filter(seat => seat.available).length,
    })).sort((a, b) => {
      if (letterRow.test(a.name) && letterRow.test(b.name) && a.name.length !== b.name.length) return a.name.length - b.name.length;
      return byNumber.compare(a.name, b.name);
    });
  }, [seats]);
  const row = rows.find(item => item.name === requestedRow) ?? rows.find(item => item.available > 0) ?? rows[0];
  if (!row) return null;
  const window = pageWindow(row.seats.length, page, seatPageSize);
  const visible = row.seats.slice(window.offset, window.offset + seatPageSize);
  const describeRow = (name: string) => name ? `Fila ${name}` : 'Asientos sin fila';

  return <div className="mt-4 grid gap-3">
    <div className="rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-bold uppercase tracking-widest">
      Hacia el escenario
    </div>
    {rows.length > 1 && <div>
      <label className="ticket-label" htmlFor={selectId}>Fila</label>
      <select id={selectId} className="ticket-select" value={row.name} onChange={event => { setRequestedRow(event.target.value); setPage(1); }}>
        {rows.map(item => <option key={item.name} value={item.name}>{describeRow(item.name)} · {item.available} disponibles</option>)}
      </select>
      <p className="ticket-subtitle mt-2 text-xs">Las primeras filas están más cerca del escenario dentro de esta zona.</p>
    </div>}
    <p className="ticket-subtitle text-sm" aria-live="polite">
      <strong>{describeRow(row.name)}</strong> · {visible[0].number}{visible.length > 1 ? `–${visible[visible.length - 1].number}` : ''} · {row.available} disponibles
    </p>
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
      {visible.map(seat => {
        const chosen = selected.has(seat.id);
        return <button className="seat-option justify-center" key={seat.id} type="button" aria-pressed={chosen}
          aria-label={`${seat.label}, ${money(seat.amount)}${seat.available ? '' : ', no disponible'}`}
          disabled={disabled || !seat.available || (!chosen && selected.size >= limit)} onClick={() => onToggle(seat, chosen)}>
          <Armchair size={15} className="shrink-0" aria-hidden />
          <span className="grid text-left"><strong>{seat.label}</strong><span className="text-xs">{money(seat.amount)}</span></span>
        </button>;
      })}
    </div>
    <AdminPagination label="Páginas de asientos de la fila" page={window.page} pages={window.pages} onPage={setPage} />
  </div>;
}

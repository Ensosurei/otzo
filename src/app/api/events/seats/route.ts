import type { RowDataPacket } from 'mysql2';
import { getTicketSql } from '@/lib/ticket-sql';
import { seatAvailable } from '@/lib/seat-availability';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const event = params.get('evento');
  const zone = params.get('zona');
  if (!event || !zone || event.length > 80 || zone.length > 100) {
    return Response.json({ error: 'Evento o zona inválidos.' }, { status: 400 });
  }

  try {
    const [rows] = await getTicketSql().execute<RowDataPacket[]>(
      `SELECT CAST(seat_id AS CHAR) AS id, row_label AS rowLabel, seat_number AS number, price_amount AS price,
      ${seatAvailable} AS available FROM ticket_seats WHERE event_id = ? AND zone_name = ? ORDER BY row_label, seat_number`,
      [event, zone],
    );
    return Response.json(rows.map(row => ({
      id: row.id, label: `${row.rowLabel}${row.number}`, rowLabel: row.rowLabel, number: row.number,
      amount: Number(row.price), available: Number(row.available) === 1,
    })), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Inventario temporalmente no disponible.' }, { status: 503 });
  }
}

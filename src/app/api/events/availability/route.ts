import type { RowDataPacket } from 'mysql2/promise';
import { getTicketSql } from '@/lib/ticket-sql';
import { seatAvailable } from '@/lib/seat-availability';

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('evento');
  if (!id || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return Response.json({ error: 'Evento no encontrado.' }, { status: 400 });
  try {
    const [rows] = await getTicketSql().execute<RowDataPacket[]>(
      `SELECT zone_name AS zone, COUNT(*) AS capacity, SUM(${seatAvailable}) AS available,
       COALESCE(MIN(CASE WHEN ${seatAvailable} THEN price_amount END), MIN(price_amount)) AS amount
       FROM ticket_seats WHERE event_id = ? GROUP BY zone_name ORDER BY zone_name`, [id],
    );
    return Response.json(rows.map(row => ({
      zone: row.zone, capacity: Number(row.capacity), available: Number(row.available), amount: Number(row.amount),
    })), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Disponibilidad temporalmente no disponible.' }, { status: 503 });
  }
}

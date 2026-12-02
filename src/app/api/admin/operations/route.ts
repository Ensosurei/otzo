import type { RowDataPacket } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { getTicketSql } from '@/lib/ticket-sql';
import { seatAvailable } from '@/lib/seat-availability';

export async function GET() {
  try {
    const account = await getSessionAccount();
    if (!account || !['Administrador', 'Auditor'].includes(account.rol)) {
      return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401 });
    }
    const db = getTicketSql();
    const [[inventory], [orders], [holds]] = await Promise.all([
      db.query<RowDataPacket[]>(`SELECT event_id AS eventId, zone_name AS zone, COUNT(*) AS capacity,
        SUM(${seatAvailable}) AS available, SUM(status = 'HELD' AND NOT ${seatAvailable}) AS held, SUM(status = 'SOLD') AS sold
        FROM ticket_seats GROUP BY event_id, zone_name ORDER BY event_id, zone_name`),
      db.query<RowDataPacket[]>(`SELECT order_code AS code, total_amount AS total,
        CASE WHEN status IN ('RESERVED', 'PAYMENT_RETRY') AND COALESCE(payment_grace_until, hold_expires_at) <= UTC_TIMESTAMP(3) THEN 'EXPIRED' ELSE status END AS status,
        (user_id = 'otzo-demo-fixture' OR idempotency_key LIKE 'demo:%') AS isDemo,
        UNIX_TIMESTAMP(created_at) AS createdAt FROM ticket_orders ORDER BY created_at DESC, order_id DESC LIMIT 50`),
      db.query<RowDataPacket[]>(`SELECT event_id AS eventId, zone_name AS zone, CONCAT(row_label, seat_number) AS label,
        UNIX_TIMESTAMP(COALESCE(payment_grace_until, hold_expires_at)) AS expiresAt FROM ticket_seats WHERE status = 'HELD'
        AND NOT ${seatAvailable} ORDER BY expiresAt LIMIT 50`),
    ]);
    return Response.json({ inventory, orders, holds }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'No pudimos consultar la operación en este momento.' }, { status: 503 });
  }
}

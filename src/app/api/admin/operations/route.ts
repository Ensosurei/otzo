import type { RowDataPacket } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { getTicketSql } from '@/lib/ticket-sql';

export async function GET() {
  try {
    const account = await getSessionAccount();
    if (!account || !['Administrador', 'Auditor'].includes(account.rol)) {
      return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401 });
    }
    const db = getTicketSql();
    const [[inventory], [orders], [holds]] = await Promise.all([
      db.query<RowDataPacket[]>(`SELECT event_id AS eventId, zone_name AS zone, COUNT(*) AS capacity,
        SUM(status = 'AVAILABLE') AS available, SUM(status = 'HELD') AS held, SUM(status = 'SOLD') AS sold
        FROM ticket_seats GROUP BY event_id, zone_name ORDER BY event_id, zone_name`),
      db.query<RowDataPacket[]>(`SELECT order_code AS code, total_amount AS total, status, (user_id = 'otzo-demo-fixture') AS isDemo,
        UNIX_TIMESTAMP(created_at) AS createdAt FROM ticket_orders ORDER BY created_at DESC, order_id DESC LIMIT 50`),
      db.query<RowDataPacket[]>(`SELECT event_id AS eventId, zone_name AS zone, CONCAT(row_label, seat_number) AS label,
        UNIX_TIMESTAMP(hold_expires_at) AS expiresAt FROM ticket_seats WHERE status = 'HELD'
        AND hold_expires_at > CURRENT_TIMESTAMP ORDER BY hold_expires_at LIMIT 50`),
    ]);
    return Response.json({ inventory, orders, holds }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'No pudimos consultar la operación en este momento.' }, { status: 503 });
  }
}

import type { RowDataPacket } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { getTicketSql } from '@/lib/ticket-sql';
import { seatAvailable } from '@/lib/seat-availability';
import { adminPageSize, pageWindow } from '@/lib/pagination';

const headers = { 'Cache-Control': 'no-store' };
const seats = `COUNT(*) AS capacity, SUM(${seatAvailable}) AS available,
  SUM(status = 'HELD' AND NOT ${seatAvailable}) AS held, SUM(status = 'SOLD') AS sold`;
const orders = `o.order_code AS code, o.total_amount AS total,
  CASE WHEN o.status IN ('RESERVED', 'PAYMENT_RETRY') AND COALESCE(o.payment_grace_until, o.hold_expires_at) <= UTC_TIMESTAMP(3)
    THEN 'EXPIRED' ELSE o.status END AS status,
  (o.user_id = 'otzo-demo-fixture' OR o.idempotency_key LIKE 'demo:%') AS isDemo, UNIX_TIMESTAMP(o.created_at) AS createdAt`;
const eventFilter = `EXISTS (SELECT 1 FROM ticket_order_items i WHERE i.order_id = o.order_id AND i.event_id = ?)`;
const activeHolds = `status = 'HELD' AND NOT ${seatAvailable}`;

export async function GET(request: Request) {
  try {
    const account = await getSessionAccount();
    if (!account || !['Administrador', 'Auditor'].includes(account.rol)) {
      return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401, headers });
    }
    const params = new URL(request.url).searchParams;
    const view = params.get('vista') ?? 'monitor';
    const eventId = params.get('evento');
    if ((eventId && !/^[a-zA-Z0-9_-]{1,80}$/.test(eventId)) || !['monitor', 'inventario', 'ordenes'].includes(view)
      || (view === 'inventario' && !eventId)) {
      return Response.json({ error: 'Consulta inválida.' }, { status: 400, headers });
    }
    const db = getTicketSql();
    if (view === 'monitor') {
      const [[inventory], [recent]] = await Promise.all([
        db.query<RowDataPacket[]>(`SELECT event_id AS eventId, ${seats} FROM ticket_seats GROUP BY event_id ORDER BY event_id`),
        db.query<RowDataPacket[]>(`SELECT ${orders},
          (SELECT GROUP_CONCAT(DISTINCT i.event_id ORDER BY i.event_id) FROM ticket_order_items i WHERE i.order_id = o.order_id) AS eventIds
          FROM ticket_orders o ORDER BY o.created_at DESC, o.order_id DESC LIMIT 15`),
      ]);
      return Response.json({ inventory, orders: recent }, { headers });
    }
    if (view === 'inventario') {
      const [inventory] = await db.execute<RowDataPacket[]>(
        `SELECT zone_name AS zone, MAX(section_id) AS sectionId, ${seats}
         FROM ticket_seats WHERE event_id = ? GROUP BY zone_name ORDER BY zone_name`, [eventId],
      );
      return Response.json({ inventory }, { headers });
    }
    if (!eventId) {
      const [[orderCounts], [holdCounts]] = await Promise.all([
        db.query<RowDataPacket[]>(`SELECT i.event_id AS eventId, COUNT(DISTINCT i.order_id) AS total
          FROM ticket_order_items i JOIN ticket_orders o ON o.order_id = i.order_id GROUP BY i.event_id`),
        db.query<RowDataPacket[]>(`SELECT event_id AS eventId, COUNT(*) AS total FROM ticket_seats WHERE ${activeHolds} GROUP BY event_id`),
      ]);
      return Response.json({ orderCounts, holdCounts }, { headers });
    }
    const [[count], [holds]] = await Promise.all([
      db.execute<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM ticket_orders o WHERE ${eventFilter}`, [eventId]),
      db.execute<RowDataPacket[]>(`SELECT CAST(seat_id AS CHAR) AS id, zone_name AS zone, CONCAT(row_label, seat_number) AS label,
        UNIX_TIMESTAMP(COALESCE(payment_grace_until, hold_expires_at)) AS expiresAt FROM ticket_seats
        WHERE event_id = ? AND ${activeHolds} ORDER BY expiresAt, seat_id`, [eventId]),
    ]);
    const pagination = pageWindow(Number(count[0].total), Number(params.get('pagina') ?? 1));
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ${orders} FROM ticket_orders o WHERE ${eventFilter}
       ORDER BY o.created_at DESC, o.order_id DESC LIMIT ? OFFSET ?`, [eventId, adminPageSize, pagination.offset],
    );
    return Response.json({ orders: rows, holds, pagination }, { headers });
  } catch {
    return Response.json({ error: 'No pudimos consultar la operación en este momento.' }, { status: 503, headers });
  }
}

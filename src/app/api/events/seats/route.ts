import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const event = params.get('evento');
  const zone = params.get('zona');
  if (!event || !zone || event.length > 80 || zone.length > 100) {
    return Response.json({ error: 'Evento o zona inválidos.' }, { status: 400 });
  }

  try {
    const db = await mysql.createConnection({
      host: process.env.TIDB_HOST,
      port: Number(process.env.TIDB_PORT) || 4000,
      user: process.env.TIDB_USER,
      password: process.env.TIDB_PASSWORD,
      database: process.env.TIDB_DATABASE || 'ticket_otzo',
      connectTimeout: 5000,
      ssl: { minVersion: 'TLSv1.2' },
    });
    try {
      const [rows] = await db.execute<RowDataPacket[]>(
        'SELECT CAST(seat_id AS CHAR) AS id, row_label AS rowLabel, seat_number AS number, price_amount AS price, status FROM ticket_seats WHERE event_id = ? AND zone_name = ? ORDER BY row_label, seat_number',
        [event, zone],
      );
      return Response.json(rows.map(row => ({
        id: row.id, label: `${row.rowLabel}${row.number}`, amount: Number(row.price), available: row.status === 'AVAILABLE',
      })));
    } finally {
      await db.end();
    }
  } catch {
    return Response.json({ error: 'Inventario temporalmente no disponible.' }, { status: 503 });
  }
}

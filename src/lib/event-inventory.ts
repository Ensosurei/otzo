import 'server-only';

import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getTicketSql, withTicketTransaction } from '@/lib/ticket-sql';

export class InventoryConflict extends Error {}

export async function copyFunctionInventory(sourceId: string, eventId: string, venueId: string) {
  const [result] = await getTicketSql().execute<ResultSetHeader>(
    `INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount, currency)
     SELECT ?, ?, s.section_id, s.zone_name, s.row_label, s.seat_number,
      CASE WHEN s.status = 'SOLD' THEN COALESCE(p.current_price, s.price_amount) ELSE s.price_amount END, s.currency
     FROM ticket_seats s JOIN (
       SELECT zone_name, MIN(CASE WHEN status <> 'SOLD' THEN price_amount END) AS current_price
       FROM ticket_seats WHERE event_id = ? GROUP BY zone_name
     ) p ON p.zone_name = s.zone_name WHERE s.event_id = ?`,
    [eventId, venueId, sourceId, sourceId],
  );
  return result.affectedRows > 0;
}

const seatsPerRow = 20;

function rowName(index: number) {
  let label = '';
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    label = String.fromCharCode(65 + (value - 1) % 26) + label;
  }
  return label;
}

export async function configureZone(eventId: string, venueId: string | null, sectionId: string | null, zone: string, capacity: number, amount: number) {
  await withTicketTransaction(async db => {
    const [seats] = await db.execute<RowDataPacket[]>(
      `SELECT CAST(seat_id AS CHAR) AS id, row_label AS rowLabel, seat_number AS seatNumber, status
       FROM ticket_seats WHERE event_id = ? AND zone_name = ? ORDER BY seat_id FOR UPDATE`,
      [eventId, zone],
    );
    const change = capacity - seats.length;
    if (change < 0) {
      const [references] = await db.execute<RowDataPacket[]>(
        `SELECT DISTINCT CAST(i.seat_id AS CHAR) AS id
         FROM ticket_order_items i JOIN ticket_seats s ON s.seat_id = i.seat_id
         WHERE s.event_id = ? AND s.zone_name = ?`,
        [eventId, zone],
      );
      const used = new Set(references.map(item => item.id));
      const removable = seats.filter(seat => seat.status === 'AVAILABLE' && !used.has(seat.id)).reverse();
      if (removable.length < -change) {
        throw new InventoryConflict('El aforo no puede ser menor que el número de asientos apartados, vendidos o vinculados a órdenes.');
      }
      await db.query('DELETE FROM ticket_seats WHERE seat_id IN (?)', [removable.slice(0, -change).map(seat => seat.id)]);
    }
    if (change > 0) {
      const used = new Set(seats.map(seat => JSON.stringify([seat.rowLabel.toUpperCase(), seat.seatNumber])));
      const newSeats = [];
      for (let slot = 0; newSeats.length < change; slot++) {
        const row = rowName(Math.floor(slot / seatsPerRow));
        const number = String(slot % seatsPerRow + 1);
        if (!used.has(JSON.stringify([row, number]))) newSeats.push([eventId, venueId, sectionId, zone, row, number, amount]);
      }
      for (let offset = 0; offset < newSeats.length; offset += 500) {
        await db.query(
          'INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount) VALUES ?',
          [newSeats.slice(offset, offset + 500)],
        );
      }
    }
    await db.execute(
      "UPDATE ticket_seats SET price_amount = ? WHERE event_id = ? AND zone_name = ? AND status <> 'SOLD'",
      [amount, eventId, zone],
    );
  });
}
